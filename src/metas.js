'use strict';
const {
 SlashCommandBuilder,PermissionFlagsBits,ButtonBuilder,ButtonStyle,ActionRowBuilder,
 ModalBuilder,TextInputBuilder,TextInputStyle,EmbedBuilder,AttachmentBuilder
}=require('discord.js');
const path=require('node:path');
const sharp=require('sharp');
const command=new SlashCommandBuilder().setName('painelmetas').setDescription('Publicar o painel diário de metas')
 .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
const id=v=>/^\d{15,25}$/.test(String(v||''));
const dayAt=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const yesterday=()=>{const d=new Date(Date.now()-86400000);return dayAt(d)};
const api=()=>String(process.env.CENTRAL_API_URL||'').replace(/\/$/,'')+'/api/metas';
async function request(guildId,method='GET',body){
 if(!process.env.CENTRAL_API_URL||!process.env.BOT_SYNC_SECRET)throw Error('Configure CENTRAL_API_URL e BOT_SYNC_SECRET para sincronizar as Metas.');
 const r=await fetch(api()+'?guildId='+encodeURIComponent(guildId)+'&source=bot',{method,headers:{'Content-Type':'application/json','X-Bot-Secret':process.env.BOT_SYNC_SECRET},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.error||'Falha ao sincronizar Metas (HTTP '+r.status+').');
 return data;
}
const row=(...components)=>new ActionRowBuilder().addComponents(...components);
const panelCache=new Map();
const closing=new Set();
const btn=(customId,label,style,emoji)=>new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style).setEmoji(emoji);
const safe=s=>String(s||'').replaceAll('@','@\u200b').slice(0,1000);
async function panel(config={}){
 const embed=new EmbedBuilder().setColor(0xe32d4d).setTitle('🎯 SISTEMA DE METAS DIÁRIAS')
  .setDescription('Registre sua meta do dia com seu nome, ID RP, descrição e uma imagem obrigatória como comprovante.\n\n**Período:** começa às **00:00** e termina às **00:00** do dia seguinte, no horário de Brasília.\n\nA administração analisa os comprovantes. Ao fechar o dia, o Nero publica automaticamente quem cumpriu e quem não cumpriu a meta.')
  .setFooter({text:'NERO BOT • METAS DIÁRIAS'});
 let files=[];
 if(config.bannerUrl)embed.setImage(config.bannerUrl);
 else{const png=await sharp(path.join(__dirname,'..','assets','metas-banner.svg')).png().toBuffer();embed.setImage('attachment://metas-banner.png');files=[new AttachmentBuilder(png,{name:'metas-banner.png'})];}
 return {embeds:[embed],components:[row(btn('metas:register','Registrar meta',ButtonStyle.Success,'📝'),btn('metas:settings','Configurações',ButtonStyle.Secondary,'⚙️'))],...(files.length?{files}:{})};
}
function registerModal(){
 const m=new ModalBuilder().setCustomId('metas:submit').setTitle('Registrar meta diária');
 const fields=[
  ['name','Nome do membro','Nome que será exibido',TextInputStyle.Short,90],
  ['rpId','ID RP / personagem','Seu ID no jogo',TextInputStyle.Short,80],
  ['description','Descrição da meta','Explique a meta realizada hoje',TextInputStyle.Paragraph,1200]
 ];
 for(const [id,label,placeholder,style,max] of fields)m.addComponents(row(new TextInputBuilder().setCustomId(id).setLabel(label).setPlaceholder(placeholder).setStyle(style).setMaxLength(max).setRequired(true)));
 return m;
}
function settingsModal(config={}){
 const m=new ModalBuilder().setCustomId('metas:save-settings').setTitle('Configurações das metas');
 const fields=[
  ['participantRoles','Cargos participantes (IDs separados por vírgula)',(config.participantRoles||[]).join(', '),TextInputStyle.Paragraph,900],
  ['reviewerRoles','Cargos que analisam (IDs separados por vírgula)',(config.reviewerRoles||[]).join(', '),TextInputStyle.Paragraph,900],
  ['channels','IDs dos canais: autolog, resultado, análise (separados por vírgula)',[config.autoLogChannelId,config.resultChannelId,config.reviewChannelId].join(', '),TextInputStyle.Paragraph,100],
  ['bannerUrl','URL HTTPS do banner (opcional)',config.bannerUrl||'',TextInputStyle.Short,500]
 ];
 for(const [id,label,value,style,max] of fields){const input=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(id!=='bannerUrl');if(value)input.setValue(String(value).slice(0,max));m.addComponents(row(input));}
 return m;
}
async function refreshPanel(guild,config){
 const ref=config.panel;
 if(!ref?.channelId||!ref?.messageId)return;
 const fingerprint=JSON.stringify({bannerUrl:config.bannerUrl||'',panel:ref});
 if(panelCache.get(guild.id)===fingerprint)return;
 const channel=await guild.channels.fetch(ref.channelId);
 if(!channel?.isTextBased())throw Error('Canal do painel de Metas inválido.');
 const message=await channel.messages.fetch(ref.messageId);
 await message.edit(await panel(config));
 panelCache.set(guild.id,fingerprint);
}
async function publish(i){
 await i.deferReply({ephemeral:true});
 const config=(await request(i.guildId)).config||{};
 const channel=i.channel;if(!channel?.send)throw Error('Não encontrei um canal válido para publicar.');
 const message=await channel.send(await panel(config));
 const saved=await request(i.guildId,'POST',{action:'panel',channelId:channel.id,messageId:message.id,actorId:i.user.id});panelCache.set(i.guildId,JSON.stringify({bannerUrl:(saved.config||{}).bannerUrl||'',panel:{channelId:channel.id,messageId:message.id}}));
 return i.editReply({content:'✅ Painel de Metas publicado neste canal.'});
}
async function handle(i,client){
 if(!i.inGuild())return false;
 if(i.isChatInputCommand()&&i.commandName==='painelmetas'){await publish(i);return true;}
 if(i.isButton()&&i.customId==='metas:register'){await i.showModal(registerModal());return true;}
 if(i.isButton()&&i.customId==='metas:settings'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Somente administradores podem configurar as Metas.',ephemeral:true});
  await i.showModal(settingsModal({}));return true;
 }
 if(i.isModalSubmit()&&i.customId==='metas:save-settings'){
  if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator))return i.reply({content:'Sem permissão.',ephemeral:true});
  await i.deferReply({ephemeral:true});
  const get=k=>i.fields.getTextInputValue(k).trim();
  const ids=k=>get(k).split(/[\s,;]+/).filter(Boolean);
  const channels=get('channels').split(/[\s,;]+/).filter(Boolean);
  const config={participantRoles:ids('participantRoles'),reviewerRoles:ids('reviewerRoles'),autoLogChannelId:channels[0]||'',resultChannelId:channels[1]||'',reviewChannelId:channels[2]||'',bannerUrl:get('bannerUrl')};
  if(!config.participantRoles.length||!config.participantRoles.every(id)||!config.reviewerRoles.every(id))throw Error('Informe IDs de cargos Discord válidos.');
  if(!id(config.autoLogChannelId)||!id(config.resultChannelId)||!id(config.reviewChannelId)||new Set([config.autoLogChannelId,config.resultChannelId,config.reviewChannelId]).size!==3)throw Error('Informe três canais diferentes e válidos: autolog, resultado e análise.');
  const [guildRoles,guildChannels]=await Promise.all([i.guild.roles.fetch(),i.guild.channels.fetch()]);
  if(config.participantRoles.some(r=>!guildRoles.has(r)||guildRoles.get(r).managed)||config.reviewerRoles.some(r=>!guildRoles.has(r)||guildRoles.get(r).managed))throw Error('Um dos cargos não pertence a este servidor.');
  if([config.autoLogChannelId,config.resultChannelId,config.reviewChannelId].some(id=>!guildChannels.get(id)?.isTextBased()))throw Error('Um dos canais não pertence a este servidor ou não aceita mensagens.');
  if(config.bannerUrl){const u=new URL(config.bannerUrl);if(u.protocol!=='https:'||!/^https:\/\//.test(config.bannerUrl))throw Error('O banner precisa usar HTTPS.');}
  const saved=await request(i.guildId,'POST',{action:'settings',config,actorId:i.user.id});
  await refreshPanel(i.guild,saved.config||config).catch(e=>console.warn('[Metas] Não foi possível atualizar o painel:',e.message));
  return i.editReply({content:'✅ Configurações salvas. O site e o Discord usam a mesma configuração.'});
 }
 if(i.isModalSubmit()&&i.customId==='metas:submit'){
  await i.deferReply({ephemeral:true});
  const name=i.fields.getTextInputValue('name').trim(),rpId=i.fields.getTextInputValue('rpId').trim(),description=i.fields.getTextInputValue('description').trim();
  if(!name||!rpId||description.length<5)return i.editReply('Preencha nome, ID RP e uma descrição válida.');
  const config=(await request(i.guildId)).config||{};
  const participant=await i.guild.members.fetch(i.user.id);
  if(!(config.participantRoles||[]).some(r=>participant.roles.cache.has(r)))return i.editReply('Seu usuário não possui um dos cargos participantes configurados.');
  await i.editReply('📷 Agora envie **uma imagem** neste canal para comprovar sua meta. Você tem 5 minutos. A imagem é obrigatória.');
  const collected=await i.channel.awaitMessages({filter:m=>m.author.id===i.user.id&&m.attachments.some(a=>(a.contentType||'').startsWith('image/')),max:1,time:300000,errors:['time']}).catch(()=>null);
  if(!collected?.size)return i.followUp({content:'⏰ Tempo esgotado. Nenhuma meta foi registrada; tente novamente.',ephemeral:true});
  const attachment=collected.first().attachments.find(a=>(a.contentType||'').startsWith('image/'));
  const saved=await request(i.guildId,'POST',{action:'submit',userId:i.user.id,displayName:name,rpId,description,evidenceUrl:attachment.url,day:dayAt()});
  const review=await i.guild.channels.fetch(config.reviewChannelId).catch(()=>null);
  if(review?.isTextBased()){
   const embed=new EmbedBuilder().setColor(0xf59e0b).setTitle('📥 NOVA META PARA ANÁLISE').setDescription('**Membro:** <@'+i.user.id+'>\n**Nome:** '+safe(name)+'\n**ID RP:** '+safe(rpId)+'\n**Descrição:** '+safe(description)).setImage(attachment.url).setFooter({text:'Meta diária • '+dayAt()});
   const reviewPost=await review.send({embeds:[embed],components:[row(btn('metas:approve:'+saved.id,'Aprovar',ButtonStyle.Success,'✅'),btn('metas:reject:'+saved.id,'Reprovar',ButtonStyle.Danger,'❌'))],allowedMentions:{users:[i.user.id]}});
   await request(i.guildId,'POST',{action:'review-message',submissionId:saved.id,channelId:review.id,messageId:reviewPost.id});
  }
  return i.followUp({content:'✅ Meta enviada para análise. O comprovante foi registrado.',ephemeral:true});
 }
 if(i.isButton()&&/^metas:(approve|reject):/.test(i.customId)){
  const [,action,submissionId]=i.customId.split(':');
  const cfg=(await request(i.guildId)).config||{};
  const m=await i.guild.members.fetch(i.user.id);
  if(!m.permissions.has(PermissionFlagsBits.Administrator)&&!(cfg.reviewerRoles||[]).some(r=>m.roles.cache.has(r)))return i.reply({content:'Você não tem permissão para analisar metas.',ephemeral:true});
  if(action==='reject'){
   const modal=new ModalBuilder().setCustomId('metas:reject:'+submissionId+':'+i.channelId+':'+i.message.id).setTitle('Motivo da reprovação').addComponents(row(new TextInputBuilder().setCustomId('reason').setLabel('Motivo').setStyle(TextInputStyle.Paragraph).setMinLength(3).setMaxLength(500).setRequired(true)));
   await i.showModal(modal);return true;
  }
  await i.deferReply({ephemeral:true});
  const result=await request(i.guildId,'POST',{action:'decision',submissionId,status:'approved',reviewerId:i.user.id});
    if(i.message.embeds[0])await i.message.edit({embeds:[EmbedBuilder.from(i.message.embeds[0]).setTitle('✅ META APROVADA').setColor(0x22c55e)],components:[]});
  await i.editReply(result.dmSent?'✅ Meta aprovada e membro notificado no privado.':'✅ Meta aprovada. Não foi possível confirmar o envio da mensagem privada.');return true;
 }
 if(i.isModalSubmit()&&i.customId.startsWith('metas:reject:')){
  const parts=i.customId.split(':'),submissionId=parts[2],reviewChannelId=parts[3],reviewMessageId=parts[4],cfg=(await request(i.guildId)).config||{},m=await i.guild.members.fetch(i.user.id);
  if(!m.permissions.has(PermissionFlagsBits.Administrator)&&!(cfg.reviewerRoles||[]).some(r=>m.roles.cache.has(r)))return i.reply({content:'Sem permissão.',ephemeral:true});
  await i.deferReply({ephemeral:true});
  const reason=i.fields.getTextInputValue('reason').trim();
  const result=await request(i.guildId,'POST',{action:'decision',submissionId,status:'rejected',reviewerId:i.user.id,reason});
    if(reviewChannelId&&reviewMessageId){const ch=await i.guild.channels.fetch(reviewChannelId).catch(()=>null);const msg=await ch?.messages.fetch(reviewMessageId).catch(()=>null);if(msg?.embeds[0])await msg.edit({embeds:[EmbedBuilder.from(msg.embeds[0]).setTitle('❌ META REPROVADA').setColor(0xef4444).setFooter({text:'Motivo: '+safe(reason).slice(0,180)})],components:[]}).catch(()=>{});}
  await i.editReply({content:result.dmSent?'Reprovação registrada e membro notificado no privado.':'Reprovação registrada; não foi possível confirmar o envio da mensagem privada.'});return true;
 }
 return false;
}
async function closeDaily(client){
 for(const guild of client.guilds.cache.values()){
  if(closing.has(guild.id))continue;
  closing.add(guild.id);
  try{
   const data=await request(guild.id),cfg=data.config||{},day=yesterday();
   await refreshPanel(guild,cfg).catch(e=>console.warn('[Metas] Atualização do painel:',e.message));
   if(!cfg.resultChannelId||cfg.lastClosedDay===day)continue;
   const roster=await guild.members.fetch();
   const participants=[...roster.values()].filter(m=>!m.user.bot&&(cfg.participantRoles||[]).some(r=>m.roles.cache.has(r)));
   const approved=new Set((data.submissions||[]).filter(s=>s.day===day&&s.status==='approved').map(s=>s.user_id));
   const done=participants.filter(m=>approved.has(m.id)),notDone=participants.filter(m=>!approved.has(m.id));
   const submitted=new Set((data.submissions||[]).filter(s=>s.day===day).map(s=>s.user_id));
   const delivered=participants.filter(m=>submitted.has(m.id)),notDelivered=participants.filter(m=>!submitted.has(m.id));
   const mention=list=>list.length?list.map(m=>'<@'+m.id+'>').join('\n'):'—';
   if(cfg.autoLogChannelId){
    const auto=await guild.channels.fetch(cfg.autoLogChannelId);
    if(!auto?.isTextBased())throw Error('Canal de autolog inválido.');
    const autoEmbed=new EmbedBuilder().setColor(0x64748b).setTitle('🧾 AUTOLOG DE ENTREGAS • '+day)
     .setDescription('**Entregaram o comprovante**\n'+mention(delivered)+'\n\n**Não entregaram o comprovante**\n'+mention(notDelivered));
    await auto.send({embeds:[autoEmbed],allowedMentions:{users:participants.map(m=>m.id)}});
   }
   const channel=await guild.channels.fetch(cfg.resultChannelId);
   if(!channel?.isTextBased())throw Error('Canal do relatório diário inválido.');
   const embed=new EmbedBuilder().setColor(0xe32d4d).setTitle('📊 RESULTADO DAS METAS • '+day)
    .setDescription('### ✅ Meta cumprida\n'+mention(done)+'\n\n### ❌ Meta não cumprida\n'+mention(notDone))
    .setFooter({text:'NERO BOT • Encerramento automático às 00:00 (Brasília)'});
   await channel.send({embeds:[embed],allowedMentions:{users:participants.map(m=>m.id)}});
   await request(guild.id,'POST',{action:'closed',day});
  }catch(e){console.error('[Metas] Fechamento diário '+guild.id+':',e.message)}
  finally{closing.delete(guild.id);}
 }
}
function install(client){
 const timer=setInterval(()=>closeDaily(client).catch(e=>console.error('[Metas]',e.message)),30000);timer.unref?.();
}
module.exports={command,commands:[command],handle,install,panel};
