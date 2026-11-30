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

test('indicador animado é um GIF válido e aparece no título V2',async()=>{
 const sharp=require('sharp'),{pulseGif,statusEmoji}=require('../src/official-status-emoji');
 const {render}=require('../src/official-status');
 const gif=pulseGif('online'),meta=await sharp(gif,{animated:true}).metadata();
 assert.equal(meta.format,'gif');assert.equal(meta.pages,8);assert.equal(meta.width,32);
 await sharp(gif,{animated:true}).raw().toBuffer();
 let created=0;
 const cache=new Map(),g={id:'test-emoji',emojis:{cache,fetch:async()=>cache,create:async o=>{created++;const e={name:o.name,id:'123456789012345678',animated:true,available:true};cache.set(e.id,e);return e;}}};
 const tag=await statusEmoji(g,'online');assert.equal(tag,'<a:nero_status_online:123456789012345678>');
 assert.equal(await statusEmoji(g,'online'),tag);assert.equal(created,1);
 const data={discord:'online',site:'online',database:'online',ping:16,servers:4,checkedAt:1700000000000};
 assert.match(JSON.stringify(render(data,false,{animatedEmoji:tag}).components[0].toJSON()),/<a:nero_status_online:123456789012345678> Sistema ONLINE/);
 const denied={id:'test-denied',emojis:{cache:new Map(),fetch:async()=>{throw Error('sem permissão');}}};
 assert.equal(await statusEmoji(denied,'offline'),'🔴');
});
