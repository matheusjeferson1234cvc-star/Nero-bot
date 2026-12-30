'use strict';
// Apenas campos de configuração; nunca copiar credenciais, IDs de mensagem nem
// os registros privados do bot. Compartilhado conceitualmente com o aplicador.
const SHIFTS=['manha','tarde','noite','madrugada'];
const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const snowflake=s=>typeof s==='string'&&/^\d{15,25}$/.test(s);
function normalizeWelcome(input){
 const source=input??{};
 if(typeof source!=='object'||Array.isArray(source))throw Error('Configuração de entrada e saída inválida');
 const out={};
 for(const k of ['join','leave']){
  const item=source[k]??{};
  if(typeof item!=='object'||Array.isArray(item))throw Error('Configuração inválida');
  const enabled=item.enabled??false,channelId=item.channelId||null;
  const message=item.message??(k==='join'?'Bem-vindo(a), {membro}, ao {servidor}! Somos {total} membros. Convidado por: {convidador}.':'{nome} saiu do {servidor}. Até logo!');
  if(typeof enabled!=='boolean'||(channelId!==null&&!/^\d{15,25}$/.test(channelId))||typeof message!=='string'||!message.trim()||message.length>1000||enabled&&!channelId)throw Error('Configure canal e mensagem válidos para entrada e saída');
  const title=item.title??(k==='join'?'👋 Bem-vindo(a)!':'👋 Até logo!');
  const color=item.color??(k==='join'?'#16a34a':'#dc2626');
  const avatar=item.avatar??true, banner=item.banner??true;
  const gif=item.gif||null, roleId=k==='join'?(item.roleId||null):null;
  if(roleId!==null&&!snowflake(roleId))throw Error('Cargo de entrada inválido');
  if(typeof title!=='string'||!title.trim()||title.length>100||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||typeof avatar!=='boolean'||typeof banner!=='boolean')throw Error('Visual de entrada e saída inválido');
  if(gif!==null){try{if(typeof gif!=='string'||gif.length>500)throw Error('url');const u=new URL(gif);if(u.protocol!=='https:'||!['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>u.pathname.toLowerCase().endsWith(ext))||u.username||u.password)throw Error('url');}catch{throw Error('Informe uma imagem HTTPS válida (PNG, JPG, WEBP ou GIF).');}}
  out[k]={enabled,channelId,message:message.trim(),title:title.trim(),color,avatar,banner,gif,roleId};
 }
 const extras={
  invites:{enabled:false,logChannelId:null,message:'{membro} entrou usando o convite de {convidador} ({codigo}).'},
  boost:{enabled:false,channelId:null,logChannelId:null,message:'Obrigado {membro} pelo boost! Agora temos {boosts} impulsionamentos.'}
 };
 for(const key of ['invites','boost']){
  const item=source[key]??{},base=extras[key];
  if(!item||typeof item!=='object'||Array.isArray(item))throw Error('Configuração de '+key+' inválida');
  const enabled=item.enabled??base.enabled,channelId=item.channelId||null,logChannelId=item.logChannelId||null,message=item.message??base.message;
  if(typeof enabled!=='boolean'||(channelId!==null&&!snowflake(channelId))||(logChannelId!==null&&!snowflake(logChannelId))||typeof message!=='string'||!message.trim()||message.length>1000||enabled&&(key==='boost'?!channelId:!logChannelId))throw Error('Configure os canais e a mensagem antes de ativar '+key);
  out[key]={enabled,channelId,logChannelId,message:message.trim()};
 }
 return out;
}
function normalize(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Configuração do bot inválida');
 const str=(value,max,name)=>{if(typeof value!=='string'||value.length>max)throw Error(`${name} inválido`);return value};
 const num=(v,min,max,name)=>{if(!Number.isInteger(v)||v<min||v>max)throw Error(`${name} inválido`);return v};
 const bool=(v,name)=>{if(typeof v!=='boolean')throw Error(`${name} inválido`);return v};
 const id=(v,name)=>{if(v===null||v===undefined||v==='')return null;if(!snowflake(v))throw Error(`${name} inválido`);return v};
 const ids=(v,max,name)=>{if(!Array.isArray(v)||v.length>max||v.some(x=>!snowflake(x))||new Set(v).size!==v.length)throw Error(`${name} inválidos`);return [...v]};
 const c={};
 c.pointMode=['team','individual'].includes(input.pointMode)?input.pointMode:(()=>{throw Error('Modo de ponto inválido')})();
 c.timezone=str(input.timezone,60,'Fuso horário');try{new Intl.DateTimeFormat('en',{timeZone:c.timezone})}catch{throw Error('Fuso horário desconhecido')}
 c.minMembers=num(input.minMembers,2,4,'Mínimo da equipe');c.maxMembers=num(input.maxMembers,2,4,'Máximo da equipe');
 if(c.maxMembers<c.minMembers)throw Error('O máximo de integrantes não pode ser menor que o mínimo');
 c.inviteMinutes=num(input.inviteMinutes,5,60,'Validade do convite');
 const legacyHours=input.requiredHours===undefined?null:num(input.requiredHours,1,24,'Horas obrigatórias');
 c.mandatoryMinutes=input.mandatoryMinutes===undefined?(legacyHours===null?120:legacyHours*60):num(input.mandatoryMinutes,60,720,'Minutos obrigatórios');
 const auditKeys=['cargos','apelidos','funcoes','canais','permissoes','moderacao','voz','mensagens','servidor'];
 const audit=input.guildAudit??{};
 const events=audit.events??auditKeys;
 if(typeof audit!=='object'||Array.isArray(audit)||!Array.isArray(events)||!events.length||events.some(k=>!auditKeys.includes(k)))throw Error('Selecione os eventos dos logs gerais');
 c.guildAudit={channelId:id(audit.channelId,'Canal dos logs gerais'),events:auditKeys.filter(k=>events.includes(k))};
 c.serviceRoleId=id(input.serviceRoleId,'Cargo em serviço');c.auditChannelId=id(input.auditChannelId,'Canal de auditoria');
 // O editor antigo chamava o mesmo destino de presenceChannelId.
 c.presenceLogChannelId=id(input.presenceLogChannelId??input.presenceChannelId,'Canal de relatórios de presença');
 c.presenceReportsEnabled=input.presenceReportsEnabled===undefined?true:bool(input.presenceReportsEnabled,'Relatórios de presença');
 c.notifications={pointDm:bool(input.notifications?.pointDm,'Notificações por DM'),receiptImage:false}; // Sem anexos no PV; ignora valores antigos recebidos do site.
 c.shifts={};for(const key of SHIFTS){const s=input.shifts?.[key];if(!s||!time(s.start)||!time(s.end))throw Error(`Horários inválidos: ${key}`);
  c.shifts[key]={start:s.start,end:s.end,roleIds:ids(s.roleIds,5,`Cargos de ${key}`),supervisorRoles:ids(s.supervisorRoles,5,`Responsáveis de ${key}`),logChannelId:id(s.logChannelId,`Logs de ${key}`)};
 }
 const j=input.justifications||{};
 // A API mantém compatibilidade com clientes antigos, mas não aceita mais configurar advertências aqui.
 c.justifications={reviewChannelId:id(j.reviewChannelId,'Canal de justificativas'),logChannelId:id(j.logChannelId,'Canal dos logs de justificativas'),warningChannelId:null,warningRoles:[null,null,null],autoWarnings:false};
 // Visual independente do painel de justificativas. O campo antigo `panel` (com
 // channelId/messageId) e preservado apenas no bot, jamais editado pela API.
 const jp=j.panelVisual||{};
 c.justifications.panelVisual={
  title:str(jp.title??'Justificativa de ausência',100,'Título do painel de justificativas').trim(),
  description:str(jp.description??'Solicite a análise de uma ausência pela Central de Horas.',1600,'Descrição do painel de justificativas'),
  customGif:jp.customGif==null||jp.customGif===''?null:str(jp.customGif,500,'GIF do painel de justificativas')
 };
 if(!c.justifications.panelVisual.title||!c.justifications.panelVisual.description.trim())throw Error('Título e descrição do painel de justificativas são obrigatórios');
 if(c.justifications.panelVisual.customGif){try{const u=new URL(c.justifications.panelVisual.customGif);if(u.protocol!=='https:'||!['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>u.pathname.toLowerCase().endsWith(ext)))throw Error('formato')}catch{throw Error('A imagem das justificativas precisa ser HTTPS e usar PNG, JPG, WEBP ou GIF')}}

 const p=input.panel||{};c.panel={title:str(p.title,100,'Título do painel').trim(),description:str(p.description,1600,'Descrição do painel'),customGif:p.customGif==null||p.customGif===''?null:str(p.customGif,500,'GIF do painel')};
 if(!c.panel.title||!c.panel.description.trim())throw Error('O título e a descrição do painel são obrigatórios');
 if(c.panel.customGif){try{const u=new URL(c.panel.customGif);if(u.protocol!=='https:'||!['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>u.pathname.toLowerCase().endsWith(ext)))throw Error('formato')}catch{throw Error('A imagem do painel precisa ser HTTPS e usar PNG, JPG, WEBP ou GIF')}}
 c.welcome=normalizeWelcome(input.welcome);
 return c;
}
function assertResources(config,roles,channels,guildId){
 const availableRoles=new Set(roles.filter(r=>r.id!==guildId&&!r.managed).map(r=>r.id));
 const availableChannels=new Set(channels.filter(c=>[0,5].includes(c.type)).map(c=>c.id));
 const roleIds=[config.welcome?.join?.roleId,config.serviceRoleId,...config.justifications.warningRoles,...Object.values(config.shifts).flatMap(s=>[...s.roleIds,...s.supervisorRoles])].filter(Boolean);
 const channelIds=[...Object.values(config.welcome||{}).flatMap(x=>[x.channelId,x.logChannelId]),config.auditChannelId,config.presenceLogChannelId,config.justifications.reviewChannelId,config.justifications.logChannelId,config.justifications.warningChannelId,...Object.values(config.shifts).map(s=>s.logChannelId)].filter(Boolean);
 if(roleIds.some(id=>!availableRoles.has(id)))throw Error('Há um cargo inválido, gerenciado ou de outro servidor');
 if(channelIds.some(id=>!availableChannels.has(id)))throw Error('Há um canal inválido ou de outro servidor');
}
module.exports={normalize,assertResources,SHIFTS,normalizeWelcome};
