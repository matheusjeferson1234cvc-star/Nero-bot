'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {PermissionFlagsBits:P}=require('discord.js');
const cards=require('../src/panel-cards');
const registration=require('../src/registration');
const exams=require('../src/exams');
const store=require('../src/store');
const sharp=require('sharp');
const {render}=require('../src/dm-image');

const person='123456789012345670', staff='123456789012345671';
const record={id:'registration',code:'REG-12',status:'pending',cityName:'Ana Silva',playerId:'23',userId:person,
 whatsapp:'999999999',evidenceUrl:'https://example.org/private.png',submittedAt:Date.now()};
const attempt={id:'attempt',userId:person,status:'pending',answers:['segredo'],exam:{name:'Prova geral',questions:['segredo']},
 reviewer:staff,grade:8,observation:'Texto com & e <sinais>.'};
test('fichas privadas não incluem anexos de registro, telefone ou respostas da prova',()=>{
 const model=cards.registration({...record,status:'rejected',rejectionReason:'ID ilegível'});
 assert.doesNotMatch(JSON.stringify(model),/999999999|private.png/);
 assert.equal(Object.fromEntries(model.fields).Motivo,'ID ilegível');
 assert.doesNotMatch(JSON.stringify(cards.evaluation(attempt)),/segredo/);
});
test('provas canceladas, prazo esgotado e correção têm situações distintas',()=>{
 assert.equal(cards.evaluation({...attempt,status:'cancelled'}).status,'Cancelada');
 assert.equal(cards.evaluation({...attempt,timedOut:true}).status,'Tempo encerrado');
 assert.equal(cards.evaluation({...attempt,status:'rejected'}).tone,'red');
 assert.equal(cards.evaluation({...attempt,status:'approved'}).tone,'green');
});
test('fichas de reunião, recrutamento e advertência geram PNGs com os motivos',async()=>{
 const now=Date.now();
 const models=[
  cards.meeting({when:now,title:'Reunião'},{id:'JST-9',reason:'Motivo pessoal',at:now,status:'pending'}),
  cards.evaluation({...attempt,exam:null,questions:['segredo'],name:'Ana Silva',rpId:'23',status:'approved',observation:'Motivo pessoal'}),
  cards.disciplinary({},{createdAt:now,id:'1',actorId:staff,reason:'Motivo pessoal'},'Advertência verbal')
 ];
 for(const model of models){
  assert.match(JSON.stringify(model),/Motivo pessoal/);
  const png=await render({name:'Ana Silva',guild:'Organização',...model});
  assert.equal((await sharp(png).metadata()).format,'png');
 }
});
function fixture(t){
 const db={registration:{settings:{reviewerRoleIds:['equipe'],logChannelId:'log'},records:{registration:{...record}}}};
 t.mock.method(store,'get',()=>db);
 t.mock.method(store,'save',()=>{});
 const replies=[],sent=[];
 const member={id:person,displayName:'Ana',send:async p=>sent.push(p)};
 const reviewer={id:staff,permissions:{has:p=>p===P.ManageGuild},roles:{cache:new Set(['equipe'])}};
 const guild={id:'guild',name:'Servidor',members:{fetch:async id=>id===person?member:reviewer}};
 const i={guild,user:{id:staff},memberPermissions:reviewer.permissions,
  customId:'nero-reg:reject:registration',isChatInputCommand:()=>false,isButton:()=>false,isModalSubmit:()=>true,
  fields:{getTextInputValue:()=> 'Envie uma foto legível.'},message:{edit:async()=>{}},
  reply:async p=>replies.push(p.content),editReply:async p=>replies.push(p.content),deferReply:async()=>{}};
 return {i,db,member,reviewer,replies,sent};
}
test('revisor autorizado decide uma única vez mesmo com duas interações simultâneas',async t=>{
 const {i,db,replies,sent}=fixture(t);
 await Promise.all([registration.handle(i),registration.handle(i)]);
 assert.equal(db.registration.records.registration.status,'rejected');
 assert.ok(replies.some(s=>s.includes('processamento')));
 assert.equal(sent.length,1);
 assert.match(sent[0].files[0].description,/foto legível/);
 assert.doesNotMatch(sent[0].files[0].description,/999999999|private.png/);
});
test('registro não aceita autoanálise nem permissão revogada depois de abrir o modal',async t=>{
 const {i,db,reviewer,replies,sent}=fixture(t);
 db.registration.records.registration.userId=staff;
 await registration.handle(i);
 db.registration.records.registration.userId=person;
 reviewer.roles.cache.clear();
 await registration.handle(i);
 assert.equal(replies.length,2);
 assert.ok(replies.every(s=>s.includes('permissão')));
 assert.equal(sent.length,0);
 assert.equal(db.registration.records.registration.status,'pending');
});
test('Gerenciar servidor não permite configurar cargos do registro',async t=>{
 const {i,replies}=fixture(t);
 await registration.handle({...i,isButton:()=>true,customId:'nero-reg:settings'});
 assert.match(replies[0],/administradores/);
});
test('registro interrompe a entrega de foto e telefone se o canal se tornou público',async t=>{
 const {i,db,replies}=fixture(t);
 const roleId='123456789012345699';db.registration.settings.approvedRoleIds=[roleId];
 i.guild.members.me={permissions:{has:()=>true}};
 let sent=false;
 i.guild.roles={everyone:{},cache:new Map([[roleId,{id:roleId,editable:true,permissions:{has:()=>false}}]])};
 i.guild.channels={fetch:async()=>({guildId:i.guild.id,isTextBased:()=>true,
  permissionsFor:()=>({has:()=>true}),send:async()=>{sent=true;}})};
 i.fields={getTextInputValue:()=> '123456789',getUploadedFiles:()=>({first:()=>({contentType:'image/png',size:25})})};
 await registration.handle({...i,customId:'nero-reg:submit',reply:async p=>replies.push(p.components?.[0]?.toJSON().components[0].content||p.content)});
 assert.equal(sent,false);
 assert.match(replies[0],/privado/);
});
test('avaliador não pode corrigir a própria prova pelo botão nem pelo modal',async t=>{
 const {i,db,replies}=fixture(t);
 db.examsV1={settings:{reviewRoles:['equipe']},attempts:{attempt}};
 i.member={roles:{cache:new Set(['equipe'])}};
 i.user.id=person;
 for(const action of ['grade','savegrade']){
  await exams.handle({...i,customId:'nx:'+action+':approved:attempt'});
 }
 assert.equal(replies.length,2);
 assert.ok(replies.every(s=>s.includes('própria prova')));
 assert.equal(attempt.status,'pending');
});
test('recrutamento confirma a interação antes da entrega e informa falha de PV sem perder a decisão',async t=>{
 const recruitment=require('../src/recruitment-v2');
 const {i,db}=fixture(t);
 const candidate={id:'candidate',name:'Ana',rpId:'23',userId:person,status:'pending',answers:['sigiloso'],questions:['pergunta']};
 db.recruitmentV2={applications:{candidate},recruiterRoleId:'equipe'};
 const events=[];
 i.guild.client={users:{fetch:async id=>({id,send:async payload=>{
  events.push('dm');
  assert.doesNotMatch(payload.files[0].description,/sigiloso/);
  throw Object.assign(new Error('PV fechado'),{code:50007});
 }})}};
 await recruitment.handle({...i,inGuild:()=>true,guildId:i.guild.id,customId:'recruit:result:reject:candidate',
  member:{roles:{cache:new Set(['equipe'])}},fields:{getTextInputValue:key=>key==='grade'?'4':'Observação'},
  deferReply:async()=>events.push('defer'),editReply:async p=>events.push(p.content)});
 assert.deepEqual(events.slice(0,2),['defer','dm']);
 assert.equal(candidate.status,'rejected');
 assert.equal(candidate.dmError,'50007');
 assert.match(events[2],/Não foi possível confirmar/);
});
