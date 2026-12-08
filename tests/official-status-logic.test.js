'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const L=require('../src/official-status-logic');

test('reconhece somente o servidor oficial configurado',()=>{
 const id='12345678901234567';
 assert.equal(L.official(id,id),true);
 assert.equal(L.official('12345678901234568',id),false);
 assert.equal(L.official('not-a-guild-id',id),false);
});

test('considera banco indisponível como instabilidade',()=>{
 assert.equal(L.state({discord:'online',site:'online',database:'offline'}),'degraded');
});

test('só informa disponibilidade total quando todos os serviços foram verificados',()=>{
 assert.equal(L.state({discord:'online',site:'online',database:'online'}),'online');
 assert.equal(L.state({discord:'online',site:'online',database:'unknown'}),'unknown');
 assert.equal(L.state({discord:'offline',site:'online',database:'online'}),'offline');
 assert.equal(L.state({maintenance:true,discord:'offline',site:'offline',database:'offline'}),'maintenance');
});

test('interpreta o campo database.ready retornado pela rota de saúde',()=>{
 assert.equal(L.dbStatus({database:{ready:true}}),'online');
 assert.equal(L.dbStatus({database:{ready:false}}),'offline');
 assert.equal(L.dbStatus({ok:true}),'unknown');
});
