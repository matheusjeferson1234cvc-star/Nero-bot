'use strict';
const panelGif=require('./panel-gif');
const {sendDM}=require('./private-message');
const dmCards=require('./panel-cards');
const D=require('discord.js');
const path=require('node:path');
const store=require('./store');
const guard=require('./resource-guard');
const {PermissionFlagsBits:P,ButtonStyle:B,MessageFlags:F}=D;
const safe=v=>String(v??'').replace(/@/g,'@\u200b').replace(/[<>]/g,'').slice(0,900);
function approvedRoleIds(settings={}){const current=Array.isArray(settings.approvedRoleIds)?settings.approvedRoleIds:[];const legacy=settings.approvedRoleId?[settings.approvedRoleId]:[];return [...new Set((current.length?current:legacy).filter(id=>typeof id==='string'&&/^\d{15,25}$/.test(id)))];}
const state=g=>{const root=store.get(g.id);root.registration??={settings:{enabled:true,logChannelId:null,approvedRoleIds:[],approvedRoleId:null,reviewerRoleIds:[],removeRoleIds:[],nicknameTag:'',nicknameTemplate:'『{tag}』 {name} {id}',bannerUrl:null,panelTitle:'Central de Registro',panelDescription:'Realize seu registro oficial. Preencha os dados e envie a foto de comprovação.'},records:{},nextId:1,panel:null,history:[]};root.registration.settings??={};root.registration.records??={};root.registration.history??=[];return root.registration;};
const row=(...c)=>new D.ActionRowBuilder().addComponents(...c);
const btn=(id,label,style=B.Secondary,emoji)=>{const b=new D.ButtonBuilder().setCustomId(id).setStyle(style);if(label)b.setLabel(label);if(emoji)b.setEmoji(emoji);return b;};
const eph={flags:F.Ephemeral,allowedMentions:{parse:[]}};
function publicPanel(g,s,client){
 const {ContainerBuilder,TextDisplayBuilder,MediaGalleryBuilder,MediaGalleryItemBuilder,SeparatorBuilder,SeparatorSpacingSize,SectionBuilder,ThumbnailBuilder}=D;
 const container=new ContainerBuilder().setAccentColor(0xb42332);
 const banner=s.bannerUrl||'attachment://nero-registro.gif';
 container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(
  new MediaGalleryItemBuilder().setURL(banner).setDescription('NERO REGISTRO')
 ));
 const title=s.panelTitle||'Central de Registro';
 const description=s.panelDescription||'Utilize este painel para realizar seu registro oficial na organização.\nApós concluir o formulário, seus dados serão processados e sua identificação será atualizada automaticamente.';
 const section=new SectionBuilder().addTextDisplayComponents(
  new TextDisplayBuilder().setContent('## 🪪 | '+safe(title)),
  new TextDisplayBuilder().setContent(safe(description))
 );
 const logo=client?.user?.displayAvatarURL?.({extension:'png',size:256})||g.iconURL?.({extension:'png',size:256})||'https://cdn.discordapp.com/embed/avatars/0.png';
 if(logo)section.setThumbnailAccessory(new ThumbnailBuilder().setURL(logo).setDescription('Ícone do servidor'));
 container.addSectionComponents(section);
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addActionRowComponents(row(btn('nero-reg:apply','Registre-se',B.Success,'📝'),btn('nero-reg:settings','',B.Secondary,'⚙️')));
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# 🤖 Organizações • Roleplay | Desenvolvido por Cetus'));
 const files=s.bannerUrl?[]:[panelGif('registro')];
 return {components:[container],flags:F.IsComponentsV2,files,allowedMentions:{parse:[]}};
}
function settingsPanel(s){
 const {ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SeparatorSpacingSize,ChannelSelectMenuBuilder,RoleSelectMenuBuilder,ChannelType}=D;
 const container=new ContainerBuilder().setAccentColor(0xb42332);
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('# ⚙️ Configuração de Registro\nConfigure somente os recursos do registro. Sem turnos ou equipes.'));
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 📌 Canal de LOG\n'+(s.logChannelId?'<#'+s.logChannelId+'>':'Selecione onde chegam os registros e decisões.')));
 container.addActionRowComponents(row(new ChannelSelectMenuBuilder().setCustomId('nero-reg:config-log').setPlaceholder('Selecionar canal de LOG').setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(1)));
 const approvedIds=approvedRoleIds(s);
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🏅 Cargos após aprovação\n'+(approvedIds.length?approvedIds.map(id=>'<@&'+id+'>').join(', '):'Selecione até 25 cargos que serão adicionados.')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-role').setPlaceholder('Selecionar cargos de aprovado (até 25)').setMinValues(1).setMaxValues(25)));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🗑️ Cargos para remover\n'+((s.removeRoleIds||[]).length?s.removeRoleIds.map(id=>'<@&'+id+'>').join(', '):'Opcional: cargos antigos removidos na aprovação.')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-remove').setPlaceholder('Selecionar cargos para remover').setMinValues(0).setMaxValues(25)));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 📣 Responsáveis pela análise\n'+(s.reviewerRoleIds?.length?s.reviewerRoleIds.map(id=>'<@&'+id+'>').join(', '):'Administradores do servidor')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-reviewers').setPlaceholder('Selecionar cargos responsáveis').setMinValues(0).setMaxValues(25)));
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🏷️ TAG e nome automático\n**TAG:** '+safe(s.nicknameTag||'Não definida')+'\n**Apelido:** 『'+safe(s.nicknameTag||'TAG')+'』 Nome ID\nSem barra ou ponto entre o nome e o ID.'));
 container.addActionRowComponents(row(btn('nero-reg:tag','Adicionar / editar TAG',B.Primary,'🏷️'),btn('nero-reg:banner','Alterar banner',B.Secondary,'🖼️')));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# NERO • Configuração exclusiva do Registro'));
 return {components:[container],flags:F.IsComponentsV2,allowedMentions:{parse:[]}};
}
function tagModal(s){
 const m=new D.ModalBuilder().setCustomId('nero-reg:tagmodal').setTitle('Adicionar TAG');
 const tag=new D.TextInputBuilder().setCustomId('tag').setStyle(D.TextInputStyle.Short).setMaxLength(12).setRequired(true);
 if(s.nicknameTag)tag.setValue(s.nicknameTag);
 m.addLabelComponents(new D.LabelBuilder().setLabel('TAG do registro').setDescription('O apelido ficará no formato 『TAG』 Nome ID, sem barra ou ponto.').setTextInputComponent(tag));
 return m;
}
function bannerModal(){
 const m=new D.ModalBuilder().setCustomId('nero-reg:banner-submit').setTitle('Banner do Registro');
 const upload=new D.FileUploadBuilder().setCustomId('bannerFile').setMinValues(0).setMaxValues(1).setRequired(false);
 const reset=new D.TextInputBuilder().setCustomId('reset').setStyle(D.TextInputStyle.Short).setMaxLength(20).setRequired(false);
 m.addLabelComponents(
  new D.LabelBuilder().setLabel('Anexar novo banner GIF').setDescription('Envie um GIF de até 6 MB.').setFileUploadComponent(upload),
  new D.LabelBuilder().setLabel('Restaurar banner padrão (opcional)').setTextInputComponent(reset)
 );
 return m;
}
async function uploadRegistrationBanner(i,attachment){
 if(!attachment)return null;
 if(attachment.size>6*1024*1024)throw Error('O GIF deve ter no máximo 6 MB.');
 if(attachment.contentType&&attachment.contentType.toLowerCase()!=='image/gif')throw Error('Anexe um arquivo GIF válido.');
 const downloaded=await fetch(attachment.url,{signal:AbortSignal.timeout(20000)});
 if(!downloaded.ok)throw Error('Falha ao baixar GIF do Discord (HTTP '+downloaded.status+').');
 const bytes=Buffer.from(await downloaded.arrayBuffer());
 if(!bytes.length||bytes.length>6*1024*1024||!['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))throw Error('O arquivo anexado não é um GIF válido de até 6 MB.');
 const base=String(process.env.NERO_BOT_API||process.env.CENTRAL_API_URL||'').trim().replace(/\/+$/,'').replace(/\/api$/i,'');
 const secret=String(process.env.BOT_SYNC_SECRET||'').trim();
 if(!base||!secret)throw Error('A conexão de armazenamento do banner não está configurada no bot.');
 const response=await fetch(base+'/api/image-upload?guildId='+encodeURIComponent(i.guildId),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify({fileName:attachment.name||'registro-banner.gif',mimeType:'image/gif',data:bytes.toString('base64'),purpose:'registro'}),signal:AbortSignal.timeout(30000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.url)throw Error(result.error||'Falha ao salvar o GIF (HTTP '+response.status+').');
 return result.url;
}
function reviewEmbed(guild,r){
 return new D.EmbedBuilder().setColor(r.status==='pending'?0xd97706:r.status==='approved'?0x16a34a:0xdc2626).setTitle('📋 Novo Registro • '+(r.code||r.id))
 .setDescription('**Nome na cidade:** '+safe(r.cityName)+'\n**ID:** '+safe(r.playerId)+'\n**WhatsApp:** '+safe(r.whatsapp)+'\n**Discord:** <@'+r.userId+'>\n**Status:** '+r.status.toUpperCase())
 .setImage(r.evidenceUrl).setFooter({text:guild.name+' • NERO Registro'}).setTimestamp(new Date(r.submittedAt));
}
function canReview(member,s){return member.permissions.has(P.Administrator)||(s.reviewerRoleIds||[]).some(id=>member.roles.cache.has(id));}
function saveHistory(s,record){const index=s.history.findIndex(item=>item.id===record.id);if(index>=0)s.history[index]={...record};else s.history.unshift({...record});s.history=s.history.slice(0,500);}
function nicknameFor(settings,record){
 const rawTag=String(settings.nicknameTag||'').trim();
 const tag=rawTag.replace(/^『+|』+$/g,'').trim();
 const name=String(record.cityName||'').replace(/\s+/g,' ').trim();
 const id=String(record.playerId||'').replace(/\s+/g,' ').trim();
 const prefix=tag?'『'+tag+'』 ':'';
 const suffix=id?' '+id:'';
 const available=Math.max(0,32-Array.from(prefix+suffix).length);
 return Array.from(prefix).concat(Array.from(name).slice(0,available),Array.from(suffix)).join('').trim();
}
function registrationRequirements(s){const approved=approvedRoleIds(s);return [guard.channel(s.logChannelId,'Canal de análise do Registro',{private:true,permissions:['ViewChannel','SendMessages','EmbedLinks']}),guard.guildPerms('ManageRoles','ManageNicknames'),...(approved.length?approved.map(id=>guard.role(id,'Cargo de aprovado',{editable:true,safe:true})):[guard.role(null,'Cargo de aprovado')]),...(s.removeRoleIds||[]).map(id=>guard.role(id,'Cargo a remover',{editable:true}))];}
function registrationModal(){
 const m=new D.ModalBuilder().setCustomId('nero-reg:submit').setTitle('Registro oficial');
 const field=(id,label,max)=>new D.LabelBuilder().setLabel(label).setTextInputComponent(new D.TextInputBuilder().setCustomId(id).setStyle(D.TextInputStyle.Short).setMaxLength(max).setRequired(true));
 const photo=new D.FileUploadBuilder().setCustomId('evidence').setMinValues(1).setMaxValues(1).setRequired(true);
 m.addLabelComponents(
  field('city','Nome na cidade',90),
  field('playerId','ID do jogador',32),
  field('whatsapp','Número do WhatsApp',24),
  new D.LabelBuilder().setLabel('Foto do registro').setDescription('Anexe a imagem de comprovação do seu registro. JPG, PNG ou WEBP.').setFileUploadComponent(photo)
 );
 return m;
}
const processing=new Set();
async function handle(i,client,siteSync){
 // showModal pode resolver sem valor. Só false libera a interação para outros módulos.
 return (await dispatchRegistration(i,client,siteSync))!==false;
}
async function dispatchRegistration(i,client,siteSync){
 const [,action,id]=i.customId?.split(':')||[];
 if(!i.guild||!i.customId?.startsWith('nero-reg:')||!['submit','approve','reject'].includes(action))
  return processInteraction(i,client,siteSync);
 // Reserve the record before any async permission checks or Discord changes.
 const key=i.guild.id+':' + (action==='submit'?'member:'+i.user.id:'record:'+id);
 if(processing.has(key))return i.reply({...eph,content:'Este registro já está em processamento.'});
 processing.add(key);
 try{return await processInteraction(i,client,siteSync);}
 finally{processing.delete(key);}
}
async function processInteraction(i,client,siteSync){
 if(i.isChatInputCommand()&&i.commandName==='painelregistro'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem publicar o painel.'});
  const s=state(i.guild),ch=i.options.getChannel('canal')||i.channel;
  if(!ch?.isTextBased())return i.reply({...eph,content:'Escolha um canal de texto.'});
  await i.deferReply(eph);
  const payload=publicPanel(i.guild,s.settings,client);
  let msg=null;
  if(s.panel?.channelId===ch.id&&s.panel?.messageId)msg=await ch.messages.fetch(s.panel.messageId).catch(()=>null);
  if(msg?.author?.id===client.user.id)await msg.edit({...payload,attachments:[]});
  else msg=await ch.send(payload);
  s.panel={channelId:ch.id,messageId:msg.id};store.save();
  return i.editReply({content:'✅ Painel de Registro publicado/atualizado em <#'+ch.id+'>.'});
 }
 if(!i.customId?.startsWith('nero-reg:'))return false;
 const [ns,action,arg]=i.customId.split(':');
 if(!i.guild)return false;
 const g=i.guild,s=state(g),root=store.get(g.id);
 if(i.isButton()&&action==='apply'){
  if(s.settings.enabled===false)return i.reply({...eph,content:'As inscrições de registro estão temporariamente fechadas.'});
  if(Object.values(s.records).some(r=>r.userId===i.user.id&&r.status==='pending'))return i.reply({...eph,content:'Você já possui um registro aguardando análise.'});
  if(await guard.warn(i,'Registro',registrationRequirements(s.settings)))return true;
  const shown=await i.showModal(registrationModal());
  require('./usage-monitor').confirmed(i,'Abriu o formulário de registro.');
  return shown;
 }
 if(i.isModalSubmit()&&action==='submit'){
  if(s.settings.enabled===false)return i.reply({...eph,content:'As inscrições de registro estão temporariamente fechadas.'});
  if(Object.values(s.records).some(r=>r.userId===i.user.id&&r.status==='pending'))return i.reply({...eph,content:'Você já possui um registro aguardando análise.'});
  await i.deferReply(eph);
  if(await guard.warn(i,'Registro',registrationRequirements(s.settings)))return true;
  const cityName=i.fields.getTextInputValue('city').trim(),playerId=i.fields.getTextInputValue('playerId').trim(),whatsapp=i.fields.getTextInputValue('whatsapp').trim();
  if(!cityName||!playerId||whatsapp.replace(/\D/g,'').length<8)return i.editReply({content:'Confira o nome, ID e número do WhatsApp.'});
  const photo=i.fields.getUploadedFiles('evidence',true)?.first();
  if(!photo||(photo.contentType&&!photo.contentType.startsWith('image/')))return i.editReply({content:'📸 Anexe uma foto válida do registro para continuar.'});
  if(photo.size>8*1024*1024)return i.editReply({content:'A imagem ultrapassa o limite de 8 MB.'});
  const record={id:require('node:crypto').randomUUID(),code:'REG-'+String(s.nextId++).padStart(6,'0'),guildId:g.id,userId:i.user.id,cityName,playerId,whatsapp,evidenceUrl:photo.url,status:'pending',submittedAt:Date.now(),reviewedBy:null,reviewedAt:null};
  const logId=s.settings.logChannelId;if(!logId)return i.editReply({content:'⚠️ O canal de LOG ainda não foi configurado. Avise a administração.'});
  const log=await g.channels.fetch(logId).catch(()=>null);if(!log?.isTextBased())return i.editReply({content:'⚠️ O canal de LOG configurado está indisponível.'});
  if(log.guildId!==g.id||log.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)!==false)
   return i.editReply({content:'O canal de registro precisa ser privado e pertencer ao servidor. Avise a administração.'});
  const msg=await log.send({embeds:[reviewEmbed(g,record)],components:[row(btn('nero-reg:approve:'+record.id,'Aprovar',B.Success,'✅'),btn('nero-reg:reject:'+record.id,'Reprovar',B.Danger,'❌'))],allowedMentions:{parse:[]}});
  record.messageId=msg.id;record.logChannelId=log.id;s.records[record.id]=record;saveHistory(s,record);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  require('./usage-monitor').confirmed(i,'Enviou o formulário de registro para análise.');
  return i.editReply({content:'✅ Registro enviado para análise. Você receberá o resultado no privado.'});
 }
 if(i.isButton()&&(action==='approve'||action==='reject')){
  const record=s.records[arg];if(!record)return i.reply({...eph,content:'Registro não encontrado.'});
  const reviewer=await g.members.fetch(i.user.id);if(record.userId===i.user.id||!canReview(reviewer,s.settings))return i.reply({...eph,content:'Você não tem permissão para analisar registros.'});
  if(record.status!=='pending')return i.reply({...eph,content:'Este registro já foi analisado.'});
  if(action==='reject'){const reasonField=new D.TextInputBuilder().setCustomId('reason').setStyle(D.TextInputStyle.Paragraph).setMaxLength(500).setRequired(true);return i.showModal(new D.ModalBuilder().setCustomId('nero-reg:reject:'+arg).setTitle('Reprovar registro').addLabelComponents(new D.LabelBuilder().setLabel('Motivo da reprovação').setTextInputComponent(reasonField)));}
  await i.deferReply(eph);
  const target=await g.members.fetch(record.userId).catch(()=>null);if(!target)return i.editReply({content:'❌ O membro não está mais no servidor. O registro continua pendente.'});
  const approvedIds=approvedRoleIds(s.settings);
  if(!approvedIds.length)return i.editReply({content:'⚠️ Não é possível aprovar este registro: nenhum cargo de aprovado está configurado. Abra ⚙️ Configuração de Registro e selecione pelo menos um cargo. O registro continua pendente.'});
  const approvedRoles=await Promise.all(approvedIds.map(id=>g.roles.fetch(id).catch(()=>null)));
  if(approvedRoles.some(role=>!role||role.id===g.id||role.managed||!role.editable||role.permissions.has(P.Administrator)))return i.editReply({content:'❌ Um dos cargos de aprovado é administrativo, não existe mais ou está acima do cargo do NERO. Ajuste a hierarquia e selecione cargos válidos. O registro continua pendente.'});
  const approvedSet=new Set(approvedIds);
  const botMember=g.members.me||await g.members.fetchMe().catch(()=>null);
  if(!botMember?.permissions.has(P.ManageRoles))return i.editReply({content:'❌ O NERO precisa da permissão **Gerenciar cargos** para concluir a aprovação.'});
  if(!botMember?.permissions.has(P.ManageNicknames))return i.editReply({content:'❌ O NERO precisa da permissão **Gerenciar apelidos** para concluir a aprovação.'});
  if(!target.manageable)return i.editReply({content:'❌ Não foi possível editar este membro. Coloque o cargo mais alto do NERO acima dos cargos dele. O dono do servidor não pode ser gerenciado pelo bot.'});
  const nick=nicknameFor(s.settings,record);
  if(!nick)return i.editReply({content:'❌ O apelido ficou vazio. Confira o nome informado no registro.'});
  const previousNickname=target.nickname;
  const rolesToAdd=approvedRoles.filter(role=>!target.roles.cache.has(role.id));
  try{if(rolesToAdd.length)await target.roles.add(rolesToAdd,'Registro aprovado pelo NERO');}
  catch(error){console.error('[Registro] Falha ao atribuir cargos:',error.code||error.message);return i.editReply({content:'❌ O Discord recusou a atribuição dos cargos. Confira Gerenciar cargos e a posição dos cargos do NERO. O registro continua pendente.'});}
  try{await target.setNickname(nick,'Registro aprovado pelo NERO');}
  catch(error){if(rolesToAdd.length)await target.roles.remove(rolesToAdd,'Reversão de aprovação incompleta pelo NERO').catch(()=>{});console.error('[Registro] Falha ao alterar apelido:',error.code||error.message);return i.editReply({content:'❌ O Discord recusou a alteração do apelido. Confira Gerenciar apelidos e a hierarquia do NERO. Os cargos recém-adicionados foram revertidos quando possível; o registro continua pendente.'});}
  for(const removeId of (s.settings.removeRoleIds||[])){if(!approvedSet.has(removeId)&&target.roles.cache.has(removeId)){const oldRole=await g.roles.fetch(removeId).catch(()=>null);if(oldRole?.editable)await target.roles.remove(oldRole,'Atualização de cargos após registro aprovado pelo NERO').catch(error=>console.warn('[Registro] Não foi possível remover cargo antigo:',removeId,error.code||error.message));}}
  record.status='approved';record.reviewedBy=i.user.id;record.reviewedAt=Date.now();record.nicknameBefore=previousNickname;record.nicknameAfter=nick;record.appliedTag=s.settings.nicknameTag||'';
  saveHistory(s,record);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  try{
   if(i.channel?.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)===false)
    await i.message.edit({embeds:[reviewEmbed(g,record)],components:[]});
   else await i.message.edit({content:'Registro analisado.',embeds:[],components:[]});
  }catch(error){console.warn('[Registro] Falha ao atualizar a análise:',error.code||error.message);}
  const dm=new D.EmbedBuilder().setColor(0xb42332).setTitle('✅ | REGISTRO APROVADO')
   .setDescription('Seu registro foi analisado e aprovado pela administração de **'+safe(g.name)+'**.\n\nSua identificação já foi atualizada automaticamente. Seja bem-vindo(a)!')
   .addFields({name:'👤 Nome na cidade',value:safe(record.cityName),inline:true},{name:'🆔 ID',value:safe(record.playerId),inline:true},{name:'🏷️ TAG aplicada',value:safe(record.appliedTag||'Não configurada'),inline:true},{name:'🎖️ Cargo recebido',value:safe(approvedRoles.map(approvedRole=>approvedRole.name).join(', ')),inline:true},{name:'🪪 Seu nome no Discord',value:safe(nick),inline:false})
   .setFooter({text:'NERO • Sistema Oficial de Registro'}).setTimestamp();
  const dmSent=await sendDM(target,g,{embeds:[dm],allowedMentions:{parse:[]}},dmCards.registration(record)).then(()=>true).catch(()=>false);
  require('./usage-monitor').confirmed(i,'Aprovou o registro e aplicou o apelido e os cargos.');
  return i.editReply({content:'✅ Registro aprovado. Apelido aplicado: **'+safe(nick)+'**. Cargo atribuído.'+(dmSent?' PV enviado.':' Não foi possível enviar PV.')});
 }
 if(i.isModalSubmit()&&action==='reject'){
  const record=s.records[arg];if(!record||record.status!=='pending')return i.reply({...eph,content:'Registro não encontrado ou já analisado.'});
  const reviewer=await g.members.fetch(i.user.id);if(record.userId===i.user.id||!canReview(reviewer,s.settings))return i.reply({...eph,content:'Você não tem permissão para analisar registros.'});
  const reason=i.fields.getTextInputValue('reason').trim();await i.deferReply(eph);
  record.status='rejected';record.reviewedBy=i.user.id;record.reviewedAt=Date.now();record.rejectionReason=reason;record.appliedTag='';saveHistory(s,record);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  try{
   if(i.channel?.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)===false)
    await i.message.edit({embeds:[reviewEmbed(g,record)],components:[]});
   else await i.message.edit({content:'Registro analisado.',embeds:[],components:[]});
  }catch(error){console.warn('[Registro] Falha ao atualizar a análise:',error.code||error.message);}
  const target=await g.members.fetch(record.userId).catch(()=>null);
  const dm=target?await sendDM(target,g,{embeds:[new D.EmbedBuilder().setColor(0xb42332).setTitle('❌ | REGISTRO NÃO APROVADO').setDescription('A equipe de **'+safe(g.name)+'** analisou seu registro e solicitou correções.\n\n**Motivo informado pela equipe:**\n'+safe(reason)+'\n\nApós corrigir as informações, procure a administração para enviar um novo registro.').setFooter({text:'NERO • Sistema Oficial de Registro'}).setTimestamp()],allowedMentions:{parse:[]}},dmCards.registration(record)).then(()=>true).catch(()=>false):false;
  require('./usage-monitor').confirmed(i,'Reprovou o registro.');
  return i.editReply({content:'Registro reprovado.'+(dm?' PV enviado.':' Não foi possível enviar PV.')});
 }
 if(i.isButton()&&action==='settings'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem abrir as configurações.'});
  return i.reply({...settingsPanel(s.settings),...eph,flags:F.Ephemeral|F.IsComponentsV2});
 }
 if(i.isButton()&&action==='banner'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem alterar o banner.'});
  return i.showModal(bannerModal());
 }
 if(i.isModalSubmit()&&action==='banner-submit'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem alterar o banner.'});
  await i.deferReply(eph);
  try{
   const attachment=i.fields.getUploadedFiles('bannerFile')?.first();
   const reset=i.fields.getTextInputValue('reset').trim().toLowerCase();
   if(!attachment&&reset!=='padrao')return i.editReply({content:'Anexe um GIF ou digite PADRAO para restaurar o banner original.'});
   s.settings.bannerUrl=attachment?await uploadRegistrationBanner(i,attachment):null;
   store.save();
   const channel=s.panel?.channelId?await g.channels.fetch(s.panel.channelId).catch(()=>null):null;
   const message=channel?.isTextBased()&&s.panel?.messageId?await channel.messages.fetch(s.panel.messageId).catch(()=>null):null;
   if(message?.author?.id===client.user.id)await message.edit({...publicPanel(g,s.settings,client),attachments:[]});
   try{await siteSync?.pushGuildSettings?.(g);siteSync?.requestUpdate?.(client,1200);}catch(e){console.warn('[Registro] Banner salvo no bot, mas a sincronização com o site ficou pendente:',e.message);}
   return i.editReply({content:'✅ Banner do painel de Registro atualizado.'+(message?' O painel publicado também foi atualizado.':' Publique novamente o painel para aplicar a alteração.')});
  }catch(error){console.error('[Registro] Falha ao atualizar banner:',error);return i.editReply({content:'❌ '+safe(error.message||'Não foi possível atualizar o banner.')});}
 }
 if(i.isButton()&&action==='tag'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem editar a TAG.'});
  return i.showModal(tagModal(s.settings));
 }
 if(i.isModalSubmit()&&action==='tagmodal'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem editar a TAG.'});
  const tag=i.fields.getTextInputValue('tag').trim();
  if(!tag)return i.reply({...eph,content:'Informe uma TAG válida.'});
  s.settings.nicknameTag=tag;s.settings.nicknameTemplate='『{tag}』 {name} {id}';store.save();siteSync?.pushGuildSettings(g).catch(e=>console.warn('[Registro] Sincronização das configurações com o site pendente:',e.message));
  if(i.isFromMessage?.()){const view=settingsPanel(s.settings);return i.update({components:view.components,allowedMentions:view.allowedMentions});}
  return i.reply({...eph,content:'✅ TAG salva. O apelido será aplicado no formato 『TAG』 Nome ID, sem barra ou ponto.'});
 }
 if(i.isChannelSelectMenu()&&action==='config-log'){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem configurar o registro.'});
  const selected=await g.channels.fetch(i.values[0]).catch(()=>null);if(!selected?.isTextBased())return i.reply({...eph,content:'Selecione um canal de texto válido.'});
  if(selected.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))return i.reply({...eph,content:'🔒 O canal de LOG precisa ser privado para evitar exposição de fotos e números de WhatsApp.'});
  const botPerms=selected.permissionsFor(g.members.me||client.user);if(!botPerms?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks]))return i.reply({...eph,content:'O NERO precisa de Ver canal, Enviar mensagens e Inserir links no canal de LOG.'});
  s.settings.logChannelId=i.values[0];store.save();siteSync?.requestUpdate(client,1200);
  const view=settingsPanel(s.settings);return i.update({components:view.components,allowedMentions:view.allowedMentions});
 }
 if(i.isRoleSelectMenu()&&['config-role','config-remove','config-reviewers'].includes(action)){
  if(!i.memberPermissions?.has(P.Administrator))return i.reply({...eph,content:'Somente administradores podem configurar o registro.'});
  if(action==='config-role'){
   if(!Array.isArray(i.values)||i.values.length<1)return i.reply({...eph,content:'Selecione pelo menos um cargo de aprovado. A configuração anterior foi mantida.'});
   const selectedRoles=await Promise.all(i.values.map(id=>g.roles.fetch(id).catch(()=>null)));
   if(selectedRoles.some(role=>!role||role.managed||!role.editable||role.permissions.has(P.Administrator)))return i.reply({...eph,content:'Escolha somente cargos sem Administrador, abaixo do NERO na hierarquia e que possam ser atribuídos pelo bot.'});
   s.settings.approvedRoleIds=i.values;
   delete s.settings.approvedRoleId;
  }
  if(action==='config-remove')s.settings.removeRoleIds=i.values;
  if(action==='config-reviewers')s.settings.reviewerRoleIds=i.values;
  store.save();siteSync?.requestUpdate(client,1200);const view=settingsPanel(s.settings);return i.update({components:view.components,allowedMentions:view.allowedMentions});
 }
 return false;
}
module.exports={handle,publicPanel,approvedRoleIds};
