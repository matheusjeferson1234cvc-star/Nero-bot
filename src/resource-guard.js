'use strict';

// Only operational configuration paths may be changed. Never walk records, tickets,
// application answers, audit history, active cards or arbitrary snowflakes.
const store=require('./store');
const {PermissionFlagsBits:P,ChannelType:T,MessageFlags:F,ContainerBuilder,TextDisplayBuilder}=require('discord.js');
const code=e=>Number(e?.code??e?.rawError?.code);
const missing=(kind,e)=>code(e)===({channel:10003,role:10011,message:10008})[kind];
const permissionError=e=>[50001,50013].includes(code(e));
const sid=v=>typeof v==='string'&&/^\d{15,25}$/.test(v);
function references(g){
 const out=[];
 const one=(o,k,kind,after,channelId=null)=>{
  if(o&&sid(o[k]))out.push({kind,id:o[k],channelId,clear(){o[k]=null;after?.();}});
 };
 const ch=(o,k,after)=>one(o,k,'channel',after);
 const role=(o,k)=>one(o,k,'role');
 const roles=(o,k,fixed=false)=>{
  if(Array.isArray(o?.[k]))for(const id of new Set(o[k].filter(sid)))out.push({kind:'role',id,clear(){o[k]=fixed?o[k].map(x=>x===id?null:x):o[k].filter(x=>x!==id);}});
 };
 const fields=(o,cs=[],rs=[],lists=[])=>{for(const k of cs)ch(o,k);for(const k of rs)role(o,k);for(const k of lists)roles(o,k);};
 const panel=(o,k)=>{const r=o?.[k];if(!r)return;
  ch(r,'channelId',()=>{r.messageId=null;delete r.sitePublishPending;});
  one(r,'messageId','message',null,r.channelId);
 };
 const panelSelf=o=>{ch(o,'channelId',()=>{o.messageId=null;delete o.siteRefreshPending;});one(o,'messageId','message',null,o?.channelId);};
 const s=g.settings||{};
 fields(s,['auditChannelId','presenceLogChannelId','logCategoryId','pointEventsChannelId','cancelLogChannelId'],['serviceRoleId']);
 ch(s.guildAudit,'channelId');
 for(const shift of Object.values(s.shifts||{}))fields(shift,['logChannelId'],['roleId'],['roleIds','supervisorRoles']);
 fields(s.justifications,['reviewChannelId','logChannelId','warningChannelId']);roles(s.justifications,'warningRoles',true);
 panel(s.justifications,'panel');panel(s.panel,'published');
 for(const [kind,w] of Object.entries(s.welcome||{})){
  ch(w,'channelId',()=>{if(kind!=='invites')w.enabled=false;});
  ch(w,'logChannelId',()=>{if(kind==='invites')w.enabled=false;});
  role(w,'roleId');
 }
 const reg=g.registration;
 fields(reg?.settings,['logChannelId'],['approvedRoleId'],['approvedRoleIds','removeRoleIds','reviewerRoleIds']);panel(reg,'panel');
 const rec=g.recruitmentV2;
 fields(rec,['categoryId','reportChannelId','logChannelId','announcementChannelId'],['recruiterRoleId'],['approvedRoleIds','removeRoleIds','reviewRoles']);panel(rec,'panel');
 const sup=g.neroModules?.panels?.support;
 fields(sup,['categoryId','logChannelId'],['roleId'],['roleIds','responsibleRoleIds']);panelSelf(sup);
 for(const o of sup?.options||[]){fields(o,['categoryId'],['roleId']);for(const id of (o.roleIds||[]).filter(sid))out.push({kind:'role',id,clear(){o.roleIds=o.roleIds.filter(x=>x!==id);if(!o.roleIds.length)o.roleIdsDeleted=true;}});}
 const mt=g.meetingsV2;
 fields(mt,['categoryId']);for(const k of Object.keys(mt?.logs||{}))ch(mt.logs,k);panel(mt,'panel');
 const h=g.hierarchy;
 fields(h,['siteChannelId','promoteChannel','demoteChannel'],[],['roles','managerRoles']);
 if(h?.publication){
  const pub=h.publication;
  ch(pub,'channelId',()=>{h.publication=null;});
  for(const id of (pub.ids||[]).filter(sid))out.push({kind:'message',channelId:pub.channelId,id,clear(){pub.ids=pub.ids.map(x=>x===id?null:x);pub.hash=null;}});
 }
 for(const [channelId,messageId] of Object.entries(h?.adminPanels||{})){
  out.push({kind:'channel',id:channelId,clear(){delete h.adminPanels[channelId];}});
  if(sid(messageId))out.push({kind:'message',channelId,id:messageId,clear(){delete h.adminPanels[channelId];}});
 }
 const w=h?.discipline;
 ch(w,'publicationChannelId',()=>{w.enabled=false;});roles(w,'managerRoles');
 if(w&&Array.isArray(w.roleIds))for(const id of w.roleIds.filter(sid))out.push({kind:'role',id,clear(){w.roleIds=w.roleIds.map(x=>x===id?null:x);w.enabled=false;}});
 fields(g.competitions?.settings,['announce','logs','winners'],[],['roleIds']);
 fields(g.examsV1?.settings,['category','logs','approved','rejected'],[],['reviewRoles']);
 // Exam participant roles are access rules: do not remove an empty last role
 // and unintentionally make a restricted exam available to everyone.
 const b=g.boletins;
 ch(b,'prisonChannelId',()=>{b.outputChannelId=null;});fields(b,['vehicleChannelId','outputChannelId']);
 for(const k of ['prisonRoleId','vehicleRoleId'])one(b,k,'role',()=>{b[k+'Deleted']=true;});panel(b,'panel');
 panelSelf(g.officialStatus);fields(g.errorMonitor,['channelId']);fields(g.usageMonitor,['channelId']);
 ch(g,'supportEntryChannel',()=>{delete g.supportEntryLink;});
 return out;
}
function prune(g,kind,id,channelId){
 const matches=references(g).filter(r=>r.kind===kind&&r.id===id&&(kind!=='message'||r.channelId===channelId));
 // Recruitment has its own timestamp-based sync, separate from the bot config.
 const before=JSON.stringify(g.recruitmentV2);
 for(const ref of matches)ref.clear();
 const recruitmentChanged=before!==JSON.stringify(g.recruitmentV2);
 if(recruitmentChanged&&g.recruitmentV2)g.recruitmentV2.updatedAt=new Date(Math.max(Date.now(),(Date.parse(g.recruitmentV2.updatedAt)||0)+1)).toISOString();
 return {count:matches.length,recruitmentChanged};
}
function clear(guild,kind,id,channelId){
 if(!guild?.id||!sid(id))return 0;
 const g=store.peek(guild.id);if(!g)return 0;
 const {count,recruitmentChanged}=prune(g,kind,id,channelId);
 if(!count)return 0;
 store.save();
 console.log('[NERO configuração] Referência excluída desconfigurada:',guild.name||guild.id,guild.id,kind,id,'campos:',count);
 const sync=require('./site-sync');
 if(recruitmentChanged)sync.requestRecruitmentUpdate(guild.client,guild.id);
 sync.requestUpdate(guild.client);
 return count;
}
// Called only with an explicit matching Discord error — a 403/500/timeout, a
// cache miss or a generic 404 must never delete a configuration.
function clearOnError(guild,kind,id,error,channelId){return missing(kind,error)?clear(guild,kind,id,channelId):0;}
function observeError(guild,error){
 const url=typeof error?.url==='string'?error.url:'';
 const channelMatch=url.match(/\/channels\/(\d{15,25})(?:\/messages\/(\d{15,25}))?/);
 const roleMatch=url.match(/\/guilds\/(\d{15,25})\/roles\/(\d{15,25})/);
 if(channelMatch){
  if(missing('channel',error))return clear(guild,'channel',channelMatch[1]);
  if(channelMatch[2]&&missing('message',error))return clear(guild,'message',channelMatch[2],channelMatch[1]);
 }
 if(roleMatch&&roleMatch[1]===guild?.id&&missing('role',error))return clear(guild,'role',roleMatch[2]);
 return 0;
}
function explain(error){return permissionError(error)?'O NERO está sem acesso ou permissão para executar esta ação. Confira as permissões do bot no canal e a hierarquia de cargos.':error?.message||'Erro inesperado.';}
async function checkDeleted(guild,refs,onDelete){
 const resources=new Map(refs.filter(r=>r.kind!=='message').map(r=>[r.kind+':'+r.id,r]));
 for(const {kind,id} of resources.values()){
  const manager=kind==='channel'?guild.channels:guild.roles;
  if(manager?.cache?.has(id))continue;
  try{
   const resource=await manager?.fetch(id,{force:true});
   // discord.js 14 translates the exact Unknown Role response to null.
   if(kind==='role'&&resource===null)onDelete(kind,id);
  }catch(e){if(missing(kind,e))onDelete(kind,id);}
 }
}
const checking=new Map(),lastScan=new Map();
async function scan(guild){
 if(checking.has(guild.id))return checking.get(guild.id);
 if(Date.now()-(lastScan.get(guild.id)||0)<240000)return;
 lastScan.set(guild.id,Date.now());
 const task=(async()=>{
  const state=store.peek(guild.id);if(!state||guild.available===false)return;
  await checkDeleted(guild,references(state),(kind,id)=>clear(guild,kind,id));
 })();
 checking.set(guild.id,task);
 try{await task;}finally{checking.delete(guild.id);}
}
// The site can have a newer, not-yet-applied revision containing deleted IDs.
// Scrub only confirmed deletions before applying it, then acknowledge and push
// the cleaned snapshot rather than blocking the entire revision forever.
async function cleanIncoming(guild,raw,recruitment=false){
 const copy=structuredClone(raw),m=copy.modules||{};
 const synthetic=recruitment?{recruitmentV2:copy}:{settings:copy,
  registration:{settings:m.registration},neroModules:{panels:{support:m.support}},
  competitions:{settings:m.competitions},examsV1:{settings:m.exams},boletins:m.boletins};
 const refs=references(synthetic);
 const add=(o,k,kind,after)=>{
  if(o&&sid(o[k]))refs.push({kind,id:o[k],clear(){o[k]=null;after?.();}});
 };
 const list=(o,k,fixed=false,after)=>{
  for(const id of (o?.[k]||[]).filter(sid))refs.push({kind:'role',id,clear(){o[k]=fixed?o[k].map(x=>x===id?null:x):o[k].filter(x=>x!==id);after?.();}});
 };
 const h=m.hierarchy,w=h?.warnings,mt=m.meetings;
 add(h,'channelId','channel');list(h,'managerRoles');list(h,'rankRoles');
 add(w,'publicationChannelId','channel',()=>{w.enabled=false;});list(w,'managerRoles');list(w,'roleIds',true,()=>{w.enabled=false;});
 for(const k of ['noticeChannelId','categoryId','reportChannelId'])add(mt,k,'channel');
 let changed=false;
 await checkDeleted(guild,refs,(kind,id)=>{for(const r of refs.filter(r=>r.kind===kind&&r.id===id)){r.clear();changed=true;}});
 return {config:copy,changed};
}
function install(client){
 client.on('guildDelete',g=>{lastScan.delete(g.id);});
 client.on('channelDelete',c=>{if(c.guild)clear(c.guild,'channel',c.id);});
 client.on('roleDelete',r=>{if(r.guild)clear(r.guild,'role',r.id);});
 client.on('messageDelete',m=>{if(m.guild)clear(m.guild,'message',m.id,m.channelId);});
 client.on('messageDeleteBulk',ms=>{for(const m of ms.values())if(m.guild)clear(m.guild,'message',m.id,m.channelId);});
}
// Permission checks before opening a modal or executing the corresponding
// operation. Optional destinations are deliberately not included.
const permissions=[
 ['ViewChannel','Ver canal'],['SendMessages','Enviar mensagens'],['ReadMessageHistory','Ler histórico de mensagens'],
 ['EmbedLinks','Inserir links'],['AttachFiles','Anexar arquivos'],['ManageChannels','Gerenciar canais'],
 ['ManageRoles','Gerenciar cargos'],['ManageNicknames','Gerenciar apelidos'],['CreateEvents','Criar eventos'],
 ['ManageEvents','Gerenciar eventos'],['MentionEveryone','Mencionar @everyone']
];
const name=key=>permissions.find(([k])=>k===key)?.[1]||key;
const textPermissions=['ViewChannel','SendMessages'];
const categoryPermissions=['ViewChannel','ManageChannels','ManageRoles'];
const channel=(id,label,opts={})=>({kind:'channel',id,label,...opts});
const category=(id,label,opts={})=>channel(id,label,{type:T.GuildCategory,permissions:categoryPermissions,...opts});
const role=(id,label,opts={})=>({kind:'role',id,label,...opts});
const guildPerms=(...keys)=>({kind:'guild',permissions:keys,label:'No servidor'});
async function issues(guild,requirements){
 const out=[],me=guild.members?.me;
 for(const r of requirements.filter(Boolean)){
  if(r.kind==='guild'){
   const absent=r.permissions.filter(k=>!me?.permissions?.has(P[k]));
   if(absent.length)out.push(r.label+': '+absent.map(name).join(', ')+'.');
   continue;
  }
  if(!r.id){if(!r.optional)out.push(r.label+': não configurado.');continue;}
  const manager=r.kind==='channel'?guild.channels:guild.roles;
  let resource=manager?.cache?.get(r.id);
  if(!resource)try{resource=await manager?.fetch(r.id);}
  catch(e){
   if(missing(r.kind,e)){const removed=clearOnError(guild,r.kind,r.id,e);out.push(r.label+': excluído'+(removed?'; configuração removida.':'.'));}
   else if(permissionError(e))out.push(r.label+': falta acesso/permissão do NERO.');
   else out.push(r.label+': não foi possível verificar agora. Tente novamente.');
   continue;
  }
  if(!resource){if(r.kind==='role'&&resource===null)clear(guild,'role',r.id);out.push(r.label+': indisponível; peça à administração para verificar.');continue;}
  if(r.kind==='channel'){
   if(resource.guildId!==guild.id||(r.type!==undefined?resource.type!==r.type:!resource.isTextBased?.()||!resource.send)){out.push(r.label+': canal/categoria incompatível.');continue;}
   const perms=resource.permissionsFor?.(me);
   const absent=(r.permissions||textPermissions).filter(k=>!perms?.has(P[k]));
   if(absent.length)out.push(r.label+': '+absent.map(name).join(', ')+'.');
   if(r.private&&resource.permissionsFor?.(guild.roles.everyone)?.has(P.ViewChannel)!==false)out.push(r.label+': deve ser privado para @everyone.');
  }else if(resource.id===guild.id||resource.managed||r.editable&&(!resource.editable||r.safe&&['Administrator','ManageGuild','ManageRoles'].some(k=>resource.permissions?.has(P[k])))){
   out.push(r.label+': cargo incompatível ou acima do NERO na hierarquia.');
  }
 }
 return [...new Set(out)];
}
async function warn(i,system,requirements,precomputed){
 const errors=precomputed||await issues(i.guild,requirements);
 if(!errors.length)return false;
 const c=new ContainerBuilder().setAccentColor(0xf59e0b)
  .addTextDisplayComponents(new TextDisplayBuilder().setContent('## ⚠️ '+system+' indisponível\n'+errors.slice(0,18).map(x=>'• '+x).join('\n').slice(0,3500)+'\n\n-# Solicite à administração que confira as configurações e permissões do NERO.'));
 const payload={components:[c],flags:F.IsComponentsV2|F.Ephemeral,allowedMentions:{parse:[]}};
 if(i.deferred&&i.ephemeral===true)await i.editReply({...payload,flags:F.IsComponentsV2});
 else if(i.deferred||i.replied)await i.followUp(payload);else await i.reply(payload);
 return true;
}
module.exports={references,prune,clear,clearOnError,observeError,explain,missing,permissionError,scan,cleanIncoming,install,issues,warn,channel,category,role,guildPerms,textPermissions,categoryPermissions};
