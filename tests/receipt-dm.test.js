'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../src/core');
const {sendReceiptDM}=require('../src/receipt-dm');
const silent={warn(){}};
function fixture(){const now=Date.now();const g=core.defaultGuild(),card=core.createSoloCard(g,{shift:'noite',leaderId:'123',now:now-60000});core.finish(card,'123',now);return {card,member:card.members[0]};}
test('PV envia PNG e o link da Central de Horas mesmo com opção de imagem legada desligada',async()=>{
 const {card,member}=fixture(),sent=[],user={id:'123',async send(o){sent.push(o);return {attachments:new Map([['1',o.files[0]]])}}};
 const result=await sendReceiptDM({user,card,member,notifications:{pointDm:true,receiptImage:false},logger:silent});
 assert.equal(result.sent,true);assert.equal(result.mode,'image');assert.equal(sent.length,1);
 assert.equal(sent[0].files[0].attachment.subarray(1,4).toString(),'PNG');
 assert.match(sent[0].files[0].description,/Horas válidas — 0h 01m/);
 assert.equal(sent[0].components[0].toJSON().components[0].style,5);
 assert.equal(sent[0].components[0].toJSON().components[0].url,'https://nero.discloud.dev/');
});
test('imagem recusada pelo Discord mantém comprovante e link em texto',async()=>{
 const {card,member}=fixture(),sent=[],user={id:'123',async send(o){
  sent.push(o);if(o.files)throw Object.assign(Error('Arquivo grande'),{code:40005});
 }};
 const result=await sendReceiptDM({user,card,member,logger:silent});
 assert.equal(result.mode,'text');
 assert.equal(sent.length,2);
 assert.match(sent[1].embeds[0].data.title,/comprovante/);
 assert.equal(sent[1].components[0].toJSON().components[0].style,5);
 assert.equal(sent[1].components[0].toJSON().components[0].url,'https://nero.discloud.dev/');
});
test('ponto com PV desativado não envia mensagem',async()=>{
 const {card,member}=fixture(),sent=[],user={id:'123',async send(o){sent.push(o)}};
 const result=await sendReceiptDM({user,card,member,notifications:{pointDm:false},logger:silent});
 assert.equal(result.mode,'disabled');assert.equal(sent.length,0);
});
test('PV bloqueado não trava o encerramento do cartão',async()=>{
 const {card,member}=fixture(),user={id:'123',async send(){throw Object.assign(new Error('PV bloqueado'),{code:50007})}};
 const result=await sendReceiptDM({user,card,member,logger:silent});
 assert.equal(result.sent,false);assert.equal(result.mode,'dm-blocked');assert.equal(card.status,'ended');
});
test('outro erro de envio é reportado sem enviar imagens alternativas',async()=>{
 const {card,member}=fixture(),calls=[],user={id:'123',async send(o){calls.push(o);throw Error('Falha temporária')}};
 const result=await sendReceiptDM({user,card,member,logger:silent});
 assert.equal(result.sent,false);assert.equal(result.mode,'failed');assert.equal(calls.length,1);assert.equal(calls[0].files.length,1);
});
