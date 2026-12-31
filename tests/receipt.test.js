'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const core=require('../src/core');
const receipt=require('../src/receipt-time');
const {receiptModel}=require('../src/point-dms');
const {render}=require('../src/dm-image');
function fixture(){
 const g=core.defaultGuild();
 const c=core.createSoloCard(g,{shift:'noite',leaderId:'111111111111111111',now:1794103200000});
 core.pause(c,c.leaderId,1794105000000); // 30 min
 core.resume(c,c.leaderId,1794105600000); // pause 10 min
 core.finish(c,c.leaderId,1794107400000); // 30 min
 return {card:c,member:c.members[0]};
}
test('comprovante atual usa horas válidas, pausas e horários da equipe',()=>{
 const {card,member}=fixture();
 const model=receiptModel(card,member,'America/Sao_Paulo');
 const fields=Object.fromEntries(model.fields);
 assert.equal(model.status,'Encerrado');
 assert.equal(fields['Pausas da equipe'],'1');
 assert.equal(fields['Horas válidas'],core.format(3600000));
 assert.ok(fields.Entrada.includes('07/11/2026'));
 assert.notEqual(fields.Entrada,fields['Saída']);
});
test('quem entrou mais tarde usa o próprio início e não o início da equipe',()=>{
 const {card,member}=fixture();
 card.startedAt=1000;member.joinedAt=2000;
 const times=receipt.recordedTimes(card,member);
 assert.equal(times.start,2000);
 assert.equal(times.end,1794107400000);
});
test('o comprovante real gera PNG mesmo sem avatar',async()=>{
 const {card,member}=fixture();
 const buffer=await render({...receiptModel(card,member),name:'João',guild:'Teste'});
 assert.equal((await sharp(buffer).metadata()).format,'png');
});
test('avatar do Discord é incorporado ao comprovante',async t=>{
 const {card,member}=fixture();
 const model={...receiptModel(card,member),name:'João',guild:'Teste'};
 const png=await sharp({create:{width:10,height:10,channels:4,background:'#0099ff'}}).png().toBuffer();
 t.mock.method(global,'fetch',async()=>new Response(png,{headers:{'content-type':'image/png'}}));
 const plain=await render(model);
 const withAvatar=await render({...model,avatar:'https://cdn.discordapp.com/avatars/123/test.png'});
 assert.equal((await sharp(withAvatar).metadata()).format,'png');
 assert.equal(plain.equals(withAvatar),false);
});
