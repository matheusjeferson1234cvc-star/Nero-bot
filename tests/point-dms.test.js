'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../src/core');
const ui=require('../src/ui');
const store=require('../src/store');
const tickets=require('../src/nero-modules');
const {receiptModel,inviteModel,outcomeModel,justificationModel}=require('../src/point-dms');
const {sendDM}=require('../src/private-message');
const guild={id:'987654321012345678',name:'Central',ownerId:'owner'};

test('convites de equipe preservam os quatro IDs e restringem o aceite ao convidado',async()=>{
 const g=core.defaultGuild();
 const card=core.createCard(g,{leaderId:'leader',shift:'noite',name:'Equipe Azul',invitees:['u']});
 assert.throws(()=>core.respondInvite(card,'other',true));
 for(const [kind,prefix] of [['initial','dm'],['join','dj']]){
  const user={id:'u',send:async payload=>payload};
  const model=inviteModel(card,guild,kind==='join');
  const sent=await sendDM(user,guild,ui.inviteDM(card,guild.id,user.id,kind),model);
  assert.deepEqual(sent.components[0].toJSON().components.map(b=>b.custom_id),['yes','no'].map(action=>[prefix,action,guild.id,card.id].join(':')));
  assert.match(sent.files[0].description,kind==='join'?/Após seu aceite/:/Quando todos aceitarem/);
 }
});
test('comprovante considera só o período do integrante, desconta pausas e preserva turno',()=>{
 const g=core.defaultGuild();
 const start=Date.UTC(2026,10,21,21);
 const card=core.createCard(g,{leaderId:'a',invitees:['b'],name:'Equipe Azul',shift:'noite',now:start});
 core.respondInvite(card,'b',true,start);
 core.launch(card,start);
 core.inviteJoin(g,card,'c','a',{type:'normal',originShift:'noite'},start);
 core.respondJoin(g,card,'c',true,start+60000);
 core.pause(card,'a',start+120000);
 core.resume(card,'a',start+180000);
 core.finish(card,'a',start+240000);
 const fields=Object.fromEntries(receiptModel(card,card.members[2]).fields);
 assert.equal(fields['Horas válidas'],'0h 02m');
 assert.match(fields.Entrada,/18:01/);
 assert.equal(fields.Turno,'Noite');
});
test('resultado do convite diferencia espera, aceite, recusa e expiração',()=>{
 for(const [msg,tone] of [['✅ Aceito. Aguardando','amber'],['✅ Equipe **Orion** iniciou','green'],['❌ Convite recusado.','red'],['Convite expirado ou indisponível.','amber']]){
  const model=outcomeModel('BP-1',msg);
  assert.equal(model.tone,tone);
  assert.ok(!model.fields[1][1].includes('**'));
 }
});
test('justificativa mostra só dias de serviço e identifica o avaliador somente após a decisão',()=>{
 for(const [status,tone] of [['pending','amber'],['approved','green'],['rejected','red']]){
  const model=justificationModel({status,id:'JST-1',dates:['2026-12-19','2026-12-21'],reason:'Ausência',shift:'noite',reviewerId:'123'},guild);
  const fields=Object.fromEntries(model.fields);
  assert.equal(fields['Dias de serviço'],'2');
  assert.equal(fields['Analisada por'],status==='pending'?undefined:'123');
  assert.equal(model.tone,tone);
 }
});
function ticketFixture(ctx,closed){
 const ticket={id:'abc',owner:'requester',roleIds:['staff'],channelId:'channel',closed};
 const m={tickets:{abc:ticket},panels:{support:{responsibleRoleIds:['manager']}},audit:[]};
 ctx.mock.method(store,'get',()=>({neroModules:m}));
 ctx.mock.method(store,'save',()=>{});
 return ticket;
}
test('somente o solicitante pode avaliar o atendimento encerrado, uma única vez',async ctx=>{
 const ticket=ticketFixture(ctx,true);
 const replies=[],updates=[];
 const rate=(id,n)=>tickets.handleRating({
  customId:'nrate:'+guild.id+':abc:'+n,user:{id},inGuild:()=>false,guildId:null,
  client:{guilds:{cache:new Map([[guild.id,guild]])}},deferUpdate:async()=>{},
  reply:async p=>replies.push(p),followUp:async p=>replies.push(p),editReply:async p=>updates.push(p)
 });
 await rate('stranger',4);
 await rate(ticket.owner,6);
 assert.equal(ticket.rating,undefined);
 await Promise.all([rate(ticket.owner,5),rate(ticket.owner,1)]);
 assert.equal(ticket.rating,5);
 assert.equal(replies.length,3);
 assert.equal(updates.length,1);
 assert.deepEqual(updates[0].components,[]);
 assert.deepEqual(updates[0].attachments,[]);
 assert.match(updates[0].files[0].description,/5 de 5/);
});
test('atendimento impede reivindicação sem cargo e a troca de responsável em dois cliques simultâneos',async ctx=>{
 const ticket=ticketFixture(ctx,false);
 const claim=async id=>{
  const roles=new Set(id==='stranger'?[]:[id==='first'?'staff':'manager']);
  const messages=[];
  await tickets.handle({customId:'n41:claim:abc',client:{user:{id:'bot'}},isChatInputCommand:()=>false,user:{id},guildId:guild.id,channelId:'channel',
   guild:{...guild,members:{fetch:async()=>({roles:{cache:roles}})}},
   async deferReply(){this.deferred=true;},reply:async p=>messages.push(p),editReply:async p=>messages.push(p),followUp:async p=>messages.push(p)});
  return messages[0].content;
 };
 assert.match(await claim('stranger'),/autorizados/);
 assert.equal(ticket.assignee,undefined);
 const messages=await Promise.all([claim('first'),claim('second')]);
 assert.equal(messages.filter(s=>s.includes('Atendimento atualizado')).length,1);
 assert.equal(ticket.assignee,'first');
});
test('o cargo de serviço não pode dar privilégios administrativos ao entrar no ponto',async()=>{
 const {checkServiceRole}=require('../src/service-role');
 const {PermissionFlagsBits:P}=require('discord.js');
 const role={id:'service',editable:true,managed:false,permissions:new Set()};
 const server={...guild,roles:{fetch:async()=>role}};
 await checkServiceRole(server,role.id);
 for(const permission of [P.Administrator,P.ManageRoles,P.ManageGuild]){
  role.permissions=new Set([permission]);
  await assert.rejects(checkServiceRole(server,role.id),/Administrador/);
 }
 role.permissions.clear();
 role.editable=false;
 await assert.rejects(checkServiceRole(server,role.id),/abaixo/);
});
