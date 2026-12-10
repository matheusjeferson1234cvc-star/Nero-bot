'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/hierarchy-warnings-logic');
const now=Date.UTC(2026,10,29),roles=['a','b','c'],cards=[];
const add=(id,type,days=7,userId='u')=>L.createCard(cards,{id,userId,actorId:'admin',type,reason:'Regra interna',days},now);
test('verbal registra cartão sem cargo; escrita e grave progridem até três',()=>{
 cards.length=0;cards.push(add('v','verbal'));assert.equal(L.desiredRole(cards,roles,'u',now),null);
 cards.push(add('1','escrita'));assert.equal(L.desiredRole(cards,roles,'u',now),'a');
 cards.push(add('2','grave'));assert.equal(L.desiredRole(cards,roles,'u',now),'b');
 cards.push(add('3','escrita'));assert.equal(L.desiredRole(cards,roles,'u',now),'c');
 assert.throws(()=>add('4','grave'),/três/);assert.equal(add('v2','verbal').type,'verbal');
 assert.equal(L.level(cards,'other',now),0);
});
test('revogação, vencimento e validade indeterminada',()=>{
 cards.length=0;cards.push(add('a','escrita',7),add('b','grave',0));
 assert.equal(L.desiredRole(cards,roles,'u',now),'b');
 assert.equal(L.desiredRole(cards,roles,'u',now+7*86400000),'a');
 cards[1].revokedAt=now+8*86400000;
 assert.equal(L.desiredRole(cards,roles,'u',now+8*86400000),null);
});
test('bloqueia protocolo duplicado e valores inválidos',()=>{
 cards.length=0;cards.push(add('same','verbal'));
 assert.throws(()=>add('same','verbal'),/registrado/);
 assert.throws(()=>add('bad','outro'),/Tipo/);
 assert.throws(()=>add('bad','grave',12),/Validade/);
});

test('painel abre modal diretamente e configurações ficam na engrenagem da hierarquia',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const h=fs.readFileSync(path.join(__dirname,'../src/hierarchy.js'),'utf8');
 const w=fs.readFileSync(path.join(__dirname,'../src/hierarchy-warnings.js'),'utf8');
 assert.match(h.slice(h.indexOf('async function panel(s)'),h.indexOf('function settings(s,g)')),/setCustomId\('hw:apply'\)/);
 assert.match(h.slice(h.indexOf('function settings(s,g)'),h.indexOf('function roleSettings')),/setCustomId\('hw:settings'\)/);
 assert.match(w,/setCustomId\('nh:settings'\)/);
 assert.match(w,/i\.showModal\(modal\(\)\)/);
 assert.match(w,/verbal:'🟡',escrita:'🟠',grave:'🔴'/);
 assert.doesNotMatch(w,/Consultar cartões|hw:find|hw:chooseRevoke/);
});

test('canal de publicação configurável, sem substituir o resumo privado',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const w=fs.readFileSync(path.join(__dirname,'../src/hierarchy-warnings.js'),'utf8');
 assert.match(w,/setCustomId\('hw:publicationChannel'\)/);
 assert.match(w,/s\.publicationChannelId=ch\.id/);
 assert.match(w,/s\.publicationChannelId=null/);
 assert.match(w,/perms\?\.has\(P\.ViewChannel\)&&perms\.has\(P\.SendMessages\)/);
 assert.match(w,/await sendSummary\(t,c,\{privateMessage:true/);
 assert.match(w,/await sendSummary\(ch,c,\{guild:g/);
});

test('cartões Components V2 têm cabeçalhos distintos, seções, avatar e nenhum botão',()=>{
 const {warningCard}=require('../src/hierarchy-warnings');
 const c={id:'123',userId:'123456789012345678',actorId:'234567890123456789',rankId:'345678901234567890',type:'grave',reason:'Regra interna',createdAt:now,expiresAt:now+7*86400000};
 const opts={guild:{name:'Organização RP'},avatar:'https://cdn.discordapp.com/embed/avatars/0.png'};
 for(const privateMessage of [false,true]){
  const payload=warningCard(c,{...opts,privateMessage});
  const json=payload.components[0].toJSON(),serialized=JSON.stringify(json);
  assert.equal(json.accent_color,0xe5484d);
  assert.equal(payload.flags,32768);
  assert.ok(json.components.some(x=>x.type===9));
  assert.ok(json.components.filter(x=>x.type===14).length>=4);
  assert.ok(!json.components.some(x=>x.type===1));
  assert.match(serialized,/ADVERTÊNCIA GRAVE/);
  assert.match(serialized,/ADV-123/);
  assert.equal(serialized.includes('Notificação disciplinar'),privateMessage);
  assert.equal(serialized.includes('comunicado é automático'),privateMessage);
  assert.deepEqual(payload.allowedMentions.parse,[]);
 }
});
