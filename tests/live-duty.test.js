'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../src/core');
const attendance=require('../src/attendance');

const minute=60_000;
const t=Date.parse('2026-12-21T18:00:00-03:00');
const tz='America/Sao_Paulo';
function solo(g,leaderId,now=t){
 return core.createSoloCard(g,{leaderId,shift:'noite',now});
}
function team(g){
 const card=core.createCard(g,{name:'Orion',leaderId:'a',invitees:['b'],shift:'noite',now:t});
 core.respondInvite(card,'b',true,t);
 return core.launch(card,t);
}

test('ponto individual impede entrada simultânea em outra equipe e libera a vaga ao encerrar',()=>{
 const g=core.defaultGuild(),card=solo(g,'a');
 assert.throws(()=>solo(g,'a',t+minute),/ponto|convite/);
 assert.throws(()=>core.createCard(g,{name:'Equipe',leaderId:'b',invitees:['a'],shift:'noite',now:t+minute}),/convite/);
 assert.equal(core.list(g).length,1);
 core.finish(card,'a',t+2*minute);
 assert.notEqual(solo(g,'a',t+3*minute).id,card.id);
});

test('restauração de um ponto pausado preserva equipe, ficha, cargo original e total sem duplicar retornos',()=>{
 const g=core.defaultGuild();
 g.settings.serviceRoleId='anterior';
 g.registration={records:{ficha:{status:'pending'}}};
 const card=team(g);
 assert.throws(()=>core.resume(card,'a',t+minute),/pausado/);
 core.pause(card,'a',t+30*minute);
 assert.throws(()=>core.pause(card,'a',t+31*minute),/ativo/);
 g.settings.serviceRoleId='novo';
 const restored=core.padGuild(JSON.parse(JSON.stringify(g)));
 const paused=core.busy(restored,'b',t+55*minute);
 assert.equal(paused.id,card.id);
 assert.equal(paused.serviceRoleId,'anterior');
 assert.equal(restored.registration.records.ficha.status,'pending');
 core.resume(paused,'a',t+60*minute);
 assert.throws(()=>core.resume(paused,'a',t+61*minute),/pausado/);
 core.finish(paused,'a',t+90*minute);
 assert.equal(core.hoursForUser(restored,'b').total,60*minute);
 assert.equal(solo(restored,'a',t+100*minute).serviceRoleId,'novo');
});

test('ranking e presença somam cartões válidos do mesmo servidor e mantêm histórico após cancelamento',()=>{
 const g=core.defaultGuild(),other=core.defaultGuild();
 const group=team(g);
 core.finish(group,'a',t+90*minute);
 core.finish(solo(g,'a',t+100*minute),'a',t+130*minute);
 core.finish(solo(other,'a'),'a',t+15*minute);
 const evaluate=userId=>attendance.record(g,{date:'2026-12-21',shift:'noite',userId,tz},t+140*minute);
 assert.deepEqual(evaluate('a'),{status:'cumpriu',minutes:120});
 assert.deepEqual(evaluate('b'),{status:'incompleta',minutes:90});
 assert.deepEqual(core.ranking(g).map(x=>[x.userId,x.total]),[['a',120*minute],['b',90*minute]]);
 const decision={actor:'supervisor',reason:'Registro duplicado',now:t+150*minute};
 core.cancelHours(group,['a'],decision);
 assert.throws(()=>core.cancelHours(group,['a'],decision),/canceladas/);
 assert.deepEqual(evaluate('a'),{status:'incompleta',minutes:30});
 assert.deepEqual(core.ranking(g).map(x=>[x.userId,x.total]),[['b',90*minute],['a',30*minute]]);
 assert.equal(core.list(g).length,2);
 assert.equal(group.history.at(-1).actor,'supervisor');
 assert.equal(group.history.at(-1).affected[0].ms,90*minute);
 assert.equal(core.hoursForUser(other,'a').total,15*minute);
});

test('presença distribui o período na virada do dia com pausa e mantém o total individual',()=>{
 const g=core.defaultGuild(),start=Date.parse('2026-12-21T23:30:00-03:00');
 const card=solo(g,'a',start);
 core.pause(card,'a',start+20*minute);
 core.resume(card,'a',start+40*minute);
 core.finish(card,'a',start+90*minute);
 assert.equal(attendance.workedMinutes(g,'a','2026-12-21',tz),20);
 assert.equal(attendance.workedMinutes(g,'a','2026-12-22',tz),50);
 assert.equal(core.hoursForUser(g,'a').total,70*minute);
});

test('escala diária ignora bots e não duplica quem tem cargos em mais de um turno',()=>{
 const g=core.defaultGuild();
 g.settings.shifts.tarde.roleIds=['tarde'];
 g.settings.shifts.noite.roleIds=['noite'];
 const member=(id,roles,bot=false)=>({id,user:{bot},roles:{cache:new Set(roles)}});
 assert.equal(attendance.rosterSnapshot(g,[
  member('a',['tarde','noite']),member('b',['noite']),member('c',['tarde'],true),member('d',[])
 ],t),true);
 assert.equal(attendance.rosterSnapshot(g,[],t+minute),false);
 const {shifts}=g.attendance.rosters['2026-12-21'];
 assert.deepEqual(Object.values(shifts).flat().sort(),['a','b']);
 assert.ok(shifts.noite.includes('b'));
});
