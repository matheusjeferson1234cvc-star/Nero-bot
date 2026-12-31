'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {approvedRoleIds}=require('../src/registration');

const roleA='123456789012345678';
const roleB='223456789012345678';

test('Registro aceita vários cargos de aprovado e remove duplicados',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[roleA,roleB,roleA]}),[roleA,roleB]);
});

test('Registro mantém compatibilidade com a configuração antiga de cargo único',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[],approvedRoleId:roleA}),[roleA]);
 assert.deepEqual(approvedRoleIds({approvedRoleId:roleB}),[roleB]);
});

test('Registro não considera IDs inválidos como cargos de aprovado',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:['invalido',roleA]}),[roleA]);
 assert.deepEqual(approvedRoleIds({approvedRoleIds:['invalido']}),[]);
});

test('Registro retorna lista vazia quando nenhum cargo foi configurado',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[]}),[]);
 assert.deepEqual(approvedRoleIds({}),[]);
});

test('Registre-se abre o formulário e encerra o roteamento mesmo sem retorno do Discord',async t=>{
 const {handle}=require('../src/registration');
 const channelId='323456789012345678';
 const config={registration:{settings:{logChannelId:channelId,approvedRoleIds:[roleB]}}};
 t.mock.method(require('../src/store'),'get',()=>config);
 const everyone={};const bot={permissions:{has:()=>true}};
 const guild={id:roleA,members:{me:bot},roles:{everyone,cache:new Map([[roleB,{id:roleB,editable:true,permissions:{has:()=>false}}]])},channels:{cache:new Map([[channelId,{guildId:roleA,isTextBased:()=>true,send:()=>{},permissionsFor:m=>({has:()=>m!==everyone})}]])}};
 const modals=[];
 const i={
  customId:'nero-reg:apply',guild,user:{id:roleB},
  isChatInputCommand:()=>false,isButton:()=>true,
  async showModal(modal){modals.push(modal.toJSON().custom_id);}
 };
 assert.equal(await handle(i),true);
 assert.deepEqual(modals,['nero-reg:submit']);
 assert.equal(await handle({...i,customId:'outro:botao'}),false);
});

test('Registro fechado responde uma única vez e consome o clique',async t=>{
 const {handle}=require('../src/registration');
 t.mock.method(require('../src/store'),'get',()=>({registration:{settings:{enabled:false}}}));
 const replies=[];
 const i={
  customId:'nero-reg:apply',guild:{id:roleA},user:{id:roleB},
  isChatInputCommand:()=>false,isButton:()=>true,
  async reply(payload){replies.push(payload.content);}
 };
 assert.equal(await handle(i),true);
 assert.equal(replies.length,1);
 assert.match(replies[0],/fechadas/);
});
