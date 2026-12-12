'use strict';
const D=require('discord.js');
const path=require('node:path');
const store=require('./store');
const {PermissionFlagsBits:P,ButtonStyle:B,MessageFlags:F}=D;
const safe=v=>String(v??'').replace(/@/g,'@\u200b').replace(/[<>]/g,'').slice(0,900);
const state=g=>{const root=store.get(g.id);root.registration??={settings:{enabled:true,logChannelId:null,approvedRoleId:null,reviewerRoleIds:[],removeRoleIds:[],nicknameTag:'',nicknameTemplate:'[{tag}] {name} | {id}',bannerUrl:null,panelTitle:'Central de Registro',panelDescription:'Realize seu registro oficial. Preencha os dados e envie a foto de comprovação.'},records:{},nextId:1,panel:null,history:[]};root.registration.settings??={};root.registration.records??={};root.registration.history??=[];return root.registration;};
const row=(...c)=>new D.ActionRowBuilder().addComponents(...c);
const btn=(id,label,style=B.Secondary,emoji)=>{const b=new D.ButtonBuilder().setCustomId(id).setStyle(style);if(label)b.setLabel(label);if(emoji)b.setEmoji(emoji);return b;};
const eph={flags:F.Ephemeral,allowedMentions:{parse:[]}};
function publicPanel(g,s,client){
 const {ContainerBuilder,TextDisplayBuilder,MediaGalleryBuilder,MediaGalleryItemBuilder,SeparatorBuilder,SeparatorSpacingSize,SectionBuilder,ThumbnailBuilder}=D;
 const container=new ContainerBuilder().setAccentColor(0xb42332);
 const banner=s.bannerUrl||'attachment://nero-registro.gif';
 container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(banner).setDescription('NERO REGISTRO • banner oficial')));
 const title=s.panelTitle||'Central de Registro';
 const description=s.panelDescription||'Utilize este painel para realizar seu registro oficial na organização. Após concluir o formulário, seus dados serão analisados pela equipe e sua identificação será atualizada automaticamente.';
 const section=new SectionBuilder().addTextDisplayComponents(
  new TextDisplayBuilder().setContent('## 🪪 | '+safe(title)),
  new TextDisplayBuilder().setContent(safe(description))
 );
 const logo=client?.user?.displayAvatarURL({extension:'png',size:256})||g.iconURL({extension:'png',size:256});
 if(logo)section.setThumbnailAccessory(new ThumbnailBuilder().setURL(logo).setDescription('NERO • Registro'));
 container.addSectionComponents(section);
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addActionRowComponents(row(btn('nero-reg:apply','Registre-se',B.Secondary,'📝'),btn('nero-reg:settings','',B.Secondary,'⚙️')));
 container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# 🤖 Organizações • Roleplay | Desenvolvido por Cetus'));
 const files=s.bannerUrl?[]:[new D.AttachmentBuilder(path.join(__dirname,'..','assets','banners','org-registro.gif'),{name:'nero-registro.gif'})];
 return {components:[container],flags:F.IsComponentsV2,files,allowedMentions:{parse:[]}};
}
function settingsPanel(s){
 const {ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SeparatorSpacingSize,ChannelSelectMenuBuilder,RoleSelectMenuBuilder,ChannelType}=D;
 const container=new ContainerBuilder().setAccentColor(0xb42332);
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('# ⚙️ Configuração de Registro\nConfigure somente os recursos do registro. Sem turnos ou equipes.'));
 container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 📌 Canal de LOG\n'+(s.logChannelId?'<#'+s.logChannelId+'>':'Selecione onde chegam os registros e decisões.')));
 container.addActionRowComponents(row(new ChannelSelectMenuBuilder().setCustomId('nero-reg:config-log').setPlaceholder('Selecionar canal de LOG').setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(1)));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🏅 Cargo após aprovação\n'+(s.approvedRoleId?'<@&'+s.approvedRoleId+'>':'Selecione o cargo Novato ou cargo inicial.')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-role').setPlaceholder('Selecionar cargo de aprovado').setMinValues(1).setMaxValues(1)));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🗑️ Cargos para remover\n'+((s.removeRoleIds||[]).length?s.removeRoleIds.map(id=>'<@&'+id+'>').join(', '):'Opcional: cargos antigos removidos na aprovação.')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-remove').setPlaceholder('Selecionar cargos para remover').setMinValues(0).setMaxValues(25)));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 📣 Responsáveis pela análise\n'+(s.reviewerRoleIds?.length?s.reviewerRoleIds.map(id=>'<@&'+id+'>').join(', '):'Administradores do servidor')));
 container.addActionRowComponents(row(new RoleSelectMenuBuilder().setCustomId('nero-reg:config-reviewers').setPlaceholder('Selecionar cargos responsáveis').setMinValues(0).setMaxValues(25)));
 container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('### 🏷️ TAG e nome automático\n**TAG:** '+safe(s.nicknameTag||'Não definida')+'\n**Modelo:** '+safe(s.nicknameTemplate||'[{tag}] {name} | {id}')+'\nA TAG será aplicada junto ao nome e ID na aprovação.'));
 container.addActionRowComponents(row(btn('nero-reg:tag','Adicionar / editar TAG',B.Primary,'🏷️')));
 container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# NERO • Configuração exclusiva do Registro'));
 return {components:[container],flags:F.IsComponentsV2,allowedMentions:{parse:[]}};
}
function tagModal(s){
 const m=new D.ModalBuilder().setCustomId('nero-reg:tagmodal').setTitle('TAG e nome automático');
 const tag=new D.TextInputBuilder().setCustomId('tag').setLabel('TAG que será aplicada').setStyle(D.TextInputStyle.Short).setMaxLength(12).setRequired(true);if(s.nicknameTag)tag.setValue(s.nicknameTag);
 const template=new D.TextInputBuilder().setCustomId('template').setLabel('Modelo: {tag}, {name}, {id}').setStyle(D.TextInputStyle.Short).setMaxLength(32).setRequired(true);template.setValue(s.nicknameTemplate||'[{tag}] {name} | {id}');
 m.addComponents(row(tag),row(template));return m;
}

function reviewEmbed(guild,r){
 return new D.EmbedBuilder().setColor(r.status==='pending'?0xd97706:r.status==='approved'?0x16a34a:0xdc2626).setTitle('📋 Novo Registro • '+(r.code||r.id))
 .setDescription('**Nome na cidade:** '+safe(r.cityName)+'\n**ID:** '+safe(r.playerId)+'\n**WhatsApp:** '+safe(r.whatsapp)+'\n**Discord:** <@'+r.userId+'>\n**Status:** '+r.status.toUpperCase())
 .setImage(r.evidenceUrl).setFooter({text:guild.name+' • NERO Registro'}).setTimestamp(new Date(r.submittedAt));
}
function canReview(member,s){return member.permissions.has(P.ManageGuild)||s.reviewerRoleIds.some(id=>member.roles.cache.has(id));}
function registrationModal(){
 const m=new D.ModalBuilder().setCustomId('nero-reg:submit').setTitle('Registro oficial');
 const name=new D.TextInputBuilder().setCustomId('city').setLabel('Nome na cidade').setStyle(D.TextInputStyle.Short).setMaxLength(90).setRequired(true);
 const id=new D.TextInputBuilder().setCustomId('playerId').setLabel('ID do jogador').setStyle(D.TextInputStyle.Short).setMaxLength(32).setRequired(true);
 const whatsapp=new D.TextInputBuilder().setCustomId('whatsapp').setLabel('Número do WhatsApp').setStyle(D.TextInputStyle.Short).setMaxLength(24).setRequired(true);
 m.addComponents(row(name),row(id),row(whatsapp));
 return m;
}
async function handle(i,client,siteSync){
 if(i.isChatInputCommand()&&i.commandName==='painelregistro'){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem publicar o painel.'});
  const s=state(i.guild),ch=i.options.getChannel('canal')||i.channel;
  if(!ch?.isTextBased())return i.reply({...eph,content:'Escolha um canal de texto.'});
  await i.deferReply(eph);
  const payload=publicPanel(i.guild,s,client);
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
if(!i.guild)return false;
 const g=i.guild,s=state(g),root=store.get(g.id);
 if(!i.guild)return false;
 if(i.isButton()&&action==='apply'){
  if(s.settings.enabled===false)return i.reply({...eph,content:'As inscrições de registro estão temporariamente fechadas.'});
  if(Object.values(s.records).some(r=>r.userId===i.user.id&&r.status==='pending'))return i.reply({...eph,content:'Você já possui um registro aguardando análise.'});
  return i.showModal(registrationModal());
 }
 if(i.isModalSubmit()&&action==='submit'){
  await i.deferReply(eph);
  const cityName=i.fields.getTextInputValue('city').trim(),playerId=i.fields.getTextInputValue('playerId').trim(),whatsapp=i.fields.getTextInputValue('whatsapp').trim();
  if(!cityName||!playerId||whatsapp.replace(/\D/g,'').length<8)return i.editReply({content:'Confira o nome, ID e número do WhatsApp.'});
  const dmChannel=await i.user.createDM();await dmChannel.send('📸 Envie aqui a foto do seu registro. Esta conversa é privada e a imagem será encaminhada somente à equipe responsável. Você tem 2 minutos.');
  const collected=await dmChannel.awaitMessages({filter:m=>m.author.id===i.user.id&&m.attachments.some(a=>a.contentType?.startsWith('image/')),max:1,time:120000,errors:['time']}).catch(()=>null);
  if(!collected?.size)return i.editReply({content:'⏱️ Tempo para enviar a foto expirou. Inicie novamente.'});
  const photo=collected.first().attachments.find(a=>a.contentType?.startsWith('image/'));
  const record={id:require('node:crypto').randomUUID(),code:'REG-'+String(s.nextId++).padStart(6,'0'),guildId:g.id,userId:i.user.id,cityName,playerId,whatsapp,evidenceUrl:photo.url,status:'pending',submittedAt:Date.now(),reviewedBy:null,reviewedAt:null};
  const logId=s.settings.logChannelId;if(!logId)return i.editReply({content:'⚠️ O canal de LOG ainda não foi configurado. Avise a administração.'});
  const log=await g.channels.fetch(logId).catch(()=>null);if(!log?.isTextBased())return i.editReply({content:'⚠️ O canal de LOG configurado está indisponível.'});
  const msg=await log.send({embeds:[reviewEmbed(g,record)],components:[row(btn('nero-reg:approve:'+record.id,'Aprovar',B.Success,'✅'),btn('nero-reg:reject:'+record.id,'Reprovar',B.Danger,'❌'))],allowedMentions:{parse:[]}});
  record.messageId=msg.id;record.logChannelId=log.id;s.records[record.id]=record;s.history.unshift({...record});s.history=s.history.slice(0,500);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  return i.editReply({content:'✅ Registro enviado para análise. Você receberá o resultado no privado.'});
 }
 if(i.isButton()&&(action==='approve'||action==='reject')){
  const record=s.records[arg];if(!record)return i.reply({...eph,content:'Registro não encontrado.'});
  const reviewer=await g.members.fetch(i.user.id);if(!canReview(reviewer,s.settings))return i.reply({...eph,content:'Você não tem permissão para analisar registros.'});
  if(record.status!=='pending')return i.reply({...eph,content:'Este registro já foi analisado.'});
  if(action==='reject')return i.showModal(new D.ModalBuilder().setCustomId('nero-reg:reject:'+arg).setTitle('Reprovar registro').addComponents(row(new D.TextInputBuilder().setCustomId('reason').setLabel('Motivo da reprovação').setStyle(D.TextInputStyle.Paragraph).setMaxLength(500).setRequired(true))));
  await i.deferReply(eph);
  const target=await g.members.fetch(record.userId).catch(()=>null);if(!target)throw Error('O membro não está mais no servidor.');
  const roleId=s.settings.approvedRoleId;if(!roleId)throw Error('Configure o cargo de aprovado no site antes de aprovar.');
  const role=await g.roles.fetch(roleId);if(!role||!role.editable)throw Error('O cargo de aprovado não está acessível ou está acima do cargo do NERO.');
  const previousNickname=target.nickname;for(const removeId of (s.settings.removeRoleIds||[])){if(removeId!==roleId&&target.roles.cache.has(removeId)){const oldRole=await g.roles.fetch(removeId).catch(()=>null);if(oldRole?.editable)await target.roles.remove(oldRole,'Atualização de cargos após registro aprovado pelo NERO');}}await target.roles.add(role,'Registro aprovado pelo NERO');
  const template=s.settings.nicknameTemplate||'[{tag}] {name} | {id}';
  const nick=template.replaceAll('{tag}',s.settings.nicknameTag||'').replaceAll('{name}',record.cityName).replaceAll('{id}',record.playerId).replace(/\s+/g,' ').trim().slice(0,32);
  if(target.manageable&&nick)await target.setNickname(nick,'Registro aprovado pelo NERO');
  record.status='approved';record.reviewedBy=i.user.id;record.reviewedAt=Date.now();record.nicknameBefore=previousNickname;record.nicknameAfter=nick;record.appliedTag=s.settings.nicknameTag||'';
  s.history.unshift({...record});s.history=s.history.slice(0,500);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  await i.message.edit({embeds:[reviewEmbed(g,record)],components:[]});
  const dm= new D.EmbedBuilder().setColor(0x16a34a).setTitle('🎉 REGISTRO APROVADO').setDescription('Seu registro foi aprovado com sucesso!\n\n**Nome:** '+safe(record.cityName)+'\n**ID:** '+safe(record.playerId)+'\n**TAG:** '+safe(record.appliedTag||'Não definida')+'\n\nSua identificação e seu cargo foram atualizados automaticamente. Seja bem-vindo(a)!');
  const dmSent=await target.send({embeds:[dm]}).then(()=>true).catch(()=>false);
  return i.editReply({content:'✅ Registro aprovado. Cargo e apelido atualizados.'+(dmSent?' PV enviado.':' Não foi possível enviar PV.')});
 }
 if(i.isModalSubmit()&&action==='reject'){
  const record=s.records[arg];if(!record||record.status!=='pending')return i.reply({...eph,content:'Registro não encontrado ou já analisado.'});
  const reviewer=await g.members.fetch(i.user.id);if(!canReview(reviewer,s.settings))return i.reply({...eph,content:'Você não tem permissão para analisar registros.'});
  const reason=i.fields.getTextInputValue('reason').trim();await i.deferReply(eph);
  record.status='rejected';record.reviewedBy=i.user.id;record.reviewedAt=Date.now();record.rejectionReason=reason;record.appliedTag='';s.history.unshift({...record});s.history=s.history.slice(0,500);store.save();try{await siteSync?.pushRegistrationRecord(g.id,record)}catch(e){console.warn('[Registro] Sincronização do histórico pendente:',e.message)}
  await i.message.edit({embeds:[reviewEmbed(g,record)],components:[]});
  const target=await g.members.fetch(record.userId).catch(()=>null);
  const dm=target?await target.send({embeds:[new D.EmbedBuilder().setColor(0xdc2626).setTitle('❌ REGISTRO REPROVADO').setDescription('Seu registro não foi aprovado.\n\n**Motivo:** '+safe(reason)+'\n\nCorrija as informações e procure a administração para realizar um novo registro.')]}).then(()=>true).catch(()=>false):false;
  return i.editReply({content:'Registro reprovado.'+(dm?' PV enviado.':' Não foi possível enviar PV.')});
 }
 if(i.isButton()&&action==='settings'){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem abrir as configurações.'});
  return i.reply({...settingsPanel(s.settings),...eph,flags:F.Ephemeral|F.IsComponentsV2});
 }
 if(i.isButton()&&action==='tag'){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem editar a TAG.'});
  return i.showModal(tagModal(s.settings));
 }
 if(i.isModalSubmit()&&action==='tagmodal'){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem editar a TAG.'});
  const tag=i.fields.getTextInputValue('tag').trim(),template=i.fields.getTextInputValue('template').trim();
  if(!tag||!template.includes('{name}')||!template.includes('{id}'))return i.reply({...eph,content:'Informe a TAG e um modelo que contenha {name} e {id}.'});
  s.settings.nicknameTag=tag;s.settings.nicknameTemplate=template;store.save();
  return i.reply({...eph,content:'✅ TAG e modelo salvos. A próxima aprovação aplicará a identificação.'});
 }
 if(i.isChannelSelectMenu()&&action==='config-log'){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem configurar o registro.'});
  s.settings.logChannelId=i.values[0];store.save();
  return i.reply({...eph,content:'✅ Canal de LOG atualizado.'});
 }
 if(i.isRoleSelectMenu()&&['config-role','config-remove','config-reviewers'].includes(action)){
  if(!i.memberPermissions?.has(P.ManageGuild))return i.reply({...eph,content:'Somente administradores podem configurar o registro.'});
  if(action==='config-role')s.settings.approvedRoleId=i.values[0]||null;
  if(action==='config-remove')s.settings.removeRoleIds=i.values;
  if(action==='config-reviewers')s.settings.reviewerRoleIds=i.values;
  store.save();return i.reply({...eph,content:'✅ Configuração de cargos atualizada.'});
 }
 return false;
}
module.exports={handle,publicPanel};
