'use strict';
const D = require('discord.js');
const {AuditLogEvent:A, PermissionFlagsBits:P, MessageFlags:F, Events:E}=D;
const store=require('./store');
const labels={cargos:'Atribuição de cargos',apelidos:'Apelidos',funcoes:'Gestão de cargos',canais:'Canais e categorias',permissoes:'Permissões',moderacao:'Moderação',voz:'Movimentação de voz',mensagens:'Mensagens',servidor:'Servidor'};
const keys=Object.keys(labels);
const color={add:0x22c55e,remove:0xef4444,edit:0xf59e0b,voice:0x3b82f6,admin:0x9b65ed};
const command=new D.SlashCommandBuilder().setName('logs-gerais').setDescription('Configurar a auditoria privada do servidor')
 .setDefaultMemberPermissions(P.Administrator);
const safe=v=>D.escapeMarkdown(String(v??'Sem valor').replace(/[\r\n<>@]/g,' ').slice(0,140));
const user=id=>id?'<@'+id+'>':'Não informado';
const channel=id=>id?'<#'+id+'>':'Sem canal';
const policy=(g,c)=>c?.guildId===g.id && c.type===D.ChannelType.GuildText &&
 c.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)===false &&
 c.permissionsFor(g.members.me)?.has([P.ViewChannel,P.SendMessages])===true;
const panelGif=require('./panel-gif');
const read=g=>store.guildAudit(g.id)||{channelId:null,events:keys};
const groups=[
 ['Membros',['cargos','apelidos','moderacao']],
 ['Estrutura',['funcoes','canais','permissoes']],
 ['Atividade',['mensagens','voz','servidor']]
];
const hints={
 cargos:'Quem recebeu ou perdeu um cargo',apelidos:'Apelido anterior e novo',moderacao:'Banimentos, expulsões e castigos',
 funcoes:'Criação, edição e exclusão de cargos',canais:'Mudanças em canais e categorias',permissoes:'Acesso de membros e cargos',
 mensagens:'Edições e exclusões, sem copiar o conteúdo',voz:'Conexões, saídas e trocas de canal de voz',servidor:'Mudanças nas configurações do servidor'
};
function panel(g,cfg=read(g),note=''){
 const target=g.channels.cache.get(cfg.channelId);
 const ready=policy(g,target);
 const active=cfg.events;
 const audit=g.members.me?.permissions.has(P.ViewAuditLog);
 const needsAudit=active.some(k=>!['voz','mensagens'].includes(k));
 const warn=needsAudit&&!audit;
 const state=!cfg.channelId?'⚪ Desativado':!ready?'🔴 Verifique o canal':warn?'🟠 Verifique as permissões':'🟢 Ativo';
 const box=new D.ContainerBuilder().setAccentColor(!cfg.channelId?color.admin:!ready?color.remove:warn?color.edit:color.add);
 box.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-logs-gerais.gif')));
 const text=s=>box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent(s));
 const row=(...items)=>box.addActionRowComponents(new D.ActionRowBuilder().addComponents(...items));
 const button=(key,title,style,disabled=false)=>new D.ButtonBuilder().setCustomId(key).setLabel(title).setStyle(style).setDisabled(disabled);
 const split=()=>box.addSeparatorComponents(new D.SeparatorBuilder().setSpacing(D.SeparatorSpacingSize.Small));
 text('-# NERO  •  BOAS-VINDAS\n## 🛡️ Log Geral\n'+state+'  ·  **'+active.length+' de '+keys.length+'** categorias selecionadas');
 split();
 const alerts=[];
 if(cfg.channelId&&!ready)alerts.push('Escolha um canal privado onde o bot possa ver e enviar mensagens.');
 if(warn)alerts.push('Conceda **Ver registro de auditoria** para registrar ações administrativas.');
 if(ready&&!target.permissionsFor(g.members.me).has(P.AttachFiles))alerts.push('Sem **Anexar arquivos**, os cartões usam emojis.');
 text('**Canal privado**  '+(ready?channel(cfg.channelId):cfg.channelId?'Indisponível':'Não selecionado')+
  alerts.map(a=>'\n⚠️ '+a).join(''));
 const select=new D.ChannelSelectMenuBuilder().setCustomId('ga:canal').setPlaceholder('Escolher canal da equipe').setChannelTypes(D.ChannelType.GuildText);
 if(ready)select.setDefaultChannels(cfg.channelId);
 row(select);
 split();
 text('### Eventos monitorados\n'+groups.map(([title,members])=>{
  const enabled=members.filter(k=>active.includes(k));
  return '**'+title+'**  ·  '+(enabled.map(k=>labels[k]).join(', ')||'Nenhum');
 }).join('\n'));
 row(new D.StringSelectMenuBuilder().setCustomId('ga:eventos').setPlaceholder('Selecionar categorias').setMinValues(1).setMaxValues(keys.length)
  .addOptions(groups.flatMap(([,members])=>members.map(k=>({label:labels[k],value:k,description:hints[k],emoji:{name:visuals[k][1]},default:active.includes(k)})))));
 text((note?note+'\n':'')+'-# Ajustes salvos ao selecionar. A prévia aparece só para você.');
 row(button('wel:back','Voltar',D.ButtonStyle.Secondary).setEmoji('↩️'),
  button('ga:preview','Prévia',D.ButtonStyle.Primary),
  button('ga:off','Desativar',D.ButtonStyle.Danger,!cfg.channelId));
 return {files:[panelGif('logs-gerais')],attachments:[],flags:F.IsComponentsV2,components:[box],allowedMentions:{parse:[]}};
}
async function handle(i){
 const slash=i.commandName==='logs-gerais';
 if(!slash&&!['ga:canal','ga:eventos','ga:off','ga:preview'].includes(i.customId))return false;
 if(!i.memberPermissions?.has(P.Administrator)){
  await i.reply({content:'Apenas administradores podem configurar a auditoria.',flags:F.Ephemeral});return true;
 }
 const g=i.guild,cfg={...read(g)};
 if(slash){await i.deferReply({flags:F.Ephemeral});await i.editReply(panel(g,cfg));return true;}
 if(i.customId==='ga:preview'){
  const sample={kind:'apelidos',tone:'edit',title:'Prévia • Apelido alterado',lines:['**Membro**  Alex','**Antes**  Alex','**Depois**  Alex Silva'],actor:i.user.id};
  const attachments=i.appPermissions?.has(P.AttachFiles)??false;
  const preview=card(sample,attachments);
  await i.reply({...preview,flags:F.IsComponentsV2|F.Ephemeral});
  return true;
 }
 await i.deferUpdate();
 if(i.customId==='ga:canal'){
  const dest=g.channels.cache.get(i.values[0]);
  if(!policy(g,dest)){
   await i.editReply(panel(g,cfg,'⚠️ Use um canal de texto privado em que o NERO possa ler e enviar mensagens.'));return true;
  }
  cfg.channelId=dest.id;
 }else if(i.customId==='ga:off')cfg.channelId=null;
 else {
  cfg.events=keys.filter(k=>i.values.includes(k));
  if(!cfg.events.length){await i.editReply(panel(g,read(g),'Escolha pelo menos uma categoria.'));return true;}
 }
 const settings=store.get(g.id).settings, before=settings.guildAudit;
 settings.guildAudit=cfg;
 try{store.save();}catch(err){settings.guildAudit=before;throw err;}
 require('./site-sync').requestUpdate(i.client,1200);
 await i.editReply(panel(g,cfg,'✅ Configuração salva neste servidor.'));
 return true;
}
const types=new Map([
 [A.RoleCreate,['funcoes','add','Cargo criado']],[A.RoleDelete,['funcoes','remove','Cargo excluído']],[A.RoleUpdate,['funcoes','edit','Cargo alterado']],
 [A.ChannelCreate,['canais','add','Canal criado']],[A.ChannelDelete,['canais','remove','Canal excluído']],[A.ChannelUpdate,['canais','edit','Canal alterado']],
 [A.ChannelOverwriteCreate,['permissoes','add','Permissão definida']],[A.ChannelOverwriteDelete,['permissoes','remove','Permissão removida']],[A.ChannelOverwriteUpdate,['permissoes','edit','Permissões alteradas']],
 [A.MemberBanAdd,['moderacao','admin','Banimento']],[A.MemberBanRemove,['moderacao','add','Banimento removido']],[A.MemberKick,['moderacao','admin','Expulsão']],
 [A.GuildUpdate,['servidor','edit','Servidor alterado']]
]);
const fields={afk_channel_id:'Canal de inatividade',system_channel_id:'Canal do sistema',rules_channel_id:'Canal de regras',preferred_locale:'Idioma',default_message_notifications:'Notificações',explicit_content_filter:'Filtro de conteúdo',premium_progress_bar_enabled:'Barra de impulsos',name:'Nome',color:'Cor',colors:'Cores',position:'Posição',parent_id:'Categoria',nsfw:'Restrição de idade',bitrate:'Taxa de bits',user_limit:'Limite de usuários',rate_limit_per_user:'Modo lento',hoist:'Exibição separada',mentionable:'Menções',verification_level:'Verificação',permissions:'Permissões',allow:'Permitidas',deny:'Negadas',afk_timeout:'Tempo de inatividade',mute:'Silenciado',deaf:'Ensurdecido'};
function value(key,v){
 if(v==null)return 'Sem valor';
 if(['permissions','allow','deny'].includes(key)){
  try{return new D.PermissionsBitField(BigInt(v)).toArray(false).join(', ').slice(0,320)||'Nenhuma';}catch{return 'Indisponível';}
 }
 if(typeof v==='boolean')return v?'Sim':'Não';
 return typeof v==='object'?'Alterado':safe(v);
}
const permissionNames={Administrator:'Administrador',ViewChannel:'Ver canal',SendMessages:'Enviar mensagens',ManageChannels:'Gerenciar canais',ManageGuild:'Gerenciar servidor',ManageRoles:'Gerenciar cargos',ManageMessages:'Gerenciar mensagens',ViewAuditLog:'Ver registro de auditoria',KickMembers:'Expulsar membros',BanMembers:'Banir membros',ModerateMembers:'Aplicar castigo',ManageNicknames:'Gerenciar apelidos',ChangeNickname:'Alterar apelido',ReadMessageHistory:'Ler histórico',MentionEveryone:'Mencionar todos',Connect:'Conectar',Speak:'Falar',MoveMembers:'Mover membros',MuteMembers:'Silenciar membros',AttachFiles:'Anexar arquivos',EmbedLinks:'Inserir links'};
function diff(c){
 if(['permissions','allow','deny'].includes(c.key)){
  try{
   const a=BigInt(c.old??0),b=BigInt(c.new??0);
   const list=bits=>new D.PermissionsBitField(bits).toArray(false).map(k=>permissionNames[k]||k).join(', ').slice(0,480);
   const parts=[];
   if(b&~a)parts.push('**'+fields[c.key]+' (+)**  '+list(b&~a));
   if(a&~b)parts.push('**'+fields[c.key]+' (−)**  '+list(a&~b));
   if(parts.length)return parts.join('\n');
  }catch{}
 }
 const label=fields[c.key];
 return label?'**'+label+'**  '+value(c.key,c.old)+' → '+value(c.key,c.new):null;
}
function audit(e){
 const rows=[],changes=e.changes||[],action=e.action;
 const push=(kind,tone,title,lines)=>rows.push({kind,tone,title,lines,actor:e.executorId,at:e.createdTimestamp});
 const member='**Membro**  '+user(e.targetId);
 for(const c of changes){
  if(action===A.MemberRoleUpdate&&['$add','$remove'].includes(c.key)){
   const add=c.key==='$add';
   const roles=(c.new||c.old||[]).map(r=>r.id?'<@&'+r.id+'>':safe(r.name));
   push('cargos',add?'add':'remove',add?'Cargo adicionado':'Cargo removido',[member,'**Cargo(s)**  '+roles.join(', ').slice(0,1200)]);
  }
  if(action===A.MemberUpdate&&c.key==='nick')push('apelidos','edit','Apelido alterado',[member,'**Antes**  '+safe(c.old??'Sem apelido'),'**Depois**  '+safe(c.new??'Sem apelido')]);
  if(action===A.MemberUpdate&&c.key==='communication_disabled_until'){
   const until=Date.parse(c.new),active=until>e.createdTimestamp;
   push('moderacao',active?'admin':'add',active?'Castigo aplicado ou alterado':'Castigo removido',[member,...(active?['**Até**  <t:'+Math.floor(until/1000)+':f>']:[])]);
  }
  if(action===A.MemberUpdate&&['mute','deaf'].includes(c.key))push('moderacao','admin','Moderação de voz',[member,diff(c)]);
 }
 if(!types.has(action))return rows;
 let [kind,tone,title]=types.get(action);
 const isRole=kind==='funcoes', isChannel=kind==='canais';
 const name=e.target?.name??changes.find(c=>c.key==='name')?.new??changes.find(c=>c.key==='name')?.old;
 const category=isChannel&&Number(e.target?.type??changes.find(c=>c.key==='type')?.new??changes.find(c=>c.key==='type')?.old)===4;
 if(category)title=title.replace('Canal','Categoria').replace(/o$/,'a');
 const target=kind==='moderacao'?member:'**'+(isRole?'Cargo':kind==='servidor'?'Servidor':category?'Categoria':'Canal')+'**  '+(name?safe(name):e.targetId||'Não informado');
 const lines=[target];
 if(name&&e.targetId&&kind!=='moderacao')lines.push('-# ID `'+e.targetId+'`');
 if(kind==='permissoes'&&e.extra?.id)lines.push('**Cargo ou membro**  '+e.extra.id);
 const rest=changes.filter(c=>!(isRole&&action===A.RoleUpdate&&c.key==='permissions'));
 const perms=changes.find(c=>c.key==='permissions');
 if(isRole&&action===A.RoleUpdate&&perms)push('permissoes','edit','Permissões do cargo alteradas',[...lines,diff(perms)]);
 if(rest.length||!perms){
  lines.push(...rest.map(diff).filter(Boolean));
  if(rest.some(c=>!fields[c.key]))lines.push('Outras propriedades alteradas. Consulte a auditoria do Discord para detalhes.');
  push(kind,tone,title,lines);
 }
 return rows;
}
const visuals={
 cargos:['Cargos','🎭'],apelidos:['Perfil','👤'],funcoes:['Gestão de cargos','🛡️'],
 canais:['Canais','📁'],permissoes:['Permissões','🔐'],moderacao:['Moderação','⚖️'],
 voz:['Voz','🔊'],mensagens:['Mensagens','💬'],servidor:['Servidor','⚙️']
};
const icons=new Map();
function getIcon(kind){
 if(!icons.has(kind)){
  const file=require('node:path').join(__dirname,'../assets/log-geral',kind+'.png');
  try{icons.set(kind,require('node:fs').readFileSync(file));}catch{icons.set(kind,null);}
 }
 return icons.get(kind);
}
function card(row,images=true){
 const box=new D.ContainerBuilder().setAccentColor(color[row.tone]);
 const [label,emoji]=visuals[row.kind];
 // O símbolo de exclusão não representa edições ou remoções de banimento.
 const neutral=(row.kind==='mensagens'&&row.tone==='edit')||(row.kind==='moderacao'&&row.tone==='add');
 const icon=images&&getIcon(neutral?'servidor':row.kind);
 const text=s=>new D.TextDisplayBuilder().setContent(s);
 const payload={flags:F.IsComponentsV2,components:[box],allowedMentions:{parse:[]}};
 const [subject,...fields]=row.lines;
 const title='-# NERO  •  '+label.toUpperCase()+'\n### '+(icon?'':emoji+' ')+row.title+'\n'+subject;
 if(icon){
  const name='nero-'+row.kind+'.png';
  payload.files=[new D.AttachmentBuilder(icon,{name})];
  box.addSectionComponents(new D.SectionBuilder().addTextDisplayComponents(text(title))
   .setThumbnailAccessory(new D.ThumbnailBuilder().setURL('attachment://'+name).setDescription(label)));
 }else box.addTextDisplayComponents(text(title));
 if(row.actor&&row.kind!=='mensagens')fields.push('**Responsável**  '+user(row.actor));
 if(!row.actor&&row.kind!=='voz'&&row.kind!=='mensagens')fields.push('-# Responsável não informado pelo Discord');
 const details=fields.join('\n');
 if(details)box.addTextDisplayComponents(text(details.length>2950?details.slice(0,2940)+'…':details));
 const time=Math.floor((row.at||Date.now())/1000);
 const ref=row.messageId?'  •  ID `'+row.messageId+'`':'';
 box.addSeparatorComponents(new D.SeparatorBuilder().setSpacing(D.SeparatorSpacingSize.Small))
  .addTextDisplayComponents(text('-# <t:'+time+':d>  •  <t:'+time+':t>'+ref));
 return payload;
}
function install(client,config=read){
 const seen=new Map(),queues=new Map();
 function send(g,row){
  const cfg=config(g);
  if(!cfg.channelId||!cfg.events.includes(row.kind)||row.source===cfg.channelId)return;
  const id=cfg.channelId;
  const queue=queues.get(g.id)||{tail:Promise.resolve(),size:0};
  if(queue.size>=150){if(!queue.full)console.warn('[Logs gerais] Limite da fila',g.id);queue.full=true;return;}
  queues.set(g.id,queue);queue.size++;
  row.at??=Date.now();
  queue.tail=queue.tail.then(async()=>{
   const now=config(g),dest=g.channels.cache.get(id);
   if(now.channelId!==id||!now.events.includes(row.kind)||!policy(g,dest))return;
   const payload=card(row,dest.permissionsFor(g.members.me).has(P.AttachFiles));
   try{await dest.send(payload);}
   catch(err){
    // Só repetir diante de rejeição explícita, nunca após timeout.
    if(!payload.files||![50013,40005,50035].includes(err.code)||!policy(g,dest)||
      config(g).channelId!==id||!config(g).events.includes(row.kind))throw err;
    await dest.send(card(row,false));
   }
  }).catch(err=>console.warn('[Logs gerais] Falha de envio',g.id,err.code||'indisponível'))
    .finally(()=>{if(!--queue.size)queues.delete(g.id)});
 }
 function on(event,fn){
  client.on(event,(...args)=>{try{fn(...args)}catch(err){console.warn('[Logs gerais]',event,err.code||'evento inválido')}});
 }
 on(E.GuildAuditLogEntryCreate,(e,g)=>{
  if(!config(g).channelId||seen.has(e.id))return;
  seen.set(e.id,true);
  if(seen.size>4000)seen.delete(seen.keys().next().value);
  for(const row of audit(e))send(g,row);
 });
 on(E.VoiceStateUpdate,(old,next)=>{
  if(old.channelId===next.channelId)return;
  send(next.guild,{kind:'voz',tone:'voice',title:!old.channelId?'Conectou à voz':!next.channelId?'Desconectou da voz':'Mudou de canal de voz',
   lines:['**Membro**  '+user(next.id),'**Antes**  '+channel(old.channelId),'**Depois**  '+channel(next.channelId)]});
 });
 // O pacote bruto permite registrar exclusões mesmo sem mensagem em cache.
 on(E.Raw,({t,d})=>{
  if(!['MESSAGE_UPDATE','MESSAGE_DELETE','MESSAGE_DELETE_BULK'].includes(t)||!d.guild_id)return;
  const g=client.guilds.cache.get(d.guild_id);
  if(!g||!config(g).channelId)return;
  const edit=t==='MESSAGE_UPDATE',bulk=t==='MESSAGE_DELETE_BULK';
  if(edit&&!d.edited_timestamp)return;
  const cached=g.channels.cache.get(d.channel_id)?.messages?.cache.get(d.id);
  if(edit&&cached?.editedTimestamp===Date.parse(d.edited_timestamp))return;
  const author=d.author||cached?.author;
  if(author?.id===client.user.id)return;
  const lines=['**Canal**  '+channel(d.channel_id)];
  if(bulk)lines.push('**Quantidade**  '+d.ids.length);
  else lines.push(author?.id?'**Autor**  '+user(author.id):'-# Autor não identificado');
  send(g,{kind:'mensagens',source:d.channel_id,messageId:bulk?null:d.id,tone:edit?'edit':'remove',
   title:edit?'Mensagem editada':bulk?'Mensagens excluídas':'Mensagem excluída',lines,actor:edit?author?.id:null});
 });
 return ()=>Promise.all([...queues.values()].map(q=>q.tail));
}
module.exports={command,handle,install,card,audit,panel,policy,keys};
