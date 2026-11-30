'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/official-status-logic');
const official='123456789012345678',client='234567890123456789',normal=[{name:'painelbateponto'}];
test('comandos oficiais somente no servidor configurado, sem duplicatas',()=>{
 assert.deepEqual(L.forGuild(client,normal,official),normal);
 assert.deepEqual(L.forGuild(official,normal,''),normal);
 assert.deepEqual(L.forGuild(official,normal,'invalid'),normal);
 const result=L.forGuild(official,[...normal,...L.commands],official);
 assert.deepEqual(result.map(c=>c.name),['painelbateponto','painelstatus','manutencao']);
 assert.ok(result.slice(1).every(c=>c.default_member_permissions==='8'));
 assert.deepEqual(L.forGuild(client,result,official),normal);
 assert.equal(L.official(client,official),false);
});
test('estado não confunde falta de verificação com online',()=>{
 assert.equal(L.state({discord:'online',site:'online',database:'online'}),'online');
 assert.equal(L.state({discord:'online',site:'online',database:'unknown'}),'unknown');
 assert.equal(L.state({discord:'online',site:'offline',database:'unknown'}),'degraded');
 assert.equal(L.state({discord:'offline',site:'online',database:'online'}),'offline');
 assert.equal(L.state({maintenance:true,discord:'online',site:'offline',database:'unknown'}),'maintenance');
 assert.equal(L.dbStatus({ok:true}),'unknown');
 assert.equal(L.dbStatus({supabase:{status:'operational'}}),'online');
 assert.equal(L.dbStatus({database:{ok:false}}),'offline');
});
test('painel V2 mostra a última verificação e estado de manutenção',()=>{
 const {render}=require('../src/official-status');
 const data={discord:'online',site:'online',database:'unknown',ping:16,servers:4,checkedAt:1700000000000};
 const p=render(data,false,{siteUrl:'https://example.com',avatar:'https://cdn.discordapp.com/embed/avatars/0.png'});
 const json=JSON.stringify(p.components[0].toJSON());
 assert.equal(p.flags,32768);assert.match(json,/Disponibilidade parcial/);assert.match(json,/Não verificado/);
 assert.match(json,/Última verificação/);assert.match(json,/1700000000/);assert.match(json,/16 ms/);
 assert.match(JSON.stringify(render(data,true).components[0].toJSON()),/Em manutenção/);
});
