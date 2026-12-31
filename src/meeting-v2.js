'use strict';
const guard=require('./resource-guard');
const panelGif=require('./panel-gif');
const {sendDM}=require('./private-message');
const dmCards=require('./panel-cards');
const D=require('discord.js'),store=require('./store'),{randomUUID}=require('node:crypto'),path=require('node:path');
const {meetingModal,meetingDate,meetingRoles,roleMatches,roleLabel}=require('./meeting-form');
const {justificationCard}=require('./ui');
const P=D.PermissionFlagsBits,B=D.ButtonStyle,E=D.MessageFlags.Ephemeral;
const command=new D.SlashCommandBuilder().setName('painelreuniao').setDescription('Publicar a Central de Reuniões V2').setDefaultMemberPermissions(P.Administrator).addChannelOption(o=>o.setName('canal').setDescription('Canal do painel').addChannelTypes(D.ChannelType.GuildText));
const presenceCommand=new D.SlashCommandBuilder().setName('presenca').setDescription('Publicar painel de presença da reunião em andamento').setDefaultMemberPermissions(P.Administrator);
const locks=new Set(),logNames={report:'logs-reunioes'};
const safe=v=>String(v??'').replaceAll('@','@\u200b').slice(0,500);
const id=()=>randomUUID().replaceAll('-','').slice(0,16);
const admin=i=>Boolean(i.memberPermissions?.has(P.Administrator));
const requireAdmin=i=>{if(!admin(i))throw Error('Apenas administradores do servidor.');};
const b=(k,label,style=B.Secondary)=>new D.ButtonBuilder().setCustomId('m42:'+k).setLabel(label).setStyle(style).setEmoji(({new:'📅',logs:'⚙️',start:'▶️',finish:'⏹️',self:'✅',shift:'⏰',chooseMeeting:'📅',approve:'✅',reject:'❌'})[k.split(':')[0]]||'📋');
const row=(...x)=>new D.ActionRowBuilder().addComponents(...x);
const text=(s)=>new D.TextDisplayBuilder().setContent(s);
const reply=(i,content)=>i.deferred?i.editReply({content,allowedMentions:{parse:[]}}):i.reply({content,flags:E,allowedMentions:{parse:[]}});
const defer=i=>i.deferReply({flags:E});
function state(guild){const g=store.get(guild.id);g.meetingsV2??={items:{},logs:{},panel:null};const s=g.meetingsV2;let changed=false;for(const old of Object.values(g.neroModules?.meetings||{})){if(old.closed||s.items[old.id])continue;s.items[old.id]={id:old.id,title:old.title,description:old.description,when:old.when,roleId:null,status:'scheduled',rsvp:{...old.responses},present:{},justifications:{},roster:null,audit:[{action:'migrated_v1',at:Date.now()}],createdBy:old.createdBy,channelId:old.channelId,messageId:old.messageId};changed=true;}if(changed)store.save();return s;}
function card(title,body,rows=[],banner=false,bannerUrl=null){
 const c=new D.ContainerBuilder().setAccentColor(0xdc2626),files=[];
 if(banner&&bannerUrl)c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(bannerUrl).setDescription('Nero Bot • Central de Reuniões')));else if(banner){const name='nero-meeting.gif';c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+name)));files.push(panelGif('reunioes',name));}
 c.addTextDisplayComponents(text('## NERO | '+title)).addTextDisplayComponents(text(body));for(const r of rows)c.addActionRowComponents(r);
 return {components:[c],files,flags:D.MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}};
}
function main(s){const xs=Object.values(s.items);return card('CENTRAL DE REUNIÕES','**Agendadas:** '+xs.filter(x=>x.status==='scheduled').length+' • **Em andamento:** '+xs.filter(x=>x.status==='started').length+' • **Encerradas:** '+xs.filter(x=>x.status==='closed').length+'\nCanal de avisos: '+(s.panel?.channelId?'<#'+s.panel.channelId+'>':'Não configurado')+'\nUse /presenca para publicar a presença.',[row(b('new','Criar reunião',B.Primary),b('manage','Gerenciar reuniões')),row(b('history','Histórico e relatórios'),b('config','Configurações'))],true,s.bannerUrl||null);}
function notice(x){
 const t=Math.floor(x.when/1000),label={scheduled:'Agendada',started:'Em andamento',closed:'Encerrada'}[x.status]||'Agendada';
 const body='**📢 Comunicado oficial**\n'+safe(x.description)+'\n\n📅 **Data:** <t:'+t+':D>\n🕒 **Horário:** <t:'+t+':t>\n🔊 **Local:** '+(x.voiceId?'<#'+x.voiceId+'>':'A definir')+'\n👥 **Convocados:** '+roleLabel(x)+'\n📌 **Situação:** '+label+(x.eventId&&x.guildId?'\n[Ver evento no Discord](https://discord.com/events/'+x.guildId+'/'+x.eventId+')':'')+'\n\n-# Nero Bot • Central de Reuniões';
 return card('AVISO • '+safe(x.title),body,[],true);
}
function record(x){
 const label={scheduled:'Agendada',started:'Em andamento',closed:'Encerrada'}[x.status];
 const c=classify(x),body='**Situação:** '+label+'\n📅 <t:'+Math.floor(x.when/1000)+':F>\n**Convocados:** '+roleLabel(x)+'\n**Presentes:** '+c.present.length+'/'+(x.roster?.length??'—')+'\n**Justificadas:** '+c.justified.length+' • **Em análise:** '+c.pending.length;
 const rows=x.status==='scheduled'?[row(b('start:'+x.id,'Iniciar reunião',B.Primary))]:x.status==='started'?[row(b('mark:'+x.id,'Registrar presença',B.Success),b('unmark:'+x.id,'Corrigir presença')),row(b('report:'+x.id,'Consultar relatório'),b('finish:'+x.id,'Encerrar reunião',B.Danger))]:[row(b('report:'+x.id,'Relatório atualizado'))];
 return card('GESTÃO • '+safe(x.title),body,rows);
}
function config(s){return card('CONFIGURAÇÕES DE REUNIÕES','**Canal de avisos:** '+(s.panel?.channelId?'<#'+s.panel.channelId+'>':'Não definido'),[row(new D.ChannelSelectMenuBuilder().setCustomId('m42:noticeChannel').setPlaceholder('Selecionar canal de avisos').addChannelTypes(D.ChannelType.GuildText)),row(b('logs','Criar logs'),b('refreshNotices','Atualizar avisos antigos'))]);}
async function publishPanel(guild){
 const s=state(guild),ref=s.panel??(s.panel={});
 if(!ref.channelId)throw Error('Configure o canal de avisos antes de publicar a Central de Reuniões.');
 const channel=await guild.channels.fetch(ref.channelId);
 if(!channel||channel.guildId!==guild.id||channel.type!==D.ChannelType.GuildText||!channel.send)throw Error('O canal de publicação das reuniões é inválido ou não aceita mensagens.');
 let previous=null;
 if(ref.messageId)previous=await channel.messages.fetch(ref.messageId).catch(err=>{if(guard.missing('message',err))return null;throw err;});
 const payload=main(s);
 let published;
 if(previous&&previous.author?.id===guild.client.user.id){const {files,...body}=payload;published=await previous.edit({...body,files,attachments:[]});}
 else published=await channel.send(payload);
 ref.messageId=published.id;store.save();
 return {channelId:channel.id,messageId:published.id,updated:published.id===previous?.id};
}
function modal(key,title,fields){const m=new D.ModalBuilder().setCustomId('m42:'+key).setTitle(title);for(const [n,l,max] of fields)m.addComponents(row(new D.TextInputBuilder().setCustomId(n).setLabel(l).setRequired(true).setMaxLength(max).setStyle(max>100?D.TextInputStyle.Paragraph:D.TextInputStyle.Short)));return m;}
const field=(i,k)=>i.fields.getTextInputValue(k).trim();

function audit(x,action,actor,extra={}){x.audit.push({action,actor,at:Date.now(),...extra});store.save();}
function classify(x){const result={present:[],absent:[],justified:[],pending:[]};for(const u of x.roster||[]){if(Object.hasOwn(x.present,u))result.present.push(u);else if(x.justifications[u]?.status==='approved')result.justified.push(u);else if(x.justifications[u]?.status==='pending')result.pending.push(u);else result.absent.push(u);}return result;}
async function eligible(guild,x,user){if(x.roster)return x.roster.includes(user);const m=await guild.members.fetch(user).catch(()=>null);return !!m&&!m.user.bot&&roleMatches(x,m.roles.cache);}
async function refresh(guild,x){try{const c=await guild.channels.fetch(x.channelId),m=await c.messages.fetch(x.messageId);if(m.author.id!==guild.client.user.id)throw Error('Aviso não pertence ao Nero.');await m.edit({...notice(x),attachments:[]});return true;}catch(e){console.warn('[Reuniões] atualizar aviso:',e.message);return false;}}
async function getLog(guild,s,k){const settings=store.get(guild.id).settings||{};const candidates=[s.logs.report,settings.justifications?.reviewChannelId].filter((v,i,a)=>v&&a.indexOf(v)===i);for(const channelId of candidates){const c=await guild.channels.fetch(channelId).catch(()=>null);if(c&&c.guildId===guild.id&&c.type===D.ChannelType.GuildText&&c.send)return c;}throw Error('Configure o canal de análise em Justificativas ou o canal de logs de reuniões.');}
async function writeLog(guild,s,k,content){try{await (await getLog(guild,s,k)).send({content,allowedMentions:{parse:[]}});return true;}catch(e){console.warn('[Reuniões]',e.message);return false;}}
async function setupLogs(i,s){
 requireAdmin(i);await defer(i);const key=i.guildId+':setup';if(locks.has(key))throw Error('Configuração em andamento.');locks.add(key);
 try{let cat=s.categoryId?await i.guild.channels.fetch(s.categoryId).catch(()=>null):null;
 if(!cat||cat.type!==D.ChannelType.GuildCategory){cat=await i.guild.channels.create({name:'📁 LOGS — REUNIÕES',type:D.ChannelType.GuildCategory,permissionOverwrites:[{id:i.guild.id,deny:[P.ViewChannel]},{id:i.client.user.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.ManageChannels]}]});s.categoryId=cat.id;store.save();}
 for(const [k,name] of Object.entries(logNames)){let c=s.logs[k]?await i.guild.channels.fetch(s.logs[k]).catch(()=>null):null;if(!c||c.type!==D.ChannelType.GuildText){c=await i.guild.channels.create({name,type:D.ChannelType.GuildText,parent:cat.id,permissionOverwrites:[{id:i.guild.id,deny:[P.ViewChannel]},{id:i.client.user.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]}]});s.logs[k]=c.id;store.save();}}
 return reply(i,'Logs configurados:\n'+Object.values(s.logs).map(v=>'<#'+v+'>').join('\n'));
 }finally{locks.delete(key);}
}
async function report(guild,s,x){
 const c=classify(x),header='**RELATÓRIO DE REUNIÃO • '+safe(x.title)+'**\nID: '+x.id+'\nConvocados: '+x.roster.length+' | Presentes: '+c.present.length+' | Faltas: '+c.absent.length+' | Justificadas: '+c.justified.length+' | Em análise: '+c.pending.length;
 const groups=[['🟢 PRESENTES',c.present],['🔴 FALTARAM (inclui pedidos pendentes)',[...c.absent,...c.pending]],['🟡 JUSTIFICARAM (APROVADAS)',c.justified]];
 let body=header;
 for(const [label,ids] of groups)body+='\n\n**'+label+' ('+ids.length+')**\n'+(ids.map(u=>'<@'+u+'>').join('\n')||'Nenhum');
 try{const ch=await getLog(guild,s,'report');const payload=body.length<=2000?{content:body,files:[],attachments:[],allowedMentions:{parse:[]}}:{content:header+'\nLista completa no arquivo anexo.',attachments:[],files:[new D.AttachmentBuilder(Buffer.from(body),{name:'relatorio-'+x.id+'.txt'})],allowedMentions:{parse:[]}};let msg=x.reportMessageId?await ch.messages.fetch(x.reportMessageId).catch(()=>null):null;if(msg?.author.id===guild.client.user.id)await msg.edit(payload);else{const {attachments,...send}=payload;msg=await ch.send(send);x.reportMessageId=msg.id;store.save();}return {c,ok:true};}catch(e){console.warn('[Reuniões] relatório:',e.message);return {c,ok:false};}
}
async function showJustify(i,s,x){
 if(await guard.warn(i,'Justificativa de reunião',[guard.channel(s.logs.report||store.get(i.guildId).settings.justifications?.reviewChannelId,'Canal de análise')]))return;
 if(!x||!await eligible(i.guild,x,i.user.id))throw Error('Reunião indisponível para você.');
 if(!['scheduled','started'].includes(x.status))throw Error('Prazo de justificativa encerrado.');
 if(Object.hasOwn(x.present,i.user.id))throw Error('Sua presença já está registrada.');
 if(['pending','approved'].includes(x.justifications[i.user.id]?.status))throw Error('Já existe uma justificativa para esta reunião.');
 return i.showModal(modal('reason:'+x.id,'Justificar falta à reunião',[['reason','Motivo (não inclua dados sensíveis)',500]]));
}
async function handle(i){
 const custom=i.customId||'',slash=i.isChatInputCommand()&&i.commandName==='painelreuniao',presence=i.isChatInputCommand()&&i.commandName==='presenca';
 const old=custom==='n41:new:meeting'||custom==='n41:list:meeting';const legacy=custom.startsWith('n41:rsvp:')||custom.startsWith('n41:finish:meeting:');
 const shiftJustify=custom==='just:submit'&&i.isModalSubmit();
 if(!slash&&!presence&&!old&&!legacy&&!shiftJustify&&custom!=='just:open'&&!custom.startsWith('m42:'))return false;
 try{const s=state(i.guild);
 if(legacy){const pieces=custom.split(':');const x=s.items[pieces[2]==='meeting'?pieces[3]:pieces[2]];if(!x)throw Error('Reunião antiga encerrada; histórico preservado.');await defer(i);await refresh(i.guild,x);await reply(i,'Painel atualizado para V2. Use os novos botões de presença ou confirmação.');return true;}
 if(presence){requireAdmin(i);const running=Object.values(s.items).filter(y=>y.status==='started');if(running.length!==1)throw Error('É necessário ter exatamente uma reunião em andamento.');await defer(i);const y=running[0];const p=await i.channel.send(card('PRESENÇA • '+safe(y.title),'Clique abaixo para confirmar sua presença.',[row(b('self:'+y.id,'Confirmar minha presença',B.Success))],true));(y.presencePanels??=[]).push({channelId:i.channelId,messageId:p.id});store.save();if(y.status!=='started')await p.edit({...card('PRESENÇA ENCERRADA',safe(y.title)),attachments:[]});await reply(i,'Painel de presença publicado.');return true;}
 if(slash){requireAdmin(i);const explicit=i.options.getChannel('canal');const ch=explicit||(s.panel?.channelId?await i.guild.channels.fetch(s.panel.channelId).catch(()=>null):null)||i.channel;if(!ch?.send||ch.guildId!==i.guildId)throw Error('Canal inválido.');s.panel={...s.panel,channelId:ch.id};store.save();const p=main(s);await i.reply({...p,flags:p.flags|E});return true;}
   if(shiftJustify){
   const selected=i.fields.getStringSelectValues('type')[0];
   if(selected!=='meeting')return false;
   const candidates=Object.values(s.items).filter(y=>['scheduled','started'].includes(y.status)).sort((a,b)=>b.when-a.when);
   const available=[],member=await i.guild.members.fetch(i.user.id);
   for(const y of candidates){if(!member.user.bot&&(y.roster?y.roster.includes(i.user.id):roleMatches(y,member.roles.cache)))available.push(y);if(available.length>=25)break;}
   if(!available.length)throw Error('Não há reuniões disponíveis para justificar.');
   const menu=new D.StringSelectMenuBuilder().setCustomId('m42:selectMeeting').setPlaceholder('Selecione a reunião')
    .addOptions(available.map(y=>({label:safe(y.title).slice(0,90),value:y.id,description:new Date(y.when).toISOString().slice(0,10)})));
   await i.reply({content:'Escolha a reunião que deseja justificar.',components:[row(menu)],flags:E});
   return true;
  }
const [action,k,a]=old?[custom.includes(':new:')?'new':'mine']:custom==='just:open'?['chooseType']:custom.slice(4).split(':');const x=s.items[k];
 if(['start','finish','report','mark','unmark','yes','no'].includes(action)&&i.message&&!i.message.flags?.has(E)){if(x)await refresh(i.guild,x);await reply(i,'Este canal contém apenas avisos. Use /painelreuniao para gerenciar.');return true;}
 if(action==='config'){requireAdmin(i);const p=config(s);await i.reply({...p,flags:p.flags|E});}
 else if(action==='noticeChannel'&&i.isChannelSelectMenu()){requireAdmin(i);const ch=await i.guild.channels.fetch(i.values[0]);if(!ch?.send||ch.guildId!==i.guildId||ch.type!==D.ChannelType.GuildText)throw Error('Canal inválido.');s.panel={...s.panel,channelId:ch.id};store.save();await i.update(config(s));}
 else if(action==='refreshNotices'){requireAdmin(i);await defer(i);let ok=0;const items=Object.values(s.items).filter(x=>x.messageId&&x.channelId).slice(-50);for(const y of items)if(await refresh(i.guild,y))ok++;await reply(i,'Avisos atualizados: '+ok+'/'+items.length+'.');}
 else if(action==='chooseType'){
  const shiftReview=store.get(i.guildId).settings.justifications?.reviewChannelId,meetingReview=s.logs.report||shiftReview;
  const shiftReq=guard.channel(shiftReview,'Análise de ausência no turno'),meetingReq=guard.channel(meetingReview,'Análise de ausência em reunião');
  const shiftIssues=await guard.issues(i.guild,[shiftReq]),meetingIssues=await guard.issues(i.guild,[meetingReq]);
  if(shiftIssues.length&&meetingIssues.length){await guard.warn(i,'Justificativas',[shiftReq,meetingReq],[...shiftIssues,...meetingIssues]);return true;}
  const typeMenu=new D.StringSelectMenuBuilder().setCustomId('type').setPlaceholder('Selecione o tipo de ausência').setMinValues(1).setMaxValues(1).addOptions(
   {label:'Falta no turno',value:'shift',description:'Justificar ausência em um turno de serviço'},
   {label:'Falta em reunião',value:'meeting',description:'Justificar ausência em uma reunião convocada'}
  );
  const input=(key,label,max,style=D.TextInputStyle.Short)=>new D.LabelBuilder().setLabel(label).setTextInputComponent(
   new D.TextInputBuilder().setCustomId(key).setMaxLength(max).setRequired(false).setStyle(style)
  );
  const form=new D.ModalBuilder().setCustomId('just:submit').setTitle('Justificar ausência')
   .addLabelComponents(
    new D.LabelBuilder().setLabel('Tipo de ausência').setStringSelectMenuComponent(typeMenu),
    input('day','Início (DD/MM/AAAA)',10),
    input('days','Dias de serviço (1 a 60)',2),
    input('reason','Motivo (não inclua dados sensíveis)',500,D.TextInputStyle.Paragraph)
   );
  await i.showModal(form);
 }
 else if(action==='shift'){
  if(await guard.warn(i,'Justificativas',[guard.channel(store.get(i.guildId).settings.justifications.reviewChannelId,'Canal de análise')]))return true;
  const m=new D.ModalBuilder().setCustomId('just:submit').setTitle('Justificar ausência no turno');
  for(const [key,label,max,para] of [['day','Início (DD/MM/AAAA)',10,false],['days','Dias de serviço (1 a 60)',2,false],['reason','Motivo (não inclua dados sensíveis)',500,true]])
   m.addComponents(row(new D.TextInputBuilder().setCustomId(key).setLabel(label).setMaxLength(max).setRequired(true).setStyle(para?D.TextInputStyle.Paragraph:D.TextInputStyle.Short)));
  await i.showModal(m);
 }
 else if(action==='self'){if(!x||x.status!=='started'||!x.roster?.includes(i.user.id))throw Error('Reunião encerrada ou você não foi convocado.');if(Object.hasOwn(x.present,i.user.id))throw Error('Sua presença já foi registrada.');x.present[i.user.id]={at:Date.now(),actor:i.user.id};audit(x,'self_presence',i.user.id);await reply(i,'✅ Presença confirmada.');}
 else if(action==='logs')await setupLogs(i,s);
 else if(action==='new'){requireAdmin(i);if(await guard.warn(i,'Reuniões',[guard.channel(s.panel?.channelId,'Canal de avisos',{permissions:['ViewChannel','SendMessages','AttachFiles']}),guard.guildPerms('CreateEvents')]))return true;await i.showModal(meetingModal(D.ComponentType,D.TextInputStyle,D.ChannelType));}
 else if(action==='create'&&i.isModalSubmit()){requireAdmin(i);await defer(i);if(await guard.warn(i,'Reuniões',[guard.channel(s.panel?.channelId,'Canal de avisos',{permissions:['ViewChannel','SendMessages','AttachFiles']}),guard.guildPerms('CreateEvents')]))return true;if(!s.panel)throw Error('Publique a central V2 primeiro.');const ch=await i.guild.channels.fetch(s.panel.channelId);if(!ch?.send||ch.guildId!==i.guildId)throw Error('Canal de publicação indisponível.');const selected=i.fields.getSelectedRoles('roles',false);const roleIds=meetingRoles(selected?[...selected.keys()]:[],i.guildId);for(const roleId of roleIds){if(!await i.guild.roles.fetch(roleId).catch(()=>null))throw Error('Um dos cargos selecionados não existe mais.');}
 const y={id:id(),title:field(i,'title'),description:field(i,'description'),when:meetingDate(field(i,'date')),roleId:roleIds[0]||null,roleIds,status:'scheduled',rsvp:{},present:{},justifications:{},roster:null,audit:[],createdBy:i.user.id,channelId:ch.id};if(!y.title||!y.description)throw Error('Preencha os campos.');const selectedVoice=i.fields.getSelectedChannels('voice',true);if(selectedVoice.size!==1)throw Error('Selecione um canal de voz.');const voice=await i.guild.channels.fetch(selectedVoice.firstKey()).catch(()=>null);if(!voice||voice.guildId!==i.guildId||voice.type!==D.ChannelType.GuildVoice)throw Error('Selecione um canal de voz válido.');const event=await i.guild.scheduledEvents.create({name:y.title,description:y.description,scheduledStartTime:new Date(y.when),privacyLevel:D.GuildScheduledEventPrivacyLevel.GuildOnly,entityType:D.GuildScheduledEventEntityType.Voice,channel:voice.id,reason:'Nero: reunião'});y.eventId=event.id;y.guildId=i.guildId;y.voiceId=voice.id;let msg;try{msg=await ch.send(notice(y));}catch(e){await event.delete().catch(()=>{});throw e;}y.messageId=msg.id;s.items[y.id]=y;audit(y,'created',i.user.id);const logged=await writeLog(i.guild,s,'created','Reunião criada: '+safe(y.title)+' • '+y.id+' • <t:'+Math.floor(y.when/1000)+':F>');await reply(i,'Reunião criada.'+(logged?'':' Configure os logs no painel.'));
 }
 else if(action==='manage'||action==='history'){requireAdmin(i);const list=Object.values(s.items).filter(y=>action==='history'?y.status==='closed':['scheduled','started'].includes(y.status)).slice(-25);if(!list.length)await reply(i,'Nenhuma reunião.');else{const menu=new D.StringSelectMenuBuilder().setCustomId('m42:manageSelect').setPlaceholder('Selecionar reunião').addOptions(list.map(y=>({label:safe(y.title).slice(0,90),value:y.id,description:({started:'Em andamento',scheduled:'Agendada',closed:'Encerrada'})[y.status]})));await i.reply({content:'Selecione uma reunião.',components:[row(menu)],flags:E});}}
 else if(action==='manageSelect'&&i.isStringSelectMenu()){requireAdmin(i);const y=s.items[i.values[0]];if(!y)throw Error('Reunião inexistente.');const p=record(y);await i.reply({...p,flags:p.flags|E});}
 else if(action==='mine'||action==='chooseMeeting'){const candidates=Object.values(s.items).filter(y=>action==='mine'||['scheduled','started'].includes(y.status)).sort((a,b)=>b.when-a.when);const available=[];const member=await i.guild.members.fetch(i.user.id);for(const y of candidates){if(!member.user.bot&&(y.roster?y.roster.includes(i.user.id):roleMatches(y,member.roles.cache)))available.push(y);if(available.length>=25)break;}
 if(!available.length)await reply(i,'Nenhuma reunião disponível.');else if(action==='mine')await reply(i,available.map(y=>safe(y.title)+' • '+(Object.hasOwn(y.present,i.user.id)?'presente':y.justifications[i.user.id]?.status||y.status)).join('\n').slice(0,1900));else{const menu=new D.StringSelectMenuBuilder().setCustomId('m42:selectMeeting').setPlaceholder('Selecione a reunião').addOptions(available.map(y=>({label:safe(y.title).slice(0,90),value:y.id,description:new Date(y.when).toISOString().slice(0,10)})));await i.reply({content:'Escolha a reunião que deseja justificar.',components:[row(menu)],flags:E});}}
 else if(action==='selectMeeting'&&i.isStringSelectMenu())await showJustify(i,s,s.items[i.values[0]]);
 else if(action==='justify')await showJustify(i,s,x);
 else if(action==='reason'&&i.isModalSubmit()){await defer(i);if(await guard.warn(i,'Justificativa de reunião',[guard.channel(s.logs.report||store.get(i.guildId).settings.justifications?.reviewChannelId,'Canal de análise')]))return true;if(!x||!await eligible(i.guild,x,i.user.id)||!['scheduled','started'].includes(x.status)||Object.hasOwn(x.present,i.user.id))throw Error('Reunião indisponível.');const reason=field(i,'reason');if(reason.length<10)throw Error('Informe ao menos 10 caracteres.');const key=i.guildId+':'+k+':'+i.user.id;if(locks.has(key))throw Error('Solicitação em andamento.');locks.add(key);try{if(!['scheduled','started'].includes(x.status))throw Error('Prazo encerrado.');if(['pending','approved'].includes(x.justifications[i.user.id]?.status))throw Error('Já existe justificativa.');const ch=await getLog(i.guild,s,'review');if(!['scheduled','started'].includes(x.status))throw Error('Prazo encerrado.');const j={id:id(),status:'pending',reason,at:Date.now(),userId:i.user.id};const msg=await ch.send(justificationCard(j,{meeting:x,showReason:true,rows:[row(b('approve:'+k+':'+i.user.id+':'+j.id,'Aprovar',B.Success),b('reject:'+k+':'+i.user.id+':'+j.id,'Recusar',B.Danger))]}));if(!['scheduled','started'].includes(x.status)){await msg.delete().catch(()=>{});throw Error('Prazo encerrado.');}j.messageId=msg.id;x.justifications[i.user.id]=j;audit(x,'justification_submitted',i.user.id);const dmSent=await sendDM(i.user,i.guild,justificationCard(j,{meeting:x,guildName:i.guild.name,showReason:true}),dmCards.meeting(x,j)).then(()=>true).catch(()=>false);await reply(i,'Justificativa de reunião enviada para análise. '+(dmSent?'Comprovante enviado no PV.':'Não foi possível enviar o PV.')+' Nenhuma falta do turno foi alterada.');}finally{locks.delete(key);}}
 else if(action==='approve'||action==='reject'){requireAdmin(i);if(!x)throw Error('Reunião inexistente.');await defer(i);const j=x.justifications[a];if(!j||j.id!==custom.split(':')[4]||j.status!=='pending'||j.messageId!==i.message?.id)throw Error('Solicitação já analisada ou inválida.');j.status=action==='approve'?'approved':'rejected';j.reviewer=i.user.id;j.decidedAt=Date.now();audit(x,'justification_'+j.status,i.user.id,{user:a});const decision=justificationCard(j,{meeting:x});let logged=await i.message.edit({...decision,content:null,embeds:[]}).then(()=>true).catch(()=>false);if(!logged)try{await (await getLog(i.guild,s,'report')).send(decision);logged=true;}catch(e){console.warn('[Reuniões] justificativa:',e.message);}const user=await i.client.users.fetch(a).catch(()=>null);const dmSent=user?await sendDM(user,i.guild,justificationCard(j,{meeting:x,guildName:i.guild.name,showReason:true}),dmCards.meeting(x,j)).then(()=>true).catch(()=>false):false;if(x.status==='closed')await report(i.guild,s,x);await reply(i,'Decisão registrada.'+(logged?'':' Falha ao atualizar o log.')+(dmSent?' Membro notificado no PV.':' Não foi possível enviar o PV.'));}
 else if(action==='yes'||action==='no'){if(!x||x.status!=='scheduled'||!await eligible(i.guild,x,i.user.id)||x.status!=='scheduled')throw Error('Convocação indisponível.');x.rsvp[i.user.id]=action;audit(x,'rsvp_'+action,i.user.id);await reply(i,'Resposta registrada. Isso não registra presença.');await refresh(i.guild,x);}
 else if(action==='start'){requireAdmin(i);await defer(i);if(!x||x.status!=='scheduled')throw Error('Reunião indisponível.');const key=i.guildId+':start:'+k;if(locks.has(key))throw Error('Início em andamento.');locks.add(key);try{const members=await i.guild.members.fetch();if(x.status!=='scheduled'||Object.values(s.items).some(y=>y.id!==x.id&&y.status==='started'))throw Error('Já existe uma reunião em andamento.');x.roster=[...members.values()].filter(m=>!m.user.bot&&roleMatches(x,m.roles.cache)).map(m=>m.id);if(!x.roster.length){x.roster=null;throw Error('Nenhum convocado encontrado.');}x.status='started';x.startedAt=Date.now();audit(x,'started',i.user.id);if(x.eventId)try{const ev=await i.guild.scheduledEvents.fetch(x.eventId);await ev.setStatus(D.GuildScheduledEventStatus.Active);}catch(e){console.warn('[Evento reunião]',e.message);}await writeLog(i.guild,s,'report','Reunião iniciada: '+safe(x.title)+' • <@'+i.user.id+'>');await refresh(i.guild,x);await reply(i,'Reunião iniciada. '+x.roster.length+' convocados. Use Registrar presença durante a reunião.');}finally{locks.delete(key);}}
 else if(action==='mark'||action==='unmark'){requireAdmin(i);if(!x||x.status!=='started')throw Error('Reunião não está em andamento.');const menu=new D.UserSelectMenuBuilder().setCustomId('m42:apply:'+k+':'+action).setPlaceholder('Selecione membros convocados').setMinValues(1).setMaxValues(25);await i.reply({content:'Selecione apenas membros que você conferiu.',components:[row(menu)],flags:E});}
 else if(action==='apply'&&i.isUserSelectMenu()){requireAdmin(i);if(!x||x.status!=='started'||!['mark','unmark'].includes(a)||i.values.some(u=>!x.roster.includes(u)))throw Error('Seleção inválida: todos devem estar convocados.');for(const u of i.values){if(a==='mark')x.present[u]={at:Date.now(),actor:i.user.id};else delete x.present[u];}audit(x,a,i.user.id,{users:i.values});await reply(i,'Presenças atualizadas: '+i.values.length);await refresh(i.guild,x);}
 else if(action==='finish'||action==='report'){requireAdmin(i);await defer(i);if(!x||action==='finish'&&x.status!=='started'||action==='report'&&!['started','closed'].includes(x.status))throw Error('Reunião indisponível.');if(action==='finish'){x.status='closed';x.closedAt=Date.now();audit(x,'closed',i.user.id);if(x.eventId)try{const ev=await i.guild.scheduledEvents.fetch(x.eventId);await ev.setStatus(D.GuildScheduledEventStatus.Completed);}catch(e){console.warn('[Evento reunião]',e.message);}await writeLog(i.guild,s,'report','Reunião encerrada: '+safe(x.title)+' • <@'+i.user.id+'>');for(const p of x.presencePanels||[]){try{const c=await i.guild.channels.fetch(p.channelId);const m=await c.messages.fetch(p.messageId);await m.edit({...card('PRESENÇA ENCERRADA',safe(x.title)),attachments:[]});}catch(e){console.warn('[Presença]',e.message);}}await refresh(i.guild,x);}const {c,ok}=x.status==='closed'?await report(i.guild,s,x):{c:classify(x),ok:true};await reply(i,'Presentes: '+c.present.length+' • Faltas: '+c.absent.length+' • Justificadas: '+c.justified.length+' • Em análise: '+c.pending.length+(x.status==='started'?'\nRelatório parcial; os logs finais serão gerados ao encerrar.':ok?'\nLogs enviados.':'\nAlguns logs falharam. Configure os canais e use Relatório atualizado.'));}
 else throw Error('Ação desconhecida.');
 }catch(e){console.warn('[Reuniões V2]',e.message);try{await reply(i,'⚠️ '+e.message);}catch{}}return true;
}
module.exports={main,command,presenceCommand,handle,classify,notice,record,publishPanel};
