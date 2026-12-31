'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
// Isolar antes de importar os módulos que carregam o banco.
const fs=require('node:fs');
const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'nero-recruitment-'));
process.env.DATA_DIR=dir;
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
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

test('editor Components V2 permite selecionar, editar, remover e reordenar perguntas',()=>{
 const guildId='765432109876543210',cfg=recruitment.state(guildId);
 const list=recruitment.questionsView(cfg,0);
 const listJson=JSON.stringify(list.components[0].toJSON());
 assert.match(listJson,/recruit:qselect:0/);
 const actions=recruitment.questionActionsView(cfg,2);
 const actionsJson=JSON.stringify(actions.components[0].toJSON());
 assert.match(actionsJson,/recruit:qedit:2/);
 assert.match(actionsJson,/recruit:qremove:2/);
 assert.match(actionsJson,/recruit:qup:2/);
 assert.match(actionsJson,/recruit:qdown:2/);
});

test('modal de banner aceita anexo e painel público usa a imagem configurada',()=>{
 const modal=recruitment.bannerModal().toJSON();
 assert.match(JSON.stringify(modal),/bannerFile/);
 const cfg=recruitment.state('765432109876543210');
 cfg.bannerUrl='https://cdn.discordapp.com/attachments/123456789012345678/123456789012345678/banner.png';
 const payload=recruitment.publicPanel(cfg,{name:'Servidor',iconURL:()=>null});
 const raw=JSON.stringify(payload.components[0].toJSON());
 assert.match(raw,/banner\.png/);
 assert.equal(payload.files,undefined);
});
test('recrutador com Gerenciar Servidor não configura cargos', async()=>{
 const guildId='123456789012345678',s=recruitment.state(guildId);
 s.recruiterRoleId='staff';
 const before=structuredClone(s.approvedRoleIds);
 let response;
 const interaction={guildId,customId:'recruit:pick:approved',inGuild:()=>true,
  isButton:()=>false,isModalSubmit:()=>false,isAnySelectMenu:()=>true,isChatInputCommand:()=>false,isChannelSelectMenu:()=>false,isRoleSelectMenu:()=>true,
  memberPermissions:{has:p=>p===require('discord.js').PermissionFlagsBits.ManageGuild},
  member:{roles:{cache:new Set(['staff'])}},values:['other'],reply:async x=>{response=x}};
 await recruitment.handle(interaction);
 assert.match(response.content,/restrito/);
 assert.deepEqual(s.approvedRoleIds,before);
});
