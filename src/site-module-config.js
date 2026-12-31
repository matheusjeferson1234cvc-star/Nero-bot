'use strict';

// Contrato explícito de configurações dos módulos gerenciados pelo Nero Site.
// Somente opções operacionais são aceitas; registros, aplicações e histórico
// permanecem sob controle dos módulos do bot.
const SID=/^\d{15,25}$/;
const object=(v,name)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error(name+' inválido');return v;};
const id=(v,name)=>{if(v===null||v===undefined||v==='')return null;if(typeof v!=='string'||!SID.test(v))throw Error(name+' inválido');return v;};
const ids=(v,max,name)=>{if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=='string'||!SID.test(x))||new Set(v).size!==v.length)throw Error(name+' inválidos');return [...v];};
const bool=(v,fallback,name)=>{if(v===undefined)return fallback;if(typeof v!=='boolean')throw Error(name+' inválido');return v;};
const str=(v,fallback,max,name)=>{if(v===undefined)return fallback;if(typeof v!=='string'||v.length>max)throw Error(name+' inválido');return v;};
const https=(v,name)=>{if(v==null||v==='')return null;try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||v.length>500)throw Error();return u.toString();}catch{throw Error(name+' precisa ser uma URL HTTPS válida');}};
function normalize(input={}){
 object(input,'Configurações dos módulos');
 const out={};
 if(input.support!==undefined){
  const x=object(input.support,'Atendimento');
  const options=x.options===undefined?undefined:x.options;
  if(options!==undefined&&(!Array.isArray(options)||options.length<1||options.length>25))throw Error('Opções de atendimento inválidas');
  if(options&&new Set(options.map(o=>String(o?.value||''))).size!==options.length)throw Error('Identificadores das opções de atendimento devem ser únicos');
  out.support={
   title:str(x.title,'Central de Atendimento',100,'Título do atendimento'),
   description:str(x.description,'Olá! Seja bem-vindo(a) à nossa central de atendimento.',1000,'Descrição do atendimento'),
   rules:str(x.rules,'',1000,'Regras do atendimento'),footer:str(x.footer,'Nero Bot • Sistema de Atendimento',100,'Rodapé'),
   color:str(x.color,'#DC2626',7,'Cor'),bannerUrl:https(x.bannerUrl,'Banner do atendimento'),iconUrl:https(x.iconUrl,'Ícone do atendimento'),
   categoryId:id(x.categoryId,'Categoria de atendimento'),logChannelId:id(x.logChannelId,'Canal de logs'),
   roleIds:ids(x.roleIds||[],10,'Cargos de atendimento'),responsibleRoleIds:ids(x.responsibleRoleIds||[],10,'Cargos responsáveis pelo ticket'),
   options:options?options.map((o,i)=>{object(o,'Opção '+(i+1));const label=str(o.label,'',80,'Nome da opção'),value=str(o.value,'',40,'Identificador da opção');if(!label.trim()||!/^[-a-z0-9_]+$/.test(value))throw Error('Nome ou identificador da opção inválido');return {label:label.trim(),value,emoji:str(o.emoji||'','',64,'Emoji'),description:str(o.description||'', '',100,'Descrição da opção'),roleIds:ids(o.roleIds||[],10,'Cargos da opção'),categoryId:id(o.categoryId,'Categoria da opção')}}):undefined,
   limit:x.limit===undefined?1:Number(x.limit),deleteDelay:x.deleteDelay===undefined?5:Number(x.deleteDelay),
   mentionStaff:bool(x.mentionStaff,false,'Menção da equipe'),allowClaim:bool(x.allowClaim,true,'Assumir ticket'),
   allowOwnerClose:bool(x.allowOwnerClose,false,'Fechamento pelo solicitante'),allowTransfer:bool(x.allowTransfer,true,'Transferência'),
   requestRating:bool(x.requestRating,false,'Avaliação'),opening:str(x.opening,'Seu atendimento foi aberto. Aguarde nossa equipe.',1000,'Mensagem inicial'),
   inactivity:x.inactivity===undefined?0:Number(x.inactivity)
  };
  if(!/^#[0-9a-f]{6}$/i.test(out.support.color)||!Number.isInteger(out.support.limit)||out.support.limit<1||out.support.limit>10||![0,5,10,30].includes(out.support.deleteDelay)||!Number.isInteger(out.support.inactivity)||out.support.inactivity<0||out.support.inactivity>720)throw Error('Limites e tempos do atendimento inválidos');
  if(options===undefined)delete out.support.options;
 }
 if(input.meetings!==undefined){const x=object(input.meetings,'Reuniões'),requestId=x.publishRequestId==null||x.publishRequestId===''?null:str(x.publishRequestId,null,80,'Solicitação de publicação');if(requestId!==null&&requestId.length<8)throw Error('Identificador de publicação inválido');out.meetings={noticeChannelId:id(x.noticeChannelId,'Canal de avisos de reuniões'),categoryId:id(x.categoryId,'Categoria de reuniões'),reportChannelId:id(x.reportChannelId,'Canal de relatórios de reuniões'),publishRequestId:requestId,bannerUrl:https(x.bannerUrl,'Banner das reuniões')};}
 if(input.hierarchy!==undefined){const x=object(input.hierarchy,'Hierarquia');out.hierarchy={managerRoles:ids(x.managerRoles||[],25,'Cargos gestores da hierarquia'),rankRoles:ids(x.rankRoles||[],25,'Cargos hierárquicos'),showEmpty:bool(x.showEmpty,false,'Exibir cargos vazios'),count:bool(x.count,true,'Contagem de membros'),titleStyle:['upper','normal'].includes(x.titleStyle||'upper')?(x.titleStyle||'upper'):(()=>{throw Error('Estilo do título da hierarquia inválido')})(),order:['discord','manual'].includes(x.order||'discord')?(x.order||'discord'):(()=>{throw Error('Ordem da hierarquia inválida')})(),banner:bool(x.banner,true,'Banner da hierarquia'),bannerUrl:https(x.bannerUrl,'Banner personalizado da hierarquia'),channelId:id(x.channelId,'Canal do efetivo')};if(x.warnings!==undefined){const w=object(x.warnings,'Advertências'),raw=Array.isArray(w.roleIds)?w.roleIds:[];if(raw.length>3)throw Error('Configure no máximo três cargos de advertência');const roleIds=[...raw.map((v,i)=>id(v,'Cargo da '+(i+1)+'ª advertência')),null,null,null].slice(0,3),active=roleIds.filter(Boolean);if(new Set(active).size!==active.length)throw Error('Os três cargos de advertência devem ser diferentes');const enabled=bool(w.enabled,false,'Sistema de advertências'),publicationChannelId=id(w.publicationChannelId,'Canal de publicação das advertências');if(enabled&&(active.length!==3||!publicationChannelId))throw Error('Para ativar advertências, configure os três cargos e o canal de publicação');out.hierarchy.warnings={enabled,managerRoles:ids(w.managerRoles||[],25,'Cargos gestores de advertências'),roleIds,publicationChannelId};}}
 if(input.competitions!==undefined){const x=object(input.competitions,'Competições');out.competitions={announce:id(x.announce,'Canal de anúncios da competição'),logs:id(x.logs,'Canal de registros da competição'),winners:id(x.winners,'Canal de vencedores'),roleIds:ids(x.roleIds||[],10,'Cargos autorizados a pontuar'),dm:bool(x.dm,true,'Mensagens privadas da competição'),warn:bool(x.warn,true,'Avisos da competição'),bannerUrl:https(x.bannerUrl,'Banner da competição')};}
 if(input.exams!==undefined){const x=object(input.exams,'Provas');out.exams={category:id(x.category,'Categoria de provas'),logs:id(x.logs,'Canal de logs das provas'),approved:id(x.approved,'Canal de aprovações'),rejected:id(x.rejected,'Canal de reprovações'),reviewRoles:ids(x.reviewRoles||[],10,'Cargos avaliadores'),bannerUrl:https(x.bannerUrl,'Banner das provas')};}
 if(input.registration!==undefined){
  const x=object(input.registration,'Registro');
  const nicknameTag=str(x.nicknameTag,'',24,'TAG do registro');
  const nicknameTemplate=str(x.nicknameTemplate,'『{tag}』 {name} {id}',100,'Modelo de apelido');
  if(!nicknameTemplate.includes('{name}')||!nicknameTemplate.includes('{id}'))throw Error('O modelo de apelido precisa conter {name} e {id}');
  out.registration={
   enabled:bool(x.enabled,true,'Registro ativado'),
   logChannelId:id(x.logChannelId,'Canal de LOG do registro'),
   approvedRoleIds:ids(x.approvedRoleIds??(x.approvedRoleId?[x.approvedRoleId]:[]),25,'Cargos de aprovado no registro'),
   removeRoleIds:ids(x.removeRoleIds||[],25,'Cargos removidos após aprovação'),
   reviewerRoleIds:ids(x.reviewerRoleIds||[],25,'Cargos responsáveis pelo registro'),
   nicknameTag,
   nicknameTemplate:'『{tag}』 {name} {id}',
   bannerUrl:https(x.bannerUrl,'Banner do registro'),
   panelTitle:str(x.panelTitle,'Central de Registro',100,'Título do painel de registro'),
   panelDescription:str(x.panelDescription,'Realize seu registro oficial. Preencha os dados e envie a foto de comprovação.',1000,'Descrição do painel de registro')
  };
 }
 if(input.boletins!==undefined){const x=object(input.boletins,'Boletins');out.boletins={prisonChannelId:id(x.prisonChannelId,'Canal de boletim de prisão'),vehicleChannelId:id(x.vehicleChannelId,'Canal de apreensão de veículo'),prisonRoleId:id(x.prisonRoleId,'Cargo de boletim de prisão'),vehicleRoleId:id(x.vehicleRoleId,'Cargo de apreensão de veículo'),bannerUrl:https(x.bannerUrl,'Banner dos boletins')};}
 return out;
}
function assertResources(config,roles,channels,guildId){
 const roleSet=new Set((roles||[]).filter(r=>r&&r.id!==guildId&&!r.managed).map(r=>r.id));
 const channelSet=new Map((channels||[]).filter(Boolean).map(c=>[c.id,c.type]));
 const checkRoles=values=>{if(values.some(v=>!roleSet.has(v)))throw Error('Há um cargo inválido, gerenciado ou de outro servidor nos módulos');};
 const checkChannels=values=>{if(values.some(([v,types])=>v&&!types.includes(channelSet.get(v))))throw Error('Há um canal ou categoria inválida em um dos módulos');};
 const text=[0,5],category=[4];
 if(config.support){checkRoles(config.support.roleIds);checkRoles(config.support.responsibleRoleIds||[]);for(const o of config.support.options||[])checkRoles(o.roleIds);checkChannels([[config.support.categoryId,category],[config.support.logChannelId,text],...(config.support.options||[]).map(o=>[o.categoryId,category])]);}
 if(config.meetings)checkChannels([[config.meetings.noticeChannelId,text],[config.meetings.reportChannelId,text],[config.meetings.categoryId,category]]);
 if(config.hierarchy){checkRoles(config.hierarchy.managerRoles);checkRoles(config.hierarchy.rankRoles);checkChannels([[config.hierarchy.channelId,text]]);if(config.hierarchy.warnings){checkRoles(config.hierarchy.warnings.managerRoles);checkRoles(config.hierarchy.warnings.roleIds.filter(Boolean));checkChannels([[config.hierarchy.warnings.publicationChannelId,text]]);}}
 if(config.competitions){checkRoles(config.competitions.roleIds);checkChannels([[config.competitions.announce,text],[config.competitions.logs,text],[config.competitions.winners,text]]);}
 if(config.exams){checkRoles(config.exams.reviewRoles);checkChannels([[config.exams.category,category],[config.exams.logs,text],[config.exams.approved,text],[config.exams.rejected,text]]);}
 if(config.registration){checkRoles(config.registration.approvedRoleIds);checkRoles(config.registration.reviewerRoleIds);checkRoles(config.registration.removeRoleIds);checkChannels([[config.registration.logChannelId,text]]);}
 if(config.boletins){checkRoles([config.boletins.prisonRoleId,config.boletins.vehicleRoleId].filter(Boolean));checkChannels([[config.boletins.prisonChannelId,text],[config.boletins.vehicleChannelId,text]]);}
}
function apply(guildState,raw){
 const cfg=normalize(raw);let changed=false;
 const set=(target,key,value)=>{if(JSON.stringify(target[key])!==JSON.stringify(value)){target[key]=value;changed=true;}};
 if(cfg.support){guildState.neroModules??={panels:{},meetings:{},courses:{},tickets:{},audit:[]};guildState.neroModules.panels??={};const old=guildState.neroModules.panels.support||{};const merged={...old,...cfg.support};if(cfg.support.options===undefined&&Array.isArray(old.options))merged.options=old.options;else if(Array.isArray(cfg.support.options))merged.options=cfg.support.options.map(option=>{const prior=(old.options||[]).find(item=>item.value===option.value||item.label===option.label)||{};const mergedOption={...prior,...option,emoji:option.emoji||prior.emoji||'',roleIds:option.roleIds,categoryId:option.categoryId};if(option.roleIds.length)delete mergedOption.roleIdsDeleted;return mergedOption;});if(JSON.stringify(old)!==JSON.stringify(merged))merged.siteRefreshPending=true;set(guildState.neroModules.panels,'support',merged);}
 if(cfg.meetings){guildState.meetingsV2??={items:{},logs:{},panel:null};const s=guildState.meetingsV2;s.panel??={};s.logs??={};set(s.panel,'channelId',cfg.meetings.noticeChannelId);set(s,'categoryId',cfg.meetings.categoryId);set(s.logs,'report',cfg.meetings.reportChannelId);const bannerChanged=JSON.stringify(s.bannerUrl??null)!==JSON.stringify(cfg.meetings.bannerUrl??null);set(s,'bannerUrl',cfg.meetings.bannerUrl);if(bannerChanged)set(s.panel,'sitePublishPending',true);if(cfg.meetings.publishRequestId&&s.sitePublishRequestId!==cfg.meetings.publishRequestId){set(s,'sitePublishRequestId',cfg.meetings.publishRequestId);set(s.panel,'sitePublishPending',true);}}
 if(cfg.hierarchy){guildState.hierarchy??={roles:[],managerRoles:[],showEmpty:false,count:true,titleStyle:'upper',publication:null,history:[],banner:true};const previousBanner=guildState.hierarchy.bannerUrl||null;for(const k of Object.keys(cfg.hierarchy)){if(k==='channelId'){set(guildState.hierarchy,'siteChannelId',cfg.hierarchy.channelId);}else if(k==='rankRoles')set(guildState.hierarchy,'roles',cfg.hierarchy.rankRoles);else if(k==='warnings'){guildState.hierarchy.discipline??={enabled:false,managerRoles:[],roleIds:[null,null,null],cards:[],pending:{},publicationChannelId:null};for(const [key,value] of Object.entries(cfg.hierarchy.warnings))set(guildState.hierarchy.discipline,key,value);guildState.hierarchy.discipline.legacyJustificationsMigrated=true;}else if(k==='bannerUrl')set(guildState.hierarchy,k,cfg.hierarchy[k]);else if(cfg.hierarchy[k]!==null)set(guildState.hierarchy,k,cfg.hierarchy[k]);}if(previousBanner!==(guildState.hierarchy.bannerUrl||null))set(guildState.hierarchy,'sitePanelRefreshPending',true);}
 if(cfg.competitions){guildState.competitions??={settings:{},events:{},activeId:null};guildState.competitions.settings??={};for(const [k,v] of Object.entries(cfg.competitions))set(guildState.competitions.settings,k,v);}
 if(cfg.exams){guildState.examsV1??={settings:{reviewRoles:[]},exams:{},attempts:{},jobs:{}};guildState.examsV1.settings??={};for(const [k,v] of Object.entries(cfg.exams))set(guildState.examsV1.settings,k,v);}
 if(cfg.registration){
  guildState.registration??={settings:{},records:{},nextId:1,panel:null,history:[]};
  guildState.registration.settings??={};
  const s=guildState.registration.settings;
  const before=JSON.stringify(s);
  for(const [k,v] of Object.entries(cfg.registration))s[k]=v;
  if(before!==JSON.stringify(s))guildState.registration.siteRefreshPending=true;
 }
 if(cfg.boletins){guildState.boletins??={records:[],nextPrison:1,nextVehicle:1};const before=JSON.stringify({prisonChannelId:guildState.boletins.prisonChannelId,vehicleChannelId:guildState.boletins.vehicleChannelId,prisonRoleId:guildState.boletins.prisonRoleId,vehicleRoleId:guildState.boletins.vehicleRoleId,bannerUrl:guildState.boletins.bannerUrl});for(const [k,v] of Object.entries(cfg.boletins)){set(guildState.boletins,k,v);if(v&&['prisonRoleId','vehicleRoleId'].includes(k))delete guildState.boletins[k+'Deleted'];}const after=JSON.stringify({prisonChannelId:guildState.boletins.prisonChannelId,vehicleChannelId:guildState.boletins.vehicleChannelId,prisonRoleId:guildState.boletins.prisonRoleId,vehicleRoleId:guildState.boletins.vehicleRoleId,bannerUrl:guildState.boletins.bannerUrl});if(before!==after)guildState.boletins.siteRefreshPending=true;}
 return {changed,config:cfg};
}
function snapshot(g){
 return normalize({
  ...(g.neroModules?.panels?.support?{support:g.neroModules.panels.support}:{}),
  ...(g.meetingsV2?{meetings:{noticeChannelId:g.meetingsV2.panel?.channelId||null,categoryId:g.meetingsV2.categoryId||null,reportChannelId:g.meetingsV2.logs?.report||null,bannerUrl:g.meetingsV2.bannerUrl||null}}:{}),
  ...(g.hierarchy?{hierarchy:{managerRoles:g.hierarchy.managerRoles||[],rankRoles:g.hierarchy.roles||[],showEmpty:!!g.hierarchy.showEmpty,count:g.hierarchy.count!==false,titleStyle:g.hierarchy.titleStyle||'upper',order:g.hierarchy.order||'discord',banner:g.hierarchy.banner!==false,bannerUrl:g.hierarchy.bannerUrl||null,channelId:g.hierarchy.siteChannelId||g.hierarchy.publication?.channelId||null,...(g.hierarchy.discipline?{warnings:{enabled:!!g.hierarchy.discipline.enabled,managerRoles:g.hierarchy.discipline.managerRoles||[],roleIds:g.hierarchy.discipline.roleIds||[null,null,null],publicationChannelId:g.hierarchy.discipline.publicationChannelId||null}}:{})}}:{}),
  ...(g.competitions?{competitions:{announce:g.competitions.settings?.announce||null,logs:g.competitions.settings?.logs||null,winners:g.competitions.settings?.winners||null,roleIds:g.competitions.settings?.roleIds||[],dm:g.competitions.settings?.dm!==false,warn:g.competitions.settings?.warn!==false,bannerUrl:g.competitions.settings?.bannerUrl||null}}:{}),
  ...(g.examsV1?{exams:g.examsV1.settings||{}}:{}),
  ...(g.registration?.settings?{registration:g.registration.settings}:{}),
  ...(g.boletins?{boletins:g.boletins}: {})
 });
}
module.exports={normalize,assertResources,apply,snapshot};
