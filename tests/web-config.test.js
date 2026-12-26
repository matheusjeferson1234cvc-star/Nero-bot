'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../src/core');const web=require('../src/web-config');
const schema=require('../src/bot-config-schema');
test('aplica horários, cargos e canal do site sem perder os IDs dos painéis publicados',()=>{
 const g=core.defaultGuild();g.settings.panel.published={channelId:'111111111111111111',messageId:'222222222222222222'};
 g.settings.justifications.panel={channelId:'333333333333333333',messageId:'444444444444444444'};
 const incoming=schema.normalize(g.settings);incoming.pointMode='individual';incoming.shifts.noite.roleIds=['555555555555555555'];incoming.shifts.noite.start='20:00';incoming.panel.title='NOVA CENTRAL';
 const first=web.apply(g,incoming,1);assert.equal(first.changed,true);assert.equal(first.applied,true);
 assert.equal(g.settings.pointMode,'individual');assert.deepEqual(g.settings.shifts.noite.roleIds,['555555555555555555']);assert.equal(g.settings.shifts.noite.start,'20:00');
 assert.equal(g.settings.panel.title,'NOVA CENTRAL');assert.equal(g.settings.panel.published.messageId,'222222222222222222');
 assert.equal(g.settings.justifications.panel.messageId,'444444444444444444');assert.equal(g.siteConfigRevision,1);
 const second=web.apply(g,incoming,1);assert.equal(second.changed,false);assert.equal(second.applied,false);
});
test('não aplica payload inválido que poderia corromper os cargos',()=>{
 const g=core.defaultGuild(),before=JSON.stringify(g.settings);
 assert.throws(()=>web.apply(g,{pointMode:'unknown'},1));assert.equal(JSON.stringify(g.settings),before);
});

test('site antigo sem meta não apaga meta obrigatória alterada pelo Discord',()=>{
 const x=core.defaultGuild();
 x.settings.mandatoryMinutes=180;
 const old=schema.normalize(x.settings);
 delete old.mandatoryMinutes;
 const res=web.apply(x,old,1);
 assert.equal(x.settings.mandatoryMinutes,180);
 assert.equal(res.changed,false);
});

test('advertências antigas são migradas para fluxo manual e removidas da configuração de justificativas',()=>{
 const g=core.defaultGuild();
 g.settings.justifications.warningChannelId='111111111111111111';
 g.settings.justifications.warningRoles=['222222222222222222','333333333333333333','444444444444444444'];
 g.settings.justifications.autoWarnings=true;
 core.padGuild(g);
 assert.equal(g.settings.justifications.autoWarnings,false);
 const normalized=schema.normalize(g.settings);
 assert.equal(normalized.justifications.autoWarnings,false);
 assert.equal(normalized.justifications.warningChannelId,null);
 assert.deepEqual(normalized.justifications.warningRoles,[null,null,null]);
});

test('configuração parcial de justificativas pelo site preserva os demais ajustes do servidor',()=>{
 const g=core.defaultGuild();
 g.settings.serviceRoleId='111111111111111111';
 g.settings.shifts.noite.roleIds=['222222222222222222'];
 g.settings.panel.title='Painel original';
 const before={serviceRoleId:g.settings.serviceRoleId,roles:[...g.settings.shifts.noite.roleIds],panel:g.settings.panel.title};
 const result=web.apply(g,{justifications:{reviewChannelId:'333333333333333333',logChannelId:'444444444444444444',panelVisual:{title:'Justificativa do servidor',description:'Envie sua justificativa.',customGif:null}}},2);
 assert.equal(result.changed,true);
 assert.equal(g.settings.justifications.reviewChannelId,'333333333333333333');
 assert.equal(g.settings.justifications.logChannelId,'444444444444444444');
 assert.equal(g.settings.justifications.panelVisual.title,'Justificativa do servidor');
 assert.equal(g.settings.serviceRoleId,before.serviceRoleId);
 assert.deepEqual(g.settings.shifts.noite.roleIds,before.roles);
 assert.equal(g.settings.panel.title,before.panel);
});

test('converte horas do contrato do site em minutos obrigatórios no bot',()=>{
 const g=core.defaultGuild();
 const incoming=schema.normalize(g.settings);
 delete incoming.mandatoryMinutes;
 incoming.requiredHours=3;
 const result=web.apply(g,incoming,3);
 assert.equal(result.applied,true);
 assert.equal(g.settings.mandatoryMinutes,180);
});
test('aceita o nome antigo presenceChannelId para o canal de relatórios',()=>{
 const g=core.defaultGuild();
 const incoming=schema.normalize(g.settings);
 incoming.presenceChannelId='555555555555555555';
 const result=web.apply(g,incoming,4);
 assert.equal(result.changed,true);
 assert.equal(g.settings.presenceLogChannelId,'555555555555555555');
});

test('preserva alterações feitas no Discord enquanto a revisão do site não muda',()=>{
 const g=core.defaultGuild();
 const incoming=schema.normalize(g.settings);
 incoming.shifts.noite.start='19:00';
 assert.equal(web.apply(g,incoming,7).applied,true);
 g.settings.shifts.noite.start='22:00'; // edição local feita no painel do Discord
 const sameRevision=web.apply(g,incoming,7);
 assert.equal(sameRevision.changed,false);
 assert.equal(sameRevision.applied,false);
 assert.equal(g.settings.shifts.noite.start,'22:00');
 const newer={...incoming,shifts:{...incoming.shifts,noite:{...incoming.shifts.noite,start:'20:00'}}};
 const newerRevision=web.apply(g,newer,8);
 assert.equal(newerRevision.applied,true);
 assert.equal(g.settings.shifts.noite.start,'20:00');
});
