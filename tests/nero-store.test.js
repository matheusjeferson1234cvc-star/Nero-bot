'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),D=require('discord.js');
const store=require('../src/nero-store'),{templates,channelNames,missing,install}=require('../src/nero-store/templates');
test('Nero Pay limita acesso ao proprietário administrador em teste',()=>{
 const owner='123456789012345678',c={enabled:true,testMode:true,owner};
 const i={user:{id:owner},memberPermissions:new D.PermissionsBitField(D.PermissionFlagsBits.Administrator)};
 assert.ok(store.authorized(i,c));assert.ok(!store.authorized(i,{...c,testMode:false}));assert.ok(!store.authorized({...i,user:{id:'other'}},c));assert.ok(!store.authorized({...i,memberPermissions:new D.PermissionsBitField(0n)},c));
});
test('valores de recarga e identificadores são estáveis',()=>{
 for(const [v,n] of [['10',1000],['10,10',1010],['10000',1000000],['9,99',null],['10001',null],['10.123',null],['1e3',null]])assert.equal(store.amount(v),n);
 assert.equal(store.uuidFrom('interaction'),store.uuidFrom('interaction'));assert.notEqual(store.uuidFrom('interaction'),store.uuidFrom('other'));
});
test('oito modelos, PRF sem metas, carteira V2',()=>{
 assert.equal(Object.keys(templates).length,8);assert.ok(!templates.prf.extra.includes('metas'));assert.ok(templates.familia.extra.includes('metas'));
 for(const key of Object.keys(templates)){assert.equal(new Set(channelNames(key)).size,channelNames(key).length);}
 const p=store.home(10000000000);assert.ok(p.flags&D.MessageFlags.IsComponentsV2);assert.ok(p.flags&D.MessageFlags.Ephemeral);assert.doesNotThrow(()=>p.components[0].toJSON());
});
test('instalador bloqueia operações se faltar permissão',async()=>{
 const guild={members:{me:{permissions:new D.PermissionsBitField(0n)}}};
 assert.ok(missing(guild).includes('Gerenciar cargos'));await assert.rejects(install(guild,'familia'),/Permissões ausentes/);
});
