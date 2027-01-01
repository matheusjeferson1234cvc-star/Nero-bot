'use strict';
const guard=require('./resource-guard');
const panelGif=require('./panel-gif');
const {limit,parseQuantity,formatQuantity,totalQuantity}=require('./meta-quantity');
const {sendDM}=require('./private-message');
const {
 SlashCommandBuilder,PermissionFlagsBits,ButtonBuilder,ButtonStyle,ActionRowBuilder,
 ModalBuilder,TextInputBuilder,TextInputStyle,EmbedBuilder,AttachmentBuilder,FileUploadBuilder,LabelBuilder,StringSelectMenuBuilder,
 ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,RoleSelectMenuBuilder,ChannelSelectMenuBuilder,SectionBuilder,ThumbnailBuilder,
 MediaGalleryBuilder,MediaGalleryItemBuilder,MessageFlags,ChannelType
}=require('discord.js');
const path=require('node:path');
const ready=require('./ready');
const memberSnapshot=require('./member-snapshot');
const sharp=require('sharp');
const testCommand=new SlashCommandBuilder().setName('testemetas').setDescription('Publicar um exemplo de relatório diário de metas (somente servidor oficial Nero)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
const command=new SlashCommandBuilder().setName('painelmetas').setDescription('Publicar o painel diário de metas')
 .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
const id=v=>/^\d{15,25}$/.test(String(v||''));
const dayAt=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const yesterday=()=>{const d=new Date(dayAt()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10)};
const centralApiUrl=()=>String(process.env.NERO_BOT_API||process.env.CENTRAL_API_URL||'').trim();
const apiBase=value=>String(value||'').trim().replace(/\/+$/,'').replace(/\/api(?:\/[a-z0-9_-]+)?$/i,'');
const api=()=>apiBase(centralApiUrl())+'/api/metas';
async function request(guildId,method='GET',body){
 if(!centralApiUrl()||!process.env.BOT_SYNC_SECRET)throw Error('Configure NERO_BOT_API (ou CENTRAL_API_URL) e BOT_SYNC_SECRET para sincronizar as Metas.');
 const url=api()+'?guildId='+encodeURIComponent(guildId)+'&source=bot';
 const headers={'Content-Type':'application/json','X-Bot-Secret':process.env.BOT_SYNC_SECRET};
 const canRetry=method==='GET';
 let lastError;
 for(let attempt=0;attempt<(canRetry?3:1);attempt++){
  try{
   const r=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
   const data=await r.json().catch(()=>({}));
   if(r.ok){
    const stats=require('./server-directory');
    if(data?.config && Object.hasOwn(data.config,'panel'))stats.observe(guildId,data.config.panel);
    if(method==='POST' && body?.action==='submit')stats.count(guildId,'Metas');
    if(method==='POST' && body?.action==='panel')stats.observe(guildId,body);
    return data;
   }
   if(r.status===409&&method==='POST'&&body?.action==='decision'&&
      (['META_SELF','META_APPROVED','META_REJECTED','META_MISSING'].includes(data.code)||
       (!data.code&&/^(A meta não está pendente ou pertence a você|Meta já analisada ou inexistente)/.test(data.error)))){
    return {conflict:data.code||'legacy',notice:data.error};
   }
   const error=Error(data.error||'Falha ao sincronizar Metas (HTTP '+r.status+').');
   if(!canRetry||![502,503,504].includes(r.status)||attempt===2)throw error;
   lastError=error;
  }catch(error){
   lastError=error;
   if(!canRetry||attempt===2||/HTTP (?!502|503|504)\d{3}/.test(String(error.message||'')))throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
 }
 throw lastError||Error('Falha temporária ao sincronizar Metas.');
}
const row=(...components)=>new ActionRowBuilder().addComponents(...components);
const panelCache=new Map();
const settingsDrafts=new Map();
const settingsSaveQueues=new Map();
const closing=new Set();
const channelWarningAt=new Map();
function warnUnavailableChannel(guildId,field,channelId,error){
 const key=`${guildId}:${field}:${channelId||'missing'}`,now=Date.now(),last=channelWarningAt.get(key)||0;
 if(now-last<30*60*1000)return;
 channelWarningAt.set(key,now);
 console.warn(`[Metas] Canal de ${field} inválido ou inacessível no servidor ${guildId} (${channelId||'não configurado'}). Corrija a configuração no painel de Metas.`,error?.message||'Canal não encontrado.');
}
const fields={autolog:'autoLogChannelId','relatório diário':'resultChannelId',review:'reviewChannelId'};
async function clearMetaResource(guild,field,resourceId,channelId){
 if(!id(resourceId))return;
 const data=await request(guild.id,'POST',{action:'clear-resource',field,resourceId,channelId});
 if(data.cleared){panelCache.delete(guild.id);console.log('[Metas] Configuração excluída removida:',guild.name||guild.id,guild.id,field,resourceId);}
 return data.config;
}
async function fetchConfiguredChannel(guild,channelId,field){
 if(!channelId)return null;
 try{
  const channel=await guild.channels.fetch(channelId);
  if(channel?.guildId===guild.id&&channel.isTextBased?.()&&typeof channel.send==='function')return channel;
  warnUnavailableChannel(guild.id,field,channelId);
 }catch(error){
  if(guard.missing('channel',error)&&fields[field])await clearMetaResource(guild,fields[field],channelId);
  else warnUnavailableChannel(guild.id,field,channelId,error);
 }
 return null;
}
async function cleanMetaConfig(guild,config){
 for(const [field,resourceId] of Object.entries({autoLogChannelId:config.autoLogChannelId,resultChannelId:config.resultChannelId,reviewChannelId:config.reviewChannelId,panelChannelId:config.panel?.channelId})){
  if(!id(resourceId)||guild.channels.cache.has(resourceId))continue;
  try{await guild.channels.fetch(resourceId,{force:true});}
  catch(e){if(guard.missing('channel',e))config=await clearMetaResource(guild,field,resourceId)||config;}
 }
 for(const field of ['participantRoles','reviewerRoles'])for(const resourceId of config[field]||[]){
  if(guild.roles.cache.has(resourceId))continue;
  try{const role=await guild.roles.fetch(resourceId,{force:true});if(role===null)config=await clearMetaResource(guild,field,resourceId)||config;}
  catch(e){if(guard.missing('role',e))config=await clearMetaResource(guild,field,resourceId)||config;}
 }
 return config;
}
function metaRequirements(config){
 return [guard.channel(config.reviewChannelId,'Canal de análise',{permissions:['ViewChannel','SendMessages','EmbedLinks']}),...((config.participantRoles||[]).length?config.participantRoles.map(id=>guard.role(id,'Cargo participante')):[guard.role(null,'Cargos participantes')])];
}
const btn=(customId,label,style,emoji)=>new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style).setEmoji(emoji);
const safe=s=>String(s||'').replaceAll('@','@\u200b').slice(0,1000);
async function panel(config={},guild=null){
 const container=new ContainerBuilder().setAccentColor(0xe32d4d);
 const files=[];
 // O banner padrão é um GIF animado real; não converter SVG para PNG.
 const customMedia=String(config.gifUrl||config.bannerUrl||'').trim();

 const mediaName='nero-metas.gif';
 const mediaUrl=customMedia||'attachment://'+mediaName;
 if(!customMedia)files.push(panelGif('metas',mediaName));
 container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(
  new MediaGalleryItemBuilder().setURL(mediaUrl).setDescription('Nero Bot • Registro de Metas')
 ));
 const serverIcon=guild?.iconURL?.({extension:'png',size:256});
 const icon=serverIcon||'https://cdn.discordapp.com/embed/avatars/0.png';
 container.addSectionComponents(new SectionBuilder()
  .addTextDisplayComponents(
   new TextDisplayBuilder().setContent('# 📥 | Registro de Metas'),
   new TextDisplayBuilder().setContent('**'+safe(guild?.name||'Organização')+'**\nSistema de registro e acompanhamento das metas da organização.')
  )
  .setThumbnailAccessory(new ThumbnailBuilder().setURL(icon).setDescription(serverIcon?'Ícone do servidor':'Identidade da organização'))
 );
 container.addSeparatorComponents(new SeparatorBuilder());
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
  '### REGISTRO DE METAS\nRegistre sua meta diária com nome, ID RP, quantidade, descrição e imagem do comprovante.\n\n' +
  '**🕛 Período:** das 00:00 às 00:00 do dia seguinte (horário de Brasília).\n' +
  '**📋 Análise:** os comprovantes serão avaliados pela administração.\n' +
  '**📊 Resultado:** o resultado diário será publicado automaticamente.'
 ));
 container.addSeparatorComponents(new SeparatorBuilder());
 container.addActionRowComponents(row(
  btn('metas:register','Registrar',ButtonStyle.Success,'📝'),
  btn('metas:settings','Configurar',ButtonStyle.Secondary,'⚙️')
 ));
 container.addSeparatorComponents(new SeparatorBuilder());
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# 🤖 Organizações • Roleplay | Desenvolvido por Cetus'));
 return {components:[container],flags:MessageFlags.IsComponentsV2,...(files.length?{files}:{})};
}
function registerModal(config={}){
 const m=new ModalBuilder().setCustomId('metas:submit').setTitle('Registrar meta diária');
 const name=new TextInputBuilder().setCustomId('name').setPlaceholder('Como seu nome deve aparecer?').setStyle(TextInputStyle.Short).setMaxLength(90).setRequired(true);
 const rpId=new TextInputBuilder().setCustomId('rpId').setPlaceholder('Seu ID no jogo').setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true);
 const quantity=new TextInputBuilder().setCustomId('quantity').setPlaceholder('Ex.: 1000000 ou 1.000.000').setStyle(TextInputStyle.Short).setMaxLength(limit.length).setRequired(true);
 const deliveryTypes=Array.isArray(config.deliveryTypes)?config.deliveryTypes:['Dinheiro sujo','Materiais','Outras entregas'];
 const delivery=new StringSelectMenuBuilder().setCustomId('deliveryType').setPlaceholder('Escolha o tipo de entrega').setMinValues(1).setMaxValues(1).addOptions(deliveryTypes.slice(0,5).map(value=>({label:String(value).slice(0,100),value:String(value)})));
 const evidence=new FileUploadBuilder().setCustomId('evidence').setMinValues(1).setMaxValues(1).setRequired(true);
 return m.addLabelComponents(
  new LabelBuilder().setLabel('Nome do membro').setTextInputComponent(name),
  new LabelBuilder().setLabel('ID RP / personagem').setTextInputComponent(rpId),
  new LabelBuilder().setLabel('Quantidade').setDescription('De 1 a '+limit+', com ou sem pontos.').setTextInputComponent(quantity),
  new LabelBuilder().setLabel('Tipo de entrega').setStringSelectMenuComponent(delivery),
  new LabelBuilder().setLabel('Imagem do comprovante').setDescription('Anexe uma imagem para comprovar sua meta.').setFileUploadComponent(evidence)
 );
}
const draftKey=i=>i.guildId+':'+i.user.id;
function settingsModal(){
 const m=new ModalBuilder().setCustomId('metas:banner').setTitle('Banner do painel');
 const upload=new FileUploadBuilder().setCustomId('bannerFile').setMinValues(0).setMaxValues(1).setRequired(false);
 const reset=new TextInputBuilder().setCustomId('reset').setStyle(TextInputStyle.Short).setMaxLength(20).setRequired(false);
 return m.addLabelComponents(
  new LabelBuilder().setLabel('Anexar novo banner GIF').setDescription('Envie o GIF diretamente aqui. Máximo 6 MB.').setFileUploadComponent(upload),
  new LabelBuilder().setLabel('Restaurar padrão (opcional)').setTextInputComponent(reset)
 );
}
async function uploadMetasBanner(i,attachment){
 if(!attachment)return null;
 if(attachment.size>6*1024*1024)throw Error('O GIF deve ter no máximo 6 MB.');
 if(attachment.contentType&&attachment.contentType.toLowerCase()!=='image/gif')throw Error('Anexe um arquivo GIF válido.');
 const downloaded=await fetch(attachment.url,{signal:AbortSignal.timeout(20000)});
 if(!downloaded.ok)throw Error('Falha ao baixar GIF do Discord (HTTP '+downloaded.status+').');
 const bytes=Buffer.from(await downloaded.arrayBuffer());
 if(!bytes.length||bytes.length>6*1024*1024||!['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))throw Error('O arquivo anexado não é um GIF válido de até 6 MB.');
 const base=apiBase(centralApiUrl());
 const secret=String(process.env.BOT_SYNC_SECRET||'').trim();
 if(!base||!secret)throw Error('A conexão de armazenamento do banner não está configurada no bot.');
 const response=await fetch(base+'/api/image-upload?guildId='+encodeURIComponent(i.guildId),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify({fileName:attachment.name||'metas-banner.gif',mimeType:'image/gif',data:bytes.toString('base64'),purpose:'metas'}),signal:AbortSignal.timeout(30000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.url)throw Error(result.error||'Falha ao salvar o GIF (HTTP '+response.status+').');
 return result.url;
}
function settingsPayload(config){
 const c=new ContainerBuilder().setAccentColor(0xe32d4d);
 const roleText=list=>list?.length?list.map(x=>'<@&'+x+'>').join(' • '):'Nenhum selecionado';
 const channelText=id=>id?'<#'+id+'>':'Não configurado';
 c.addTextDisplayComponents(new TextDisplayBuilder().setContent(
  '# ⚙️ CONFIGURAÇÕES • METAS\n' +
  'Selecione os cargos e canais. Cada alteração é salva automaticamente.\n\n' +
  '**👥 Participantes:** '+roleText(config.participantRoles)+'\n' +
  '**🛡️ Avaliadores:** '+roleText(config.reviewerRoles)+'\n' +
  '**🧾 Autolog:** '+channelText(config.autoLogChannelId)+'\n' +
  '**📊 Resultado diário:** '+channelText(config.resultChannelId)+'\n' +
  '**🔎 Análise de comprovantes:** '+channelText(config.reviewChannelId)+'\n' +
  '**📦 Tipos de entrega:** '+(config.deliveryTypes||['Dinheiro sujo','Materiais','Outras entregas']).join(' • ')+'\n' +
  '**🖼️ Banner:** '+(config.bannerUrl?'Personalizado':'Padrão do Nero')+'\n' +
  '**🎞️ GIF do painel:** '+((config.gifUrl||config.bannerUrl)?'Personalizado':'Padrão do Nero')+'\n' +
  '**💾 Salvamento:** '+(config.saveStatus||'As alterações serão salvas automaticamente.')
 ));
 c.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 1. Cargos'));
 c.addActionRowComponents(new ActionRowBuilder().addComponents(
  new RoleSelectMenuBuilder().setCustomId('metas:cfg:participants').setPlaceholder('Selecionar cargos participantes').setMinValues(1).setMaxValues(25)
 ));
 c.addActionRowComponents(new ActionRowBuilder().addComponents(
  new RoleSelectMenuBuilder().setCustomId('metas:cfg:reviewers').setPlaceholder('Selecionar cargos avaliadores (opcional)').setMinValues(0).setMaxValues(25)
 ));
 c.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 2. Canais'));
 const channelSelect=(customId,placeholder)=>new ChannelSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder).setChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setMinValues(1).setMaxValues(1);
 c.addActionRowComponents(new ActionRowBuilder().addComponents(channelSelect('metas:cfg:autolog','Selecionar canal de autolog')));
 c.addActionRowComponents(new ActionRowBuilder().addComponents(channelSelect('metas:cfg:result','Selecionar canal de resultado diário')));
 c.addActionRowComponents(new ActionRowBuilder().addComponents(channelSelect('metas:cfg:review','Selecionar canal de análise')));
 c.addSeparatorComponents(new SeparatorBuilder());
 c.addActionRowComponents(row(
  btn('metas:cfg:types','Tipos de entrega',ButtonStyle.Secondary,'📦'),
  btn('metas:cfg:banner','Alterar banner',ButtonStyle.Secondary,'🖼️'),
  btn('metas:cfg:cancel','Fechar',ButtonStyle.Secondary,'✖️')
 ));
 return {components:[c],flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
}

async function saveSettings(guildId,config){
 const previous=settingsSaveQueues.get(guildId)||Promise.resolve();
 const next=previous.catch(()=>{}).then(()=>request(guildId,'POST',{action:'settings',config}));
 settingsSaveQueues.set(guildId,next);
 try{return await next}finally{if(settingsSaveQueues.get(guildId)===next)settingsSaveQueues.delete(guildId);}
}
async function refreshPanel(guild,config){
 const ref=config.panel;
 if(!ref?.channelId||!ref?.messageId)return;
 const fingerprint=JSON.stringify({bannerUrl:config.bannerUrl||'',gifUrl:config.gifUrl||'',panel:ref});
 if(panelCache.get(guild.id)===fingerprint)return;
 const channel=await guild.channels.fetch(ref.channelId).catch(async e=>{if(guard.missing('channel',e)){await clearMetaResource(guild,'panelChannelId',ref.channelId);return null;}throw e;});
 if(!channel)return;
 if(!channel?.isTextBased())throw Error('Canal do painel de Metas inválido.');
 const message=await channel.messages.fetch(ref.messageId).catch(async e=>{if(guard.missing('message',e)){await clearMetaResource(guild,'panelMessageId',ref.messageId,ref.channelId);return null;}throw e;});
 if(!message)return;
 if(message.author?.id!==guild.client.user.id||message.webhookId)throw Error('Autor do painel de Metas inválido.');
 await message.edit({...await panel(config,guild),attachments:[]});
 panelCache.set(guild.id,fingerprint);
}
async function publish(i){
 await i.deferReply({ephemeral:true});
 if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.editReply({content:'Somente administradores podem publicar o painel de Metas.'});
 const channel=i.channel;if(!channel?.send)throw Error('Não encontrei um canal válido para publicar.');
 // A publicação visual não depende da API: a falha de sincronização não deve bloquear o painel.
 let config={};
 try{config=(await request(i.guildId)).config||{};}catch(e){console.warn('[Metas] Publicando painel sem sincronização prévia:',e.message);}
 const message=await channel.send(await panel(config,i.guild));
 try{
  const saved=await request(i.guildId,'POST',{action:'panel',channelId:channel.id,messageId:message.id,actorId:i.user.id});
  panelCache.set(i.guildId,JSON.stringify({bannerUrl:(saved.config||{}).bannerUrl||'',panel:{channelId:channel.id,messageId:message.id}}));
  return i.editReply({content:'✅ Painel de Metas publicado neste canal.'});
 }catch(e){
  console.error('[Metas] Painel publicado, mas não foi possível sincronizar o registro:',e.message);
  return i.editReply({content:'✅ O painel visual foi publicado no Discord. ⚠️ A sincronização com o site ainda falhou; por isso, as configurações e os registros ainda precisam da conexão com a API. Erro: '+safe(e.message)});
 }
}
async function showConflict(i,result){
 await i.editReply({content:'ℹ️ '+result.notice,allowedMentions:{parse:[]}});
 const approved=result.conflict==='META_APPROVED';
 if(!approved&&result.conflict!=='META_REJECTED')return true;
 const msg=i.message?.fetch?await i.message.fetch(true):i.message;
 if(msg?.author?.id!==i.client.user.id||!msg?.embeds?.[0]||!msg.components?.length)return true;
 // Outra pessoa pode ter concluído a avaliação enquanto o formulário estava aberto.
 const embed=EmbedBuilder.from(msg.embeds[0]).setTitle(approved?'✅ META APROVADA':'❌ META REPROVADA').setColor(approved?0x22c55e:0xef4444);
 await msg.edit({embeds:[embed],components:[]});
 return true;
}
async function handle(i,client){
 if(!i.inGuild())return false;
 if(i.isChatInputCommand()&&i.commandName==='testemetas'){
  if(!process.env.NERO_OFFICIAL_GUILD_ID||i.guildId!==String(process.env.NERO_OFFICIAL_GUILD_ID).trim())return i.reply({content:'Este comando de teste está disponível somente no servidor oficial do NERO.',flags:MessageFlags.Ephemeral});
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Somente administradores podem executar o teste.',flags:MessageFlags.Ephemeral});
  const cfg=(await request(i.guildId)).config||{};const channel=await i.guild.channels.fetch(cfg.resultChannelId).catch(()=>null);
  if(!channel?.isTextBased())return i.reply({content:'Configure primeiro o canal de resultado diário nas configurações de Metas.',flags:MessageFlags.Ephemeral});
  const testReports=[
   {type:'Dinheiro sujo',items:[['Cetus','996',50000],['João','125',30000],['Pedro','456',20000]],money:true},
   {type:'Materiais',items:[['Cetus','996',500],['João','125',700],['Pedro','456',300]],money:false}
  ];
  const embeds=testReports.map(report=>{
   const total=report.items.reduce((sum,item)=>sum+item[2],0);
   const format=value=>report.money?'R$ '+formatQuantity(value):formatQuantity(value)+' unidades';
   return new EmbedBuilder().setColor(0xe32d4d)
    .setTitle('🧪 TESTE • RELATÓRIO DIÁRIO DE '+report.type.toLocaleUpperCase('pt-BR'))
    .setDescription('**EXEMPLO — NÃO É UMA ENTREGA REAL**\n📅 Data: '+dayAt()+'\n🕒 Período: Dia completo (00:00 às 23:59)')
    .addFields(
     {name:'👥 ENTREGAS DO DIA',value:report.items.map(item=>'**'+item[0]+'** (ID '+item[1]+') — '+format(item[2])).join('\n')},
     {name:'📊 TOTAL GERAL',value:'**'+format(total)+'**'}
    ).setFooter({text:'NERO BOT • TESTE DE FORMATAÇÃO'});
  });
  await channel.send({embeds,allowedMentions:{parse:[]}});
  return i.reply({content:'✅ Relatórios de teste publicados em <#'+channel.id+'>. Nenhuma meta real foi criada ou alterada.',flags:MessageFlags.Ephemeral});
 }
 if(i.isChatInputCommand()&&i.commandName==='painelmetas'){await publish(i);return true;}
 if(i.isButton()&&i.customId==='metas:register'){const config=await cleanMetaConfig(i.guild,(await request(i.guildId)).config||{});if(await guard.warn(i,'Metas',metaRequirements(config)))return true;await i.showModal(registerModal(config));return true;}
 if(i.isButton()&&i.customId==='metas:settings'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Somente administradores podem configurar as Metas.',flags:MessageFlags.Ephemeral});
  const config=(await request(i.guildId)).config||{};
  settingsDrafts.set(draftKey(i),{...config,participantRoles:[...(config.participantRoles||[])],reviewerRoles:[...(config.reviewerRoles||[])]});
  return i.reply(settingsPayload(settingsDrafts.get(draftKey(i))));
 }
 if(i.isRoleSelectMenu()&&['metas:cfg:participants','metas:cfg:reviewers'].includes(i.customId)){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  const draft=settingsDrafts.get(draftKey(i))||{};
  const field=i.customId.endsWith('participants')?'participantRoles':'reviewerRoles';
  draft[field]=i.values;settingsDrafts.set(draftKey(i),draft);
  await i.deferUpdate();
  try{await saveSettings(i.guildId,{[field]:i.values});draft.saveStatus='✅ Alteração salva automaticamente.';}
  catch(e){draft.saveStatus='⚠️ Não foi possível salvar: '+safe(e.message);}
  return i.editReply(settingsPayload(draft));
 }
 if(i.isChannelSelectMenu()&&i.customId.startsWith('metas:cfg:')){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  const draft=settingsDrafts.get(draftKey(i))||{};
  const key={autolog:'autoLogChannelId',result:'resultChannelId',review:'reviewChannelId'}[i.customId.split(':').at(-1)];
  if(!key)return i.reply({content:'Seletor inválido.',flags:MessageFlags.Ephemeral});
  draft[key]=i.values[0];settingsDrafts.set(draftKey(i),draft);
  await i.deferUpdate();
  try{await saveSettings(i.guildId,{[key]:i.values[0]});draft.saveStatus='✅ Alteração salva automaticamente.';}
  catch(e){draft.saveStatus='⚠️ Não foi possível salvar: '+safe(e.message);}
  return i.editReply(settingsPayload(draft));
 }
 if(i.isButton()&&i.customId==='metas:cfg:types'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Somente administradores podem configurar as entregas.',flags:MessageFlags.Ephemeral});
  const config=settingsDrafts.get(draftKey(i))||{};
  const m=new ModalBuilder().setCustomId('metas:delivery-types').setTitle('Tipos de entrega');
  const field=new TextInputBuilder().setCustomId('types').setLabel('Uma opção por linha (1 a 5)').setStyle(TextInputStyle.Paragraph).setMaxLength(220).setRequired(true).setValue((config.deliveryTypes||['Dinheiro sujo','Materiais','Outras entregas']).join('\n').slice(0,220));
  return i.showModal(m.addComponents(row(field)));
 }
 if(i.isModalSubmit()&&i.customId==='metas:delivery-types'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  const types=i.fields.getTextInputValue('types').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(types.length<1||types.length>5||types.some(x=>x.length>40)||new Set(types.map(x=>x.toLocaleLowerCase('pt-BR'))).size!==types.length)return i.reply({content:'Informe de 1 a 5 tipos diferentes, com até 40 caracteres cada, um por linha.',flags:MessageFlags.Ephemeral});
  const draft=settingsDrafts.get(draftKey(i))||{};draft.deliveryTypes=types;settingsDrafts.set(draftKey(i),draft);
  try{await saveSettings(i.guildId,{deliveryTypes:types});draft.saveStatus='✅ Tipos de entrega salvos automaticamente.';}catch(e){draft.saveStatus='⚠️ Não foi possível salvar: '+safe(e.message);}
  return i.reply(settingsPayload(draft));
 }
 if(i.isButton()&&i.customId==='metas:cfg:banner'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  return i.showModal(settingsModal(settingsDrafts.get(draftKey(i))||{}));
 }
 if(i.isModalSubmit()&&i.customId==='metas:banner'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  const draft=settingsDrafts.get(draftKey(i))||{};
  const attachment=i.fields.getUploadedFiles('bannerFile')?.first();
  const reset=i.fields.getTextInputValue('reset').trim().toLowerCase()==='padrao';
  if(!attachment&&!reset)return i.reply({content:'Anexe um GIF ou digite PADRAO para restaurar o banner original.',flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  try{
   const value=attachment?await uploadMetasBanner(i,attachment):null;
   await saveSettings(i.guildId,{bannerUrl:value,gifUrl:null});
   draft.bannerUrl=value;draft.gifUrl=null;draft.saveStatus=attachment?'✅ GIF enviado e salvo no armazenamento.':'✅ Banner padrão restaurado.';
   settingsDrafts.set(draftKey(i),draft);
   const config=(await request(i.guildId)).config||draft;
   await refreshPanel(i.guild,config).catch(e=>console.warn('[Metas] Falha ao atualizar painel publicado:',e.message));
   return i.editReply(settingsPayload(draft));
  }catch(e){console.error('[Metas] Falha ao atualizar banner:',e);return i.editReply({content:'❌ '+safe(e.message)});}
 }
 if(i.isButton()&&i.customId==='metas:cfg:cancel'){
  settingsDrafts.delete(draftKey(i));
  const c=new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('## Configurações atualizadas\nAs alterações escolhidas foram salvas automaticamente.'));
  return i.update({components:[c],allowedMentions:{parse:[]}});
 }
 if(i.isButton()&&i.customId==='metas:cfg:save'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',flags:MessageFlags.Ephemeral});
  await i.deferUpdate();
  const config=settingsDrafts.get(draftKey(i))||{};
  if(!Array.isArray(config.participantRoles)||!config.participantRoles.length||!config.participantRoles.every(id))return i.followUp({content:'Selecione pelo menos um cargo participante.',flags:MessageFlags.Ephemeral});
  if(!Array.isArray(config.reviewerRoles))config.reviewerRoles=[];
  if(!id(config.autoLogChannelId)||!id(config.resultChannelId)||!id(config.reviewChannelId))return i.followUp({content:'Selecione os três canais: autolog, resultado diário e análise.',flags:MessageFlags.Ephemeral});
  if(new Set([config.autoLogChannelId,config.resultChannelId,config.reviewChannelId]).size!==3)return i.followUp({content:'Cada função precisa usar um canal diferente.',flags:MessageFlags.Ephemeral});
  const [guildRoles,guildChannels]=await Promise.all([i.guild.roles.fetch(),i.guild.channels.fetch()]);
  if([...config.participantRoles,...config.reviewerRoles].some(r=>!guildRoles.has(r)||guildRoles.get(r).managed))return i.followUp({content:'Um dos cargos selecionados não pertence a este servidor ou não pode ser usado.',flags:MessageFlags.Ephemeral});
  if([config.autoLogChannelId,config.resultChannelId,config.reviewChannelId].some(channelId=>![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(guildChannels.get(channelId)?.type)))return i.followUp({content:'Um dos canais selecionados não aceita mensagens.',flags:MessageFlags.Ephemeral});
  const saved=await request(i.guildId,'POST',{action:'settings',config,actorId:i.user.id});
  settingsDrafts.delete(draftKey(i));
  await refreshPanel(i.guild,saved.config||config).catch(e=>console.warn('[Metas] Não foi possível atualizar o painel:',e.message));
  const done=new ContainerBuilder().setAccentColor(0x22c55e).addTextDisplayComponents(new TextDisplayBuilder().setContent('## ✅ CONFIGURAÇÕES SALVAS\nAs configurações foram atualizadas. O painel público também foi sincronizado.'));
  return i.editReply({components:[done],allowedMentions:{parse:[]}});
 }

 if(i.isModalSubmit()&&i.customId==='metas:submit'){
  await i.deferReply({ephemeral:true});
  const name=i.fields.getTextInputValue('name').trim(),rpId=i.fields.getTextInputValue('rpId').trim(),quantity=parseQuantity(i.fields.getTextInputValue('quantity')),deliveryType=i.fields.getStringSelectValues('deliveryType')?.[0]||'';
  const uploaded=i.fields.getUploadedFiles('evidence');
  const attachment=uploaded?.first();
  if(quantity===null)return i.editReply('Informe uma quantidade inteira de 1 a '+limit+', com ou sem pontos.');
  if(!name||!rpId||!deliveryType)return i.editReply('Preencha nome, ID RP, quantidade e tipo de entrega.');
  if(!attachment)return i.editReply('Anexe uma imagem no campo de comprovante antes de enviar.');
  const isImage=String(attachment.contentType||'').startsWith('image/')||/\.(png|jpe?g|gif|webp)$/i.test(String(attachment.name||''));
  if(!isImage)return i.editReply('O comprovante precisa ser uma imagem PNG, JPG, GIF ou WEBP.');
  if(Number(attachment.size||0)>8*1024*1024)return i.editReply('A imagem deve ter no máximo 8 MB.');
  const config=await cleanMetaConfig(i.guild,(await request(i.guildId)).config||{});
  if(await guard.warn(i,'Metas',metaRequirements(config)))return true;
  if(!(config.deliveryTypes||['Dinheiro sujo','Materiais','Outras entregas']).includes(deliveryType))return i.editReply('Este tipo de entrega não está mais configurado. Abra o formulário novamente.');
  const participant=await i.guild.members.fetch(i.user.id);
  if(!(config.participantRoles||[]).some(r=>participant.roles.cache.has(r)))return i.editReply('Seu usuário não possui um dos cargos participantes configurados.');
  const today=dayAt();
  const saved=await request(i.guildId,'POST',{action:'submit',userId:i.user.id,displayName:name,rpId,quantity,deliveryType,evidenceUrl:attachment.url,day:today});
  let reviewQueued=false;
  try{
   const review=await i.guild.channels.fetch(config.reviewChannelId).catch(()=>null);
   if(review?.isTextBased()){
    const embed=new EmbedBuilder().setColor(0xf59e0b).setTitle('📥 NOVA META PARA ANÁLISE').setDescription('**Membro:** <@'+i.user.id+'>\n**Nome:** '+safe(name)+'\n**ID RP:** '+safe(rpId)+'\n**Tipo de entrega:** '+safe(deliveryType)+'\n**Quantidade:** '+formatQuantity(quantity)).setImage(attachment.url).addFields({name:'📅 Data de referência',value:today,inline:true},{name:'🕛 Ciclo',value:'00:00 às 00:00 (Brasília)',inline:true}).setFooter({text:'NERO BOT • Comprovante recebido'});
    const reviewPost=await review.send({embeds:[embed],components:[row(btn('metas:approve:'+saved.id,'Aprovar',ButtonStyle.Success,'✅'),btn('metas:reject:'+saved.id,'Reprovar',ButtonStyle.Danger,'❌'))],allowedMentions:{users:[i.user.id]}});
    reviewQueued=true;
    await request(i.guildId,'POST',{action:'review-message',submissionId:saved.id,channelId:review.id,messageId:reviewPost.id});
   }
  }catch(e){console.error('[Metas] Registro salvo, mas não foi possível publicar a análise:',e.message);}
  const receipt=new EmbedBuilder().setColor(0x22c55e).setTitle('📨 COMPROVANTE DE META RECEBIDO').setDescription('Seu registro foi recebido pelo **Nero Bot** e enviado para análise. Você receberá outra mensagem quando a equipe decidir.').addFields({name:'👤 Membro',value:safe(name),inline:true},{name:'🆔 ID RP',value:safe(rpId),inline:true},{name:'📦 Tipo de entrega',value:safe(deliveryType),inline:true},{name:'🔢 Quantidade',value:formatQuantity(quantity),inline:true},{name:'📅 Data',value:today,inline:true}).setImage(attachment.url).setFooter({text:'NERO BOT • Metas diárias'});
  let dmSent=false;try{await sendDM(i.user,i.guild,{embeds:[receipt]},{
   title:'Comprovante de meta',status:'Em análise',tone:'amber',
   fields:[['Membro',name],['ID RP',rpId],['Entrega',deliveryType],['Quantidade',formatQuantity(quantity)],
    ['Data',today],['Acompanhamento','Aguarde o resultado da análise no privado.']]
  });dmSent=true;}catch{}
  return i.editReply('✅ Comprovante registrado.'+(reviewQueued?' Foi encaminhado para análise.':' ⚠️ O registro foi salvo, mas não consegui publicar no canal de análise; a equipe pode revisar pelo painel do site.')+(dmSent?' Uma confirmação completa também foi enviada ao seu PV.':' Não consegui enviar a confirmação no PV; confira se suas mensagens privadas estão abertas.'));
 }
 if(i.isButton()&&/^metas:(approve|reject):/.test(i.customId)){
  const [,action,submissionId]=i.customId.split(':');
  if(action==='approve')await i.deferReply({flags:MessageFlags.Ephemeral});
  const cfg=(await request(i.guildId)).config||{};
  const m=await i.guild.members.fetch(i.user.id);
  if(!m.permissions.has(PermissionFlagsBits.Administrator)&&!(cfg.reviewerRoles||[]).some(r=>m.roles.cache.has(r)))return action==='approve'?i.editReply('Você não tem permissão para analisar metas.'):i.reply({content:'Você não tem permissão para analisar metas.',flags:MessageFlags.Ephemeral});
  if(action==='reject'){
   const modal=new ModalBuilder().setCustomId('metas:reject:'+submissionId+':'+i.channelId+':'+i.message.id).setTitle('Motivo da reprovação').addComponents(row(new TextInputBuilder().setCustomId('reason').setLabel('Motivo').setStyle(TextInputStyle.Paragraph).setMinLength(3).setMaxLength(500).setRequired(true)));
   await i.showModal(modal);return true;
  }
  const result=await request(i.guildId,'POST',{action:'decision',submissionId,status:'approved',reviewerId:i.user.id});
  if(result.conflict)return showConflict(i,result);
    if(i.message.embeds[0])await i.message.edit({embeds:[EmbedBuilder.from(i.message.embeds[0]).setTitle('✅ META APROVADA').setColor(0x22c55e)],components:[]});
  await i.editReply(result.dmSent?'✅ Meta aprovada e membro notificado no privado.':'✅ Meta aprovada. Não foi possível confirmar o envio da mensagem privada.');return true;
 }
 if(i.isModalSubmit()&&i.customId.startsWith('metas:reject:')){
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const parts=i.customId.split(':'),submissionId=parts[2],reviewChannelId=parts[3],reviewMessageId=parts[4],cfg=(await request(i.guildId)).config||{},m=await i.guild.members.fetch(i.user.id);
  if(!m.permissions.has(PermissionFlagsBits.Administrator)&&!(cfg.reviewerRoles||[]).some(r=>m.roles.cache.has(r)))return i.editReply('Sem permissão.');
  const reason=i.fields.getTextInputValue('reason').trim();
  const result=await request(i.guildId,'POST',{action:'decision',submissionId,status:'rejected',reviewerId:i.user.id,reason});
  if(result.conflict)return showConflict(i,result);
    if(reviewChannelId&&reviewMessageId){const ch=await i.guild.channels.fetch(reviewChannelId).catch(()=>null);const msg=await ch?.messages.fetch(reviewMessageId).catch(()=>null);if(msg?.embeds[0])await msg.edit({embeds:[EmbedBuilder.from(msg.embeds[0]).setTitle('❌ META REPROVADA').setColor(0xef4444).setFooter({text:'Motivo: '+safe(reason).slice(0,180)})],components:[]}).catch(()=>{});}
  await i.editReply({content:result.dmSent?'Reprovação registrada e membro notificado no privado.':'Reprovação registrada; não foi possível confirmar o envio da mensagem privada.'});return true;
 }
 return false;
}
const addDays=(day,amount)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);};
async function closeDaily(client){
 const lastDay=addDays(dayAt(),-1);
 for(const guild of client.guilds.cache.values()){
  if(closing.has(guild.id))continue;
  closing.add(guild.id);
  try{
   const data=await request(guild.id),cfg=await cleanMetaConfig(guild,data.config||{});
   let firstDay=cfg.lastClosedDay?addDays(cfg.lastClosedDay,1):lastDay;
   const earliest=addDays(lastDay,-29);
   if(firstDay<earliest)firstDay=earliest;
   if(firstDay>lastDay)continue;
   const members=await memberSnapshot.fetchMembers(guild);
   const participants=members.filter(m=>!m.user.bot&&(cfg.participantRoles||[]).some(r=>m.roles.cache.has(r)));
   const allEntries=data.submissions||[];
   for(let day=firstDay;day<=lastDay;day=addDays(day,1)){
    if(cfg.lastClosedDay===day)continue;
    const entries=allEntries.filter(s=>s.day===day);
    const approvedIds=new Set(entries.filter(s=>s.status==='approved').map(s=>s.user_id));
    const pendingIds=new Set(entries.filter(s=>s.status==='pending').map(s=>s.user_id));
    const rejectedIds=new Set(entries.filter(s=>s.status==='rejected').map(s=>s.user_id));
    const submittedIds=new Set(entries.map(s=>s.user_id));
    const approved=participants.filter(m=>approvedIds.has(m.id));
    const pending=participants.filter(m=>pendingIds.has(m.id));
    const rejected=participants.filter(m=>rejectedIds.has(m.id));
    const missing=participants.filter(m=>!submittedIds.has(m.id));
    const listValue=list=>{
     if(!list.length)return '—';
     const lines=[];let size=0;
     for(const member of list){const line='<@'+member.id+'>';if(size+line.length+1>950)break;lines.push(line);size+=line.length+1;}
     if(lines.length<list.length)lines.push('… e mais '+(list.length-lines.length));
     return lines.join('\n');
    };
    if(cfg.autoLogChannelId&&cfg.lastClosedLogDay!==day){
     const auto=await fetchConfiguredChannel(guild,cfg.autoLogChannelId,'autolog');
     if(!auto)break;
     const cards=entries.map(entry=>{
      const member=participants.get(entry.user_id);
      const responsible=String(cfg.responsibleUserId||'');
      const card=new EmbedBuilder().setColor(entry.status==='approved'?0x22c55e:entry.status==='rejected'?0xef4444:0xf59e0b)
       .setTitle(entry.status==='approved'?'✅ META APROVADA':entry.status==='rejected'?'❌ META REPROVADA':'⏳ META PENDENTE')
       .addFields(
        {name:'👤 Nome',value:String(entry.display_name||member?.displayName||'Membro').slice(0,256),inline:true},
        {name:'🆔 ID',value:String(entry.rp_id||'—').slice(0,100),inline:true},
        {name:'💬 Discord',value:'<@'+entry.user_id+'>',inline:true},
        {name:'📦 Tipo de entrega',value:String(entry.delivery_type||'Não categorizada').slice(0,256),inline:true},
        {name:'🔢 Quantidade',value:formatQuantity(entry.quantity),inline:true},
        {name:'🛡️ Responsável',value:responsible?'<@'+responsible+'>':'Não configurado',inline:true},
        {name:'📝 Descrição',value:String(entry.description||'—').slice(0,1024),inline:false}
       ).setFooter({text:'NERO BOT • Log de metas • '+day});
      if(entry.evidence_url&&/^https:\/\//i.test(entry.evidence_url))card.setImage(entry.evidence_url);
      return card;
     });
     if(cards.length)for(let start=0;start<cards.length;start+=10)await auto.send({embeds:cards.slice(start,start+10),allowedMentions:{users:[...new Set([...participants.map(m=>m.id),...(cfg.responsibleUserId?[cfg.responsibleUserId]:[])])] }});
     const marked=await request(guild.id,'POST',{action:'closed',day,stage:'autolog'});
     Object.assign(cfg,marked.config||{});
    }
    if(cfg.resultChannelId&&cfg.lastClosedReportDay!==day){
     const channel=await fetchConfiguredChannel(guild,cfg.resultChannelId,'relatório diário');
     if(!channel)break;
     const deliveryTypes=[...new Set(entries.map(entry=>String(entry.delivery_type||'Dinheiro sujo')))];
     for(const type of deliveryTypes){
      const typed=entries.filter(entry=>String(entry.delivery_type||'Dinheiro sujo')===type);
      if(!typed.length)continue;
      const total=totalQuantity(typed);
      const money=/dinheiro|sujo|pix|reais|valor/i.test(type);
      const format=value=>money?'R$ '+formatQuantity(value):formatQuantity(value)+' unidades';
      const lines=typed.map(entry=>'**'+safe(entry.display_name||'Membro')+'** — '+format(entry.quantity));
      const pages=[];let current=[];
      for(const line of lines){
       const candidate=[...current,line].join('\n');
       if(candidate.length>900&&current.length){pages.push(current.join('\n'));current=[line];}
       else current.push(line);
      }
      if(current.length)pages.push(current.join('\n'));
      for(let page=0;page<pages.length;page++){
       const embed=new EmbedBuilder().setColor(0xe32d4d)
        .setTitle('📊 RELATÓRIO DIÁRIO • '+safe(type).slice(0,170)+(pages.length>1?' • PARTE '+(page+1)+'/'+pages.length:''))
        .setDescription('📅 **Data:** '+day+'\n🕒 **Período:** Dia completo (00:00 às 23:59)')
        .addFields(
         {name:'👥 Entregas do dia',value:pages[page]||'—',inline:false},
         ...(page===0?[{name:money?'💵 Total geral':'📦 Total geral de materiais',value:'**'+format(total)+'**',inline:false}]:[])
        ).setFooter({text:'NERO BOT • Metas diárias • '+day});
       await channel.send({embeds:[embed],allowedMentions:{users:participants.map(m=>m.id)}});
      }
     }
     const marked=await request(guild.id,'POST',{action:'closed',day,stage:'report'});
     Object.assign(cfg,marked.config||{});
    }
    const completed=await request(guild.id,'POST',{action:'closed',day,stage:'complete'});
    Object.assign(cfg,completed.config||{});
   }
  }catch(e){console.error('[Metas] Fechamento diário '+guild.id+':',e.message)}
  finally{closing.delete(guild.id)}
 }
}
let panelSyncRunning=false;
async function syncPanels(client){
 if(panelSyncRunning)return;
 panelSyncRunning=true;
 try{
  const pending=[];
  for(const guild of require('./panel-rollout').orderedGuilds(client)){
   try{
    const config=await cleanMetaConfig(guild,(await request(guild.id)).config||{});
    if(config.bannerUrl||config.gifUrl)await refreshPanel(guild,config);
    else pending.push([guild,config,panelCache.get(guild.id)]);
   }catch(e){console.warn('[Metas] Atualização do painel pendente:',guild.id,e.message);}
  }
  for(const [guild,config,previous] of pending){
   if(panelCache.get(guild.id)!==previous)continue;
   try{await refreshPanel(guild,config);}
   catch(e){console.warn('[Metas] Atualização do painel pendente:',guild.id,e.message);}
  }
 }finally{panelSyncRunning=false;}
}
function install(client){
 const timer=setInterval(()=>closeDaily(client).catch(e=>console.error('[Metas]',e.message)),5*60*1000);timer.unref?.();
 // Atualiza os painéis já publicados em todos os servidores logo após o login.
 ready.register(client,()=>{closeDaily(client).catch(e=>console.error('[Metas] Retomada do fechamento diário:',e.message));syncPanels(client).catch(e=>console.error('[Metas] Sincronização inicial dos painéis:',e.message));});
 const panelTimer=setInterval(()=>syncPanels(client).catch(e=>console.error('[Metas] Sincronização visual:',e.message)),60000);panelTimer.unref?.();
}
module.exports={command,commands:[command,testCommand],handle,install,panel,apiBase};

module.exports.bindStore=async function(guildId,actorId,ref,bindings){
 const current=await request(guildId);
 await request(guildId,'POST',{action:'settings',config:{...current.config,...bindings},actorId});
 await request(guildId,'POST',{action:'panel',...ref,actorId});
};
