'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {normalizeWelcome}=require('../src/bot-config-schema');
const {render,command}=require('../src/welcome');
test('entradas e saídas desativadas por padrão',()=>{const x=normalizeWelcome();assert.equal(x.join.enabled,false);assert.equal(x.leave.enabled,false);assert.throws(()=>normalizeWelcome({join:{enabled:true}}));});
test('mensagem personalizada e menções externas neutralizadas',()=>{const m={id:'123456789012345678',user:{username:'@everyone'},guild:{name:'Nero',memberCount:8}};assert.equal(render('{membro} {servidor} {total}',m,'join'),'<@123456789012345678> Nero 8');assert.equal(render('{nome}',m,'leave'),'@\u200beveryone');assert.equal(command.toJSON().name,'boasvindas');});

test('entrada e saída incluem menção, nome e total em texto',async()=>{
 const {messagePayload}=require('../src/welcome');
 const member={id:'123456789012345678',user:{username:'teste',globalName:'João'},guild:{name:'Nero',memberCount:72}};
 const cfg={title:'Até logo!',message:'{nome} saiu de {servidor}',color:'#dc2626',banner:false,avatar:false};
 const out=await messagePayload(member,'leave',cfg);
 const body=JSON.stringify(out.components[0].toJSON());assert.ok(body.includes('<@'+member.id+'>'));assert.deepEqual(out.allowedMentions.users,[member.id]);assert.ok(body.includes('João'));assert.ok(body.includes('72'));assert.equal(out.content,undefined);assert.equal(out.embeds,undefined);assert.equal(out.flags,32768);assert.equal(render('{membro}',member,'leave'),'<@'+member.id+'>');
 const preview=await messagePayload(member,'join',cfg,true);assert.deepEqual(preview.allowedMentions.users,[]);
});
test('entrada e saída usam os GIFs atuais e respeitam o banner personalizado',async()=>{
 const {messagePayload}=require('../src/welcome');
 const member={id:'123',user:{username:'João'},guild:{name:'Nero',memberCount:72}};
 for(const [kind,key] of [['join','boas-vindas'],['leave','saida']]){
  const cfg={banner:true,message:'{nome} • {total}'};
  const payload=await messagePayload(member,kind,cfg);
  assert.equal(payload.files.length,1);
  assert.equal(payload.files[0].name,'nero-'+key+'.gif');
  assert.ok(JSON.stringify(payload.components).includes('attachment://'+payload.files[0].name));
  cfg.gif='https://example.org/custom.gif';
  const custom=await messagePayload(member,kind,cfg);
  assert.equal(custom.files.length,0);
  assert.ok(JSON.stringify(custom.components).includes(cfg.gif));
 }
});

test('configura rastreamento de convites e agradecimento de boost por servidor',()=>{const cfg=normalizeWelcome({invites:{enabled:true,logChannelId:'123456789012345678'},boost:{enabled:true,channelId:'123456789012345679',logChannelId:'123456789012345680'}});assert.equal(cfg.invites.enabled,true);assert.equal(cfg.boost.enabled,true);assert.equal(cfg.boost.channelId,'123456789012345679');assert.throws(()=>normalizeWelcome({boost:{enabled:true}}));assert.throws(()=>normalizeWelcome({invites:{enabled:true}}));});

test('renderiza variáveis de convite e boost',()=>{const member={id:'123456789012345678',user:{username:'teste'},guild:{name:'Nero',memberCount:10,premiumSubscriptionCount:4}};assert.equal(render('{convidador} {codigo} {usos} {boosts}',member,'join',{convidador:'Matheus',codigo:'abc123',usos:8,boosts:4}),'Matheus abc123 8 4');});

test('cargo automático de entrada não concede gestão de cargos ou do servidor',async t=>{
 const store=require('../src/store'),{grantJoinRole}=require('../src/welcome');
 const P=require('discord.js').PermissionFlagsBits;
 const roleId='123456789012345678';
 t.mock.method(store,'get',()=>({settings:{welcome:{join:{enabled:true,roleId,channelId:'987654321012345678'}}}}));
 for(const flag of [P.Administrator,P.ManageGuild,P.ManageRoles]){
  const role={id:roleId,editable:true,permissions:{has:p=>p===flag}};
  const member={guild:{id:'1',roles:{fetch:async()=>role}},roles:{add:async()=>assert.fail('cargo indevido')}};
  await assert.rejects(grantJoinRole(member),/Cargo de entrada/);
 }
});
