'use strict';
const ready=require('./ready');
const guard=require('./resource-guard');
// Sincronização de leitura para o painel, sem modificar a contagem do bot.
const store=require('./store');
const core=require('./core');
const attendance=require('./attendance');
const warningRuntime=require('./attendance-runtime');
const webConfig=require('./web-config');
const siteModuleConfig=require('./site-module-config');
const neroModules=require('./nero-modules');
const hierarchy=require('./hierarchy');
const boletinsModule=require('./boletins');
const meetingModule=require('./meeting-v2');
const registration=require('./registration');
const {PermissionFlagsBits}=require('discord.js');
const panelSync=require('./panel-sync');
const memberSnapshot=require('./member-snapshot');
const ui=require('./ui');
const keys={manha:'Manhã',tarde:'Tarde',noite:'Noite',madrugada:'Madrugada'};
const centralApiUrl=()=>String(process.env.NERO_BOT_API||process.env.CENTRAL_API_URL||'').trim();
const apiBase=value=>String(value||'').trim().replace(/\/+$/,'').replace(/\/api$/i,'');
let running=false;
let scheduled=null;
// O snapshot completo de membros é caro no Gateway. Atualizamos no máximo a cada 15 minutos;
// eventos individuais são enviados separadamente pela função syncMember.
const memberSnapshotAt=new Map();
const MEMBER_SNAPSHOT_TTL=15*60*1000;
const memberSyncTimers=new Map();
// Solicitar sincronização antecipada após alterações reais, sem enviar uma consulta por clique.
function requestUpdate(client,delayMs=7000){
 if(!centralApiUrl()||!process.env.BOT_SYNC_SECRET)return false;
 if(scheduled)return true;
 const delay=Number.isFinite(delayMs)?Math.min(60000,Math.max(1000,delayMs)):7000;
 scheduled=setTimeout(()=>{
  scheduled=null;
  if(running){requestUpdate(client,10000);return;}
  syncAll(client).catch(e=>console.warn('[Central de Horas] Falha na sincronização antecipada:',e.message));
 },delay);
 scheduled.unref?.();
 return true;
}

async function post(data){
 const url=centralApiUrl(),secret=String(process.env.BOT_SYNC_SECRET||'').trim();
 if(!url||!secret)throw Error('Sincronização indisponível: configure NERO_BOT_API (ou CENTRAL_API_URL) e BOT_SYNC_SECRET no Nero Bot.');
 const res=await fetch(apiBase(url)+'/api/bot-sync',{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
 const body=await res.text();
 if(!res.ok)throw Error('API bot-sync HTTP '+res.status+': '+body.slice(0,180));
 let result={};if(body){try{result=JSON.parse(body)}catch{throw Error('API bot-sync retornou uma resposta inválida.')}if(result?.ok===false)throw Error(result.error||'A API recusou a sincronização.');}
 return result;
}
async function pushGuildSettings(guild){
 const g=store.get(guild.id),shifts=g.settings.shifts;
 const verifyStore=!!g.neroInstallation?.syncPending;
 const result=await post({type:'bot-settings',...(verifyStore?{verifyStore:true}:{}),guildId:guild.id,configRevision:g.siteConfigRevision??0,
  shiftRoles:Object.fromEntries(Object.entries(shifts).map(([k,v])=>[keys[k],v.roleIds])),
  shiftHours:Object.fromEntries(Object.entries(shifts).map(([k,v])=>[keys[k],[v.start,v.end]])),
  pointMode:g.settings.pointMode,
  fullConfig:{...g.settings,modules:siteModuleConfig.snapshot(g)}
 });
 if(verifyStore&&result?.verified){g.neroInstallation.syncPending=false;store.save();}
 return result;
}

const recruitmentTimers=new Map();
function requestRecruitmentUpdate(client,guildId,delayMs=1800){
 if(!client||!guildId||!centralApiUrl()||!process.env.BOT_SYNC_SECRET)return false;
 const key=String(guildId),old=recruitmentTimers.get(key);if(old)clearTimeout(old);
 const timer=setTimeout(async()=>{
  recruitmentTimers.delete(key);
  try{
   const config=store.get(key).recruitmentV2;if(!config)return;
   const updatedAt=config.updatedAt||new Date().toISOString();config.updatedAt=updatedAt;store.save();
   await post({type:'recruitment-v2-settings',guildId:key,config:{open:config.open!==false,categoryId:config.categoryId||null,reportChannelId:config.reportChannelId||null,announcementChannelId:config.announcementChannelId||null,approvedRoleIds:Array.isArray(config.approvedRoleIds)?config.approvedRoleIds:[],removeRoleIds:Array.isArray(config.removeRoleIds)?config.removeRoleIds:[],recruiterRoleId:config.recruiterRoleId||null,requireImage:!!config.requireImage,bannerUrl:config.bannerUrl||null,questions:Array.isArray(config.questions)?config.questions.slice(0,30):[]},updatedAt});
  }catch(e){console.warn('[Recrutamento] Sincronização com o site pendente:',e.message);}
 },Math.max(500,Math.min(30000,Number(delayMs)||1800)));
 timer.unref?.();recruitmentTimers.set(key,timer);return true;
}
function cardsFor(g){
 const now=Date.now();const result=[];
 for(const card of Object.values(g.cards).filter(card=>card&&typeof card==='object')){
  if(['pending','expired','declined'].includes(card.status))continue;
  for(const m of (Array.isArray(card.members)?card.members:[]).filter(member=>member&&typeof member==='object')){
   if(!m.joinedAt)continue;
   const canceled=!!m.invalidation;
   result.push({cardId:card.id+':'+m.userId,userId:m.userId,shift:keys[card.shift],originShift:keys[card.shift],kind:'Normal',status:canceled?'Cancelado':card.status==='ended'?'Validado':'Ativo',startedAt:new Date(m.joinedAt).toISOString(),endedAt:card.endedAt?new Date(card.endedAt).toISOString():null,durationMinutes:canceled?0:Math.floor(core.durationFor(m,now)/60000),cancellationReason:m.invalidation?.reason||null});
  }
 }
 return result;
}
function validateModulePermissions(guild,modules){
 const textTargets=[
  ['logs de Atendimento',modules.support?.logChannelId],['avisos de Reuniões',modules.meetings?.noticeChannelId],['relatórios de Reuniões',modules.meetings?.reportChannelId],
  ['publicação da Hierarquia',modules.hierarchy?.channelId],['anúncios de Competições',modules.competitions?.announce],['logs de Competições',modules.competitions?.logs],['resultados de Competições',modules.competitions?.winners],
  ['logs de Provas',modules.exams?.logs],['aprovações de Provas',modules.exams?.approved],['reprovações de Provas',modules.exams?.rejected],
  ['boletins de prisão',modules.boletins?.prisonChannelId],['apreensões de veículo',modules.boletins?.vehicleChannelId],['publicação de advertências',modules.hierarchy?.warnings?.publicationChannelId],['LOG do Registro',modules.registration?.logChannelId]
 ].filter(([,id])=>id);
 const categoryTargets=[['tickets de Atendimento',modules.support?.categoryId],['Reuniões',modules.meetings?.categoryId],['tickets de Provas',modules.exams?.category]].filter(([,id])=>id);
 const bot=guild.members.me||guild.client.user;
 for(const [name,id] of textTargets){const channel=guild.channels.cache.get(id),perms=channel?.permissionsFor(bot);if(!channel||!perms?.has(PermissionFlagsBits.ViewChannel)||!perms.has(PermissionFlagsBits.SendMessages))throw Error('O Nero precisa de Ver canal e Enviar mensagens no canal de '+name+'.');}
 for(const [name,id] of categoryTargets){const channel=guild.channels.cache.get(id),perms=channel?.permissionsFor(bot);if(!channel||!perms?.has(PermissionFlagsBits.ViewChannel)||!perms.has(PermissionFlagsBits.ManageChannels))throw Error('O Nero precisa de Ver canal e Gerenciar canais na categoria de '+name+'.');}
 if(modules.registration){
  const me=guild.members.me;
  const approvedRoleIds=Array.isArray(modules.registration.approvedRoleIds)&&modules.registration.approvedRoleIds.length
   ?modules.registration.approvedRoleIds
   :(modules.registration.approvedRoleId?[modules.registration.approvedRoleId]:[]);
  const roleIds=[...new Set([...approvedRoleIds,...(modules.registration.removeRoleIds||[])])];
  if(roleIds.length&&!me?.permissions.has(PermissionFlagsBits.ManageRoles))throw Error('O Nero precisa da permissão Gerenciar cargos para aplicar os cargos de aprovado e remover cargos antigos.');
  for(const id of roleIds){const role=guild.roles.cache.get(id);if(!role||!role.editable)throw Error('Um cargo do Registro não existe mais ou está acima do cargo do Nero na hierarquia.');}
  if(approvedRoleIds.length&&!me?.permissions.has(PermissionFlagsBits.ManageNicknames))throw Error('O Nero precisa da permissão Gerenciar apelidos para aplicar o formato 『TAG』 Nome automaticamente.');
 }
 const privateTargets=[['Atendimento',modules.support?.logChannelId],['Reuniões',modules.meetings?.reportChannelId],['Provas',modules.exams?.logs],['Competições',modules.competitions?.logs],['Registro',modules.registration?.logChannelId]].filter(([,id])=>id);
 for(const [name,id] of privateTargets){const channel=guild.channels.cache.get(id);if(channel?.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel))throw Error('O canal de logs de '+name+' precisa ser privado para @everyone.');}
}
function validateDisciplineRoles(guild,modules){
 const w=modules.hierarchy?.warnings;if(!w)return;
 const ids=w.roleIds.filter(Boolean),blocked=new Set([...(modules.hierarchy.rankRoles||[]),...(modules.hierarchy.managerRoles||[]),...(w.managerRoles||[])]);
 if(ids.some(id=>blocked.has(id)))throw Error('Os cargos das advertências devem ser exclusivos e não podem ser cargos hierárquicos ou gestores.');
 for(const id of ids){const role=guild.roles.cache.get(id);if(!role||role.id===guild.id||role.managed||!role.editable||role.permissions.bitfield!==0n)throw Error('Cada cargo de advertência deve ser exclusivo, sem permissões e estar abaixo do cargo do Nero.');}
 if(w.enabled&&(ids.length!==3||!w.publicationChannelId))throw Error('Para ativar advertências, configure os três cargos e o canal de publicação.');
}
async function pullSiteSettings(guild,g){
 const url=centralApiUrl(),secret=process.env.BOT_SYNC_SECRET;
 let res,lastError;
 // 502/503/504 podem ser falhas transitórias do proxy ou do banco; tentar novamente
 // sem disparar várias sincronizações simultâneas para o mesmo servidor.
 for(let attempt=0;attempt<3;attempt++){
  try{
   res=await fetch(apiBase(url)+'/api/bot-config?guildId='+encodeURIComponent(guild.id),{headers:{'X-Bot-Secret':secret},signal:AbortSignal.timeout(15000)});
   if(res.ok)break;
   const detail=(await res.text()).slice(0,180);
   if(![429,502,503,504].includes(res.status)||attempt===2)throw Error('API bot-config HTTP '+res.status+': '+detail);
   lastError=Error('HTTP '+res.status);
  }catch(error){
   lastError=error;
   if(attempt===2||/^API bot-config HTTP (?!429|502|503|504)/.test(error.message))throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
 }
 if(!res?.ok)throw lastError||Error('API bot-config indisponível após 3 tentativas');
 const reply=await res.json();if(!reply||!reply.timeOff)throw Error('Configuração de folgas ausente');
 g.siteOff={data:reply.timeOff,syncedAt:Date.now()};
if(reply.recruitmentV2&&typeof reply.recruitmentV2==='object'){
  const local=g.recruitmentV2,remoteAt=Date.parse(reply.recruitmentV2UpdatedAt||'')||0,localAt=Date.parse(local?.updatedAt||'')||0;
  if(!local||remoteAt>localAt){
   const cleaned=await guard.cleanIncoming(guild,reply.recruitmentV2,true);
   g.recruitmentV2={...cleaned.config,applications:local?.applications||{},panel:local?.panel||null,updatedAt:cleaned.changed?new Date(Math.max(Date.now(),remoteAt+1)).toISOString():reply.recruitmentV2UpdatedAt||new Date().toISOString()};
   if(cleaned.changed)requestRecruitmentUpdate(guild.client,guild.id);
   store.save();
   console.log('[Recrutamento] Configuração mais recente do site aplicada no Nero Bot:',guild.id);
   try{await require('./recruitment-v2').refreshPublicPanel(guild.client,guild.id,g.recruitmentV2);}
   catch(e){console.warn('[Recrutamento] Configuração aplicada, mas o painel público ainda não foi atualizado:',e.message);}
  }else if(localAt>remoteAt){
   requestRecruitmentUpdate(guild.client,guild.id,1200);
  }
 }else if(g.recruitmentV2){
  requestRecruitmentUpdate(guild.client,guild.id,1200);
 }
 let changed=false,moduleChanged=false;
 if(reply.botConfig && reply.configRevision !== g.siteConfigRevision){
  const cleaned=await guard.cleanIncoming(guild,reply.botConfig);
  const config=cleaned.config;
  let moduleConfig=siteModuleConfig.normalize(config.modules||{});
  const serviceRole = config.serviceRoleId;
  if(serviceRole && serviceRole!==g.settings.serviceRoleId){
   try{await require('./service-role').checkServiceRole(guild,serviceRole);}
   catch(error){
    console.warn('[Configuração web] Cargo de serviço pendente:',error.message);
    return reply;
   }
  }
  if(Object.keys(moduleConfig).length){
   try{
    const [roles,channels]=await Promise.all([guild.roles.fetch(),guild.channels.fetch()]);
    siteModuleConfig.assertResources(moduleConfig,[...roles.values()],[...channels.values()],guild.id);
    validateModulePermissions(guild,moduleConfig);
    validateDisciplineRoles(guild,moduleConfig);
   }catch(error){
    console.warn("Configuração pendente para "+guild.id+": "+error.message);
    return reply;
   }
  }
  const previousRevision=g.siteConfigRevision;
  try{
   const result=webConfig.apply(g,config,reply.configRevision);
   // Os módulos seguem a mesma revisão do bot_config. Não reaplicar snapshot
   // antigo de módulos depois que o administrador alterou o painel no Discord.
   const moduleResult=result.applied?siteModuleConfig.apply(g,moduleConfig):{changed:false};
   if(result.applied&&cleaned.changed){
    const incoming=config.modules||{};
    for(const k of ['prisonRoleIdDeleted','vehicleRoleIdDeleted'])if(incoming.boletins?.[k]&&g.boletins)g.boletins[k]=true;
    for(const option of incoming.support?.options||[])if(option.roleIdsDeleted){const local=g.neroModules?.panels?.support?.options?.find(o=>o.value===option.value);if(local)local.roleIdsDeleted=true;}
   }
   moduleChanged=moduleResult.changed;
   changed=result.changed||moduleChanged;
   if(result.applied||moduleChanged)store.save();
  }catch(error){g.siteConfigRevision=previousRevision;throw error;}
 }
 if(reply.botConfig&&reply.configRevision>0&&reply.configRevision===g.siteConfigRevision){
  try{await post({type:"config-ack",guildId:guild.id,revision:reply.configRevision});}
  catch(e){console.warn("[Configuração web] Confirmação pendente:",e.message);}
 }
 if(g.registration?.siteRefreshPending){
  const ref=g.registration.panel;
  if(ref?.channelId){try{const ch=await guild.channels.fetch(ref.channelId);let msg=ref.messageId?await ch.messages.fetch(ref.messageId).catch(e=>{if(guard.missing('message',e))return null;throw e;}):null;const payload=registration.publicPanel(guild,g.registration.settings||{},guild.client);if(msg?.author.id===guild.client.user.id)await msg.edit({...payload,attachments:[]});else{msg=await ch.send(payload);ref.messageId=msg.id;}delete g.registration.siteRefreshPending;store.save();}catch(e){guard.clearOnError(guild,'channel',ref.channelId,e);console.warn('[Registro] Configuração salva, mas o painel ainda não foi atualizado:',e.message);}}
  else delete g.registration.siteRefreshPending;
 }
 if(g.neroModules?.panels?.support?.siteRefreshPending){
  const ref=g.neroModules.panels.support;
  if(ref.channelId){try{const ch=await guild.channels.fetch(ref.channelId);let msg=ref.messageId?await ch.messages.fetch(ref.messageId).catch(e=>{if(guard.missing('message',e))return null;throw e;}):null;const payload={...neroModules.supportPanel(guild,ref),attachments:[]};if(msg?.author.id===guild.client.user.id)await msg.edit(payload);else{msg=await ch.send(payload);ref.messageId=msg.id;}delete ref.siteRefreshPending;store.save();}catch(e){guard.clearOnError(guild,'channel',ref.channelId,e);console.warn('[Atendimento] Configuração salva, mas o painel não foi atualizado; nova tentativa será feita:',e.message);}}
  else{delete ref.siteRefreshPending;store.save();}
 }
 if(g.hierarchy?.sitePanelRefreshPending){try{await hierarchy.refreshAdminPanels(guild);delete g.hierarchy.sitePanelRefreshPending;store.save();}catch(e){console.warn('[Hierarquia] Banner salvo, mas os painéis ainda não foram atualizados:',e.message);}}
 if(g.boletins?.siteRefreshPending){try{await boletinsModule.refreshPanel(guild);delete g.boletins.siteRefreshPending;store.save();}catch(e){console.warn('[Boletins] Configuração salva, mas o painel não foi atualizado; nova tentativa será feita:',e.message);}}
 if(g.meetingsV2?.panel?.sitePublishPending&&g.meetingsV2.panel.channelId){try{await meetingModule.publishPanel(guild);delete g.meetingsV2.panel.sitePublishPending;store.save();console.log('[Reuniões] Central publicada/atualizada pelo Nero Site:',guild.id);}catch(e){console.warn('[Reuniões] Configuração recebida, mas a publicação da central falhou; nova tentativa será feita:',e.message);}}
 if(g.hierarchy?.siteChannelId){try{const target=await guild.channels.fetch(g.hierarchy.siteChannelId);await hierarchy.refresh(guild,true,target);delete g.hierarchy.siteChannelId;store.save();}catch(e){guard.clearOnError(guild,'channel',g.hierarchy.siteChannelId,e);console.warn('[Hierarquia] Configuração salva, mas o efetivo não foi atualizado; nova tentativa será feita:',e.message);}}
 if(changed&&g.settings.panel.published?.channelId){
  try{
   const ref=g.settings.panel.published;
   const outcome=await panelSync.synchronizePanel({guild,ref,payload:()=>ui.panel(g.settings.panel,g.settings.pointMode),botUserId:guild.client.user.id,
    fetchChannel:async(guild,id)=>{const channel=await guild.channels.fetch(id);if(!channel||!channel.isTextBased())throw Error('Canal de painel inválido');return channel},save:()=>store.save()});
  }catch(e){console.warn('[Configuração web] Não foi possível atualizar painel:',e.message)}
 }
 if(changed&&g.settings.justifications.panel?.channelId){
  try{
   const ref=g.settings.justifications.panel;
   const outcome=await panelSync.synchronizePanel({guild,ref,payload:()=>ui.justificationPanel(false,g.settings.justifications.panelVisual),botUserId:guild.client.user.id,
    fetchChannel:async(guild,id)=>{const channel=await guild.channels.fetch(id);if(!channel||!channel.isTextBased())throw Error('Canal de justificativas inválido');return channel},save:()=>store.save()});
  }catch(e){console.warn('[Configuração web] Não foi possível atualizar painel de justificativas:',e.message)}
 }
 return reply;
}
function modulesSnapshot(g){
 const byRecent=(a,b)=>Number(b.createdAt||b.when||0)-Number(a.createdAt||a.when||0);
 const meetings=Object.values(g.meetingsV2?.items||{}).filter(x=>x&&typeof x==='object').sort(byRecent).slice(0,100).map(x=>{
  const present=[],absent=[],justified=[],pending=[];
  for(const u of x.roster||[]){if(Object.hasOwn(x.present||{},u))present.push(u);else if(x.justifications?.[u]?.status==='approved')justified.push(u);else if(x.justifications?.[u]?.status==='pending')pending.push(u);else if(x.status==='closed')absent.push(u);}
  return {id:x.id,title:x.title,status:x.status,when:x.when,convoked:x.roster?.length??null,present,absent,justified,pending};
 });
 const courses=[]; // Histórico local preservado.
 const tickets=Object.values(g.neroModules?.tickets||{}).filter(x=>x&&typeof x==='object').sort(byRecent).slice(0,100).map(x=>({id:x.id,createdAt:x.createdAt,closed:x.closed,closedAt:x.closedAt||null,assigned:!!x.assignee,history:(x.history||[]).slice(-20)}));
 // Trilha unificada com eventos que os próprios módulos já registram localmente.
 // Não sincroniza conteúdo de conversas, anexos privados ou respostas de formulários.
 const audit=[];
 const add=(module,event,actor,at,details,ref)=>{const time=Number(at)||Date.parse(at)||0;if(!time)return;audit.push({module:String(module||'Sistema').slice(0,40),event:String(event||'Atualização').slice(0,100),actor:actor?String(actor).slice(0,25):null,at:time,details:String(details||'').replace(/@/g,'@\u200b').slice(0,350),ref:ref?String(ref).slice(0,100):null});};
 for(const e of (g.neroModules?.audit||[]).filter(e=>e&&typeof e==='object'))add(e.kind||'Atendimento',e.event,e.actor,e.at,e.ref?'Referência: '+e.ref:'',e.ref);
 for(const card of Object.values(g.cards||{}).filter(card=>card&&typeof card==='object'))for(const member of (card.members||[]).filter(member=>member&&typeof member==='object'))if(member.joinedAt)add('Bate-ponto',member.invalidation?'Cartão cancelado':card.status==='ended'?'Cartão encerrado':'Cartão iniciado',member.userId,member.invalidation?.at||member.joinedAt,'Turno: '+(keys[card.shift]||card.shift)+' · '+(member.invalidation?.reason||card.status||'Em andamento'),card.id+':'+member.userId);
 for(const item of Object.values(g.justifications||{}).filter(item=>item&&typeof item==='object'))add('Justificativas',item.status==='approved'?'Justificativa aprovada':item.status==='rejected'?'Justificativa recusada':'Justificativa enviada',item.reviewerId||item.userId,item.decidedAt||item.at||item.createdAt,'Membro: '+(item.userId||'—')+' · '+(item.reason||''),item.id);
 for(const item of Object.values(g.attendance?.warnings||{}).filter(item=>item&&typeof item==='object'))add('Advertências',item.status==='revoked'?'Advertência revogada':'Advertência registrada',item.revokedBy||item.userId,item.revokedAt||item.at||item.createdAt,'Membro: '+(item.userId||'—')+' · Nível '+(item.level||'—')+' · '+(item.reason||''),item.id);
 for(const t of Object.values(g.neroModules?.tickets||{}).filter(t=>t&&typeof t==='object'))for(const e of (t.history||[]).filter(e=>e&&typeof e==='object'))add('Atendimento',e.label,e.actor,e.at,'Responsável: '+(e.assignee||'Não atribuído'),'ticket:'+t.id);
 for(const x of Object.values(g.meetingsV2?.items||{}).filter(x=>x&&typeof x==='object'))for(const e of (x.audit||[]).filter(e=>e&&typeof e==='object'))add('Reuniões',e.action,e.actor,e.at,'Reunião: '+(x.title||x.id),x.id);
 for(const e of g.hierarchy?.history||[])add('Hierarquia',e.action==='promote'?'Promoção':e.action==='demote'?'Rebaixamento':e.action||'Movimentação',e.actor,e.at,'Membro: '+e.target+' · '+(e.from||'—')+' → '+(e.to||'—')+(e.reason?' · Motivo: '+e.reason:''),'hierarquia:'+e.target);
 for(const r of g.boletins?.records||[])add('Boletins',r.type,r.actorId,r.createdAt,(r.protocol||'')+' · '+(r.summary||''),r.protocol);
 for(const c of Object.values(g.competitions?.events||{}).filter(c=>c&&typeof c==='object'))for(const r of (c.records||[]).filter(r=>r&&typeof r==='object'))add('Competições','Pontuação aplicada',r.actor,r.at,'Competição: '+(c.name||c.title||c.id)+' · '+(r.delta>0?'+':'')+r.delta+' ponto(s) · '+(r.reason||''),'competição:'+c.id);
 audit.sort((a,b)=>b.at-a.at);
 return {meetings,courses,tickets,audit:audit.slice(0,700)};
}
async function syncOne(guild){
 const g=store.get(guild.id),shifts=g.settings.shifts;
 let all;
 const lastSnapshot=memberSnapshotAt.get(guild.id)||0;
 if(!guild.members.cache.size||Date.now()-lastSnapshot>=MEMBER_SNAPSHOT_TTL){
  all=await memberSnapshot.fetchMembers(guild,MEMBER_SNAPSHOT_TTL);
  memberSnapshotAt.set(guild.id,Date.now());
 }else{
  all=guild.members.cache;
 }
 const relevant=[...all.values()].filter(m=>!m.user.bot);
 if(attendance.rosterSnapshot(g,relevant))store.save();
 await post({type:'guild',guildId:guild.id,name:guild.name});
 await guard.scan(guild);await pullSiteSettings(guild,g);store.save();
 try{await post({type:'modules-v43',guildId:guild.id,snapshot:modulesSnapshot(g)});}catch(e){console.warn('[Módulos] Sincronização:',e.message);}
 // As configurações do bot são a fonte oficial dos cargos e horários.
 await pushGuildSettings(guild);
 for(let i=0;i<relevant.length;i+=50){
  await post({type:'members',guildId:guild.id,members:relevant.slice(i,i+50).map(m=>({userId:m.id,displayName:m.displayName,avatarUrl:m.displayAvatarURL({size:128}),roleIds:[...m.roles.cache.keys()]}))});
 }
 const cards=cardsFor(g);
 for(let i=0;i<cards.length;i+=50)await post({type:'cards',guildId:guild.id,cards:cards.slice(i,i+50)});
 const days=Object.values(g.attendance.days);
 for(let i=0;i<days.length;i+=50)await post({type:'attendance',guildId:guild.id,days:days.slice(i,i+50)});
 const justifications=Object.values(g.justifications);
 for(let i=0;i<justifications.length;i+=50)await post({type:'justifications',guildId:guild.id,justifications:justifications.slice(i,i+50)});
 const warnings=Object.values(g.attendance.warnings);
 for(let i=0;i<warnings.length;i+=50)await post({type:'warnings',guildId:guild.id,warnings:warnings.slice(i,i+50)});
 // O bot nunca calcula autonomamente uma punição. A API do site avalia os
 // registros sincronizados e devolve uma autorização limitada aos dois dias.
 if(g.settings.justifications.autoWarnings){
  const approval=await pullSiteSettings(guild,g);
  const result=await warningRuntime.applySiteApprovals(guild,g,approval.warningApprovals||[]);
 }

}
async function syncAll(client){
 if(running||!centralApiUrl()||!process.env.BOT_SYNC_SECRET)return;
 running=true;try{for(const guild of client.guilds.cache.values())try{await syncOne(guild)}catch(e){console.error(`[Central de Horas] ${guild.id}:`,e.message)}}finally{running=false}
}
async function syncMember(member){
 if(!member?.guild||member.user?.bot||!centralApiUrl()||!process.env.BOT_SYNC_SECRET)return;
 const guildId=member.guild.id;
 const row={userId:member.id,displayName:member.displayName,avatarUrl:member.displayAvatarURL({size:128}),roleIds:[...member.roles.cache.keys()]};
 try{await post({type:'member',guildId,...row});}
 catch(e){console.warn('[Central de Horas] Atualização individual de membro pendente:',guildId,e.message);}
}
function scheduleMemberSync(member){
 if(!member?.guild)return;
 const key=member.guild.id+':'+member.id,old=memberSyncTimers.get(key);
 if(old)clearTimeout(old);
 const timer=setTimeout(()=>{memberSyncTimers.delete(key);syncMember(member).catch(e=>console.warn('[Central de Horas] Membro:',e.message));},1500);
 timer.unref?.();memberSyncTimers.set(key,timer);
}
function install(client){
 ready.register(client,()=>{syncAll(client).catch(console.error);const timer=setInterval(()=>syncAll(client).catch(console.error),60000);timer.unref?.()});
 // Não refazer a sincronização completa dos três servidores a cada alteração de cargo.
 client.on('guildMemberUpdate',(_before,after)=>scheduleMemberSync(after));
 client.on('guildMemberAdd',member=>scheduleMemberSync(member));
 client.on('guildCreate',guild=>{memberSnapshotAt.delete(guild.id);setTimeout(()=>syncAll(client).catch(console.error),2000).unref?.()});
}
async function pushRegistrationRecord(guildId,record){
 await post({type:'registration-records',guildId,records:[record]});return true;
}
async function pushJustification(guildId,justification){
 await post({type:'justifications',guildId,justifications:[justification]});
 return true;
}
module.exports={install,syncAll,requestUpdate,requestRecruitmentUpdate,cardsFor,pushJustification,pushRegistrationRecord,pushGuildSettings,syncMember};
