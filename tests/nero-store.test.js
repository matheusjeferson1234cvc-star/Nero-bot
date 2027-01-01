'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),D=require('discord.js');
const store=require('../src/nero-store'),{templates,channelNames,missing,install}=require('../src/nero-store/templates');
test('Nero Pay limita acesso ao proprietário administrador em teste',()=>{
 const owner='123456789012345678',c={enabled:true,testMode:true,owner};
 const i={user:{id:owner},memberPermissions:new D.PermissionsBitField(D.PermissionFlagsBits.Administrator)};
 assert.ok(store.authorized(i,c));assert.ok(!store.authorized(i,{...c,testMode:false}));assert.ok(!store.authorized({...i,user:{id:'other'}},c));assert.ok(!store.authorized({...i,memberPermissions:new D.PermissionsBitField(0n)},c));
});
test('valores de recarga e identificadores são estáveis',()=>{
 for(const [v,n] of [['10',1000],['10,10',1010],['10000',1000000],['9,99',999],['2,49',null],['2,50',250],['2.51',251],['10001',null],['10.123',null],['1e3',null]])assert.equal(store.amount(v),n);
 assert.equal(store.uuidFrom('interaction'),store.uuidFrom('interaction'));assert.notEqual(store.uuidFrom('interaction'),store.uuidFrom('other'));
});
test('oito modelos, PRF sem metas, carteira V2',()=>{
 assert.equal(Object.keys(templates).length,8);assert.ok(!templates.prf.extra.includes('metas'));assert.ok(templates.familia.extra.includes('metas'));
 for(const d of Object.values(templates))for(const g of d.groups)assert.equal(new Set(g.channels.map(c=>c.name)).size,g.channels.length);
 const p=store.home(10000000000);assert.ok(p.flags&D.MessageFlags.IsComponentsV2);assert.ok(p.flags&D.MessageFlags.Ephemeral);assert.doesNotThrow(()=>p.components[0].toJSON());
});
test('instalador bloqueia operações se faltar permissão',async()=>{
 const guild={members:{me:{permissions:new D.PermissionsBitField(0n)}}};
 assert.ok(missing(guild).includes('Gerenciar cargos'));await assert.rejects(install(guild,'familia'),/Permissões ausentes/);
});

test('comando é registrado com a loja desativada e informa as variáveis pendentes',()=>{
 const {commands}=require('../src/commands');
 const {forGuild}=require('../src/official-status-logic');
 assert.ok(forGuild('123456789012345678',commands).some(c=>c.name==='nero-store'&&c.default_member_permissions==='8'));
 const owner='123456789012345678',i={user:{id:owner},memberPermissions:new D.PermissionsBitField(D.PermissionFlagsBits.Administrator)};
 assert.match(store.accessMessage(i,{owner,enabled:false,testMode:true,secret:'secret'}),/NERO_STORE_ENABLED=true/);
 assert.match(store.accessMessage(i,{owner:'',enabled:true,testMode:true,secret:'secret'}),/NERO_STORE_OWNER_ID/);
 assert.match(store.accessMessage(i,{owner,enabled:true,testMode:true,secret:''}),/NERO_STORE_INTERNAL_SECRET/);
 assert.equal(store.accessMessage(i,{owner,enabled:true,testMode:true,secret:'secret'}),null);
});

test('homologação não exige flag redundante e respeita a pausa explícita',()=>{
 const owner='123456789012345678',env={NERO_STORE_OWNER_ID:owner,NERO_STORE_INTERNAL_SECRET:'secret'};
 const i={user:{id:owner},memberPermissions:new D.PermissionsBitField(D.PermissionFlagsBits.Administrator)};
 assert.equal(store.accessMessage(i,store.config(env)),null);
 for(const flag of ['false','0','off','false ' ,'desconhecido']){
  assert.match(store.accessMessage(i,store.config({...env,NERO_STORE_ENABLED:flag})),/NERO_STORE_ENABLED=true/);
  assert.match(store.accessMessage(i,store.config({...env,NERO_STORE_TEST_MODE:flag})),/NERO_STORE_TEST_MODE=true/);
 }
 assert.match(store.accessMessage(i,store.config({})),/NERO_STORE_OWNER_ID/);
});
