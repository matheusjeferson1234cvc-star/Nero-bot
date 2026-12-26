'use strict';
const core=require('./core');
const schema=require('./bot-config-schema');
function apply(g,raw,revision){
 if(!raw)return {changed:false,applied:false};
 const newRevision=Number.isInteger(revision)&&revision>=0?revision:0;
 // Não reaplicar um snapshot antigo na mesma revisão: isso desfazia alterações
 // feitas diretamente nos painéis do Discord antes da próxima sincronização.
 if(Number.isInteger(g.siteConfigRevision)&&newRevision<=g.siteConfigRevision)return {changed:false,applied:false};
 const current=schema.normalize(g.settings);
 // Uma configuração antiga do site não deve desfazer logs criados no bot
 // até que uma edição mais recente seja feita no site.
 const keepLogs=Number.isInteger(g.logsProvisionedRevision)&&(!Number.isInteger(revision)||revision<=g.logsProvisionedRevision);
 const source=keepLogs?{...raw,auditChannelId:current.auditChannelId,presenceLogChannelId:current.presenceLogChannelId,
  shifts:Object.fromEntries(schema.SHIFTS.map(k=>[k,{...(raw.shifts?.[k]||current.shifts[k]),logChannelId:current.shifts[k].logChannelId}]))}:raw;
 // Sites antigos ainda não enviam os campos de presença: preservar a escolha feita no Discord.
 const keepWelcome=Number.isInteger(g.welcomeEditedRevision)&&(!Number.isInteger(revision)||revision<=g.welcomeEditedRevision);
 if(!keepWelcome)delete g.welcomeEditedRevision;
 const incomingWelcome=source.welcome;
 const mergedWelcome=keepWelcome||!incomingWelcome?current.welcome:{...incomingWelcome,join:{...incomingWelcome.join,roleId:incomingWelcome.join?.roleId===undefined?current.welcome.join.roleId:incomingWelcome.join.roleId}};
 const mergedSource={
  ...current,...source,
  notifications:{...current.notifications,...(source.notifications||{})},
  shifts:Object.fromEntries(schema.SHIFTS.map(k=>[k,{...current.shifts[k],...(source.shifts?.[k]||{})}])),
  justifications:{...current.justifications,...(source.justifications||{}),panelVisual:{...current.justifications.panelVisual,...(source.justifications?.panelVisual||{})}},
  panel:{...current.panel,...(source.panel||{})},
  welcome:{...current.welcome,...(source.welcome||{}),join:{...current.welcome.join,...(source.welcome?.join||{})},leave:{...current.welcome.leave,...(source.welcome?.leave||{})}}
 };
 const legacyHours=Number.isInteger(source.requiredHours)?source.requiredHours:null;
 const incomingMinutes=source.mandatoryMinutes===undefined?(legacyHours===null?current.mandatoryMinutes:legacyHours*60):source.mandatoryMinutes;
 const incomingPresence=source.presenceLogChannelId===undefined?(source.presenceChannelId===undefined?current.presenceLogChannelId:source.presenceChannelId):source.presenceLogChannelId;
 const cfg=schema.normalize({...mergedSource,welcome:mergedWelcome,mandatoryMinutes:incomingMinutes,presenceLogChannelId:incomingPresence,
  presenceReportsEnabled:source.presenceReportsEnabled===undefined?current.presenceReportsEnabled:source.presenceReportsEnabled});
 const changed=JSON.stringify(cfg)!==JSON.stringify(current);
 if(changed){
  const prev=g.settings;
  const wasWarning=prev.justifications.autoWarnings;
  g.settings={...prev,...cfg,shifts:Object.fromEntries(schema.SHIFTS.map(k=>[k,{...prev.shifts[k],...cfg.shifts[k]}])),
   justifications:{...prev.justifications,...cfg.justifications},panel:{...prev.panel,...cfg.panel},notifications:{...prev.notifications,...cfg.notifications}};
  if(wasWarning!==cfg.justifications.autoWarnings){const runtime=require('./attendance-runtime');runtime.setupWarning(g,cfg.justifications.autoWarnings);}
 }
 const applied=g.siteConfigRevision!==newRevision;
 g.siteConfigRevision=newRevision;
 return {changed,applied};
}
module.exports={apply};
