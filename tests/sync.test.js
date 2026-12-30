'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {quickPanelType}=require('../src/panel-routing');
const {syncGuildCommands}=require('../src/sync-commands');
const {commands}=require('../src/commands');
const {forGuild}=require('../src/official-status-logic');

test('atalhos apontam para os painéis corretos e alias funciona',()=>{
 assert.equal(quickPanelType('painelbateponto'),'plantao');
 assert.equal(quickPanelType('painelregistro'),'registro');
 assert.equal(quickPanelType('painelrecrutamento'),'recrutamento');
 assert.equal(quickPanelType('penielrecrutamento'),'recrutamento');
 assert.equal(quickPanelType('gestão'),'gestao');
 assert.equal(quickPanelType('config'),null);
});
test('o sincronizador substitui comandos do aplicativo em cada servidor',async()=>{
 let sent;
 const logger={log(){},error(){}};
 const guild={name:'Teste',id:'1234',commands:{set:async definitions=>{sent=definitions;return {size:definitions.length};}}};
 assert.equal(await syncGuildCommands(guild,undefined,logger),true);
 assert.deepEqual(sent,forGuild(guild.id,commands));
 assert.ok(sent.some(c=>c.name==='painelbateponto'));
});
test('falha de API retorna false e gera log, sem derrubar o bot',async()=>{
 let logged=false;
 const guild={name:'Teste',id:'5678',commands:{set:async()=>{throw new Error('sem permissões');}}};
 assert.equal(await syncGuildCommands(guild,undefined,{log(){},error(){logged=true;}}),false);
 assert.equal(logged,true);
});
test('falha em lote recupera lock e unlock sem alterar permissões',async()=>{
 const saved=[];
 const guild={id:'1234',commands:{
  set:async()=>{throw Error('indisponível');},
  fetch:async()=>[{id:'old',name:'lock',type:1}],
  edit:async(id,c)=>{assert.equal(id,'old');saved.push(c);},
  create:async c=>saved.push(c)
 }};
 assert.equal(await syncGuildCommands(guild,commands,{log(){},warn(){},error(){}}),false);
 assert.deepEqual(saved.map(x=>[x.name,x.default_member_permissions]),[['lock','16'],['unlock','16']]);
});
