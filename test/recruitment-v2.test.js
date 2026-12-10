'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('../src/store');
const recruitment=require('../src/recruitment-v2');
test('recrutamento V2 inicia com vinte perguntas editáveis e limite de trinta',()=>{
 const guildId='987654321098765432',s=recruitment.state(guildId);
 assert.equal(s.open,true);assert.equal(s.requireImage,true);assert.equal(s.questions.length,20);assert.equal(recruitment.QUESTIONS.length,20);assert.equal(recruitment.MAX_QUESTIONS,30);
 assert.equal(s.categoryId,null);assert.equal(s.reportChannelId,null);assert.equal(s.announcementChannelId,null);
});
test('formulário inicial pede nome RP, ID RP e imagem fictícia sem documentos reais',()=>{
 const modal=recruitment.candidateModal({requireImage:true}).toJSON(),raw=JSON.stringify(modal);
 assert.match(raw,/rpName/);assert.match(raw,/rpId/);assert.match(raw,/rpImage/);assert.match(raw,/Não envie documentos ou dados pessoais reais/);
 assert.match(raw,/"required":true/);assert.match(raw,/"min_values":1/);
});
test('imagem do personagem pode ser opcional quando a configuração permitir',()=>{
 const modal=recruitment.candidateModal({requireImage:false}).toJSON(),raw=JSON.stringify(modal);
 assert.match(raw,/rpImage/);assert.match(raw,/Imagem do personagem RP \(opcional\)/);assert.match(raw,/"required":false/);
});
test('painel público usa botões internos do Discord para iniciar e configurar',()=>{
 const s=recruitment.state('876543210987654321'),payload=recruitment.publicPanel(s,{name:'Servidor de RP',iconURL:()=>null});
 const raw=JSON.stringify(payload.components[0].toJSON());
 assert.match(raw,/recruit:apply/);assert.match(raw,/recruit:settings/);assert.equal(payload.flags,1<<15);assert.ok(payload.files?.length);
 assert.doesNotMatch(raw,/vercel\.app|nero-recrutamento/);
});
