'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/official-status-logic');
const official='123456789012345678',client='234567890123456789',normal=[{name:'painelbateponto'}];
test('comandos oficiais somente no servidor configurado, sem duplicatas',()=>{
 assert.deepEqual(L.forGuild(client,normal,official),normal);
 assert.deepEqual(L.forGuild(official,normal,''),normal);
 assert.deepEqual(L.forGuild(official,normal,'invalid'),normal);
 const result=L.forGuild(official,[...normal,...L.commands],official);
 assert.deepEqual(result.map(c=>c.name),['painelbateponto',...L.names]);
 assert.ok(result.slice(1).every(c=>c.default_member_permissions==='8'));
 assert.deepEqual(L.forGuild(client,result,official),normal);
 assert.equal(L.official(client,official),false);
});
test('testemetas é reservado ao servidor oficial, mas não é tratado como comando de manutenção',()=>{
 assert.ok(L.names.includes('testemetas'));
 assert.ok(!L.handledNames.includes('testemetas'));
 assert.deepEqual(L.handledNames,['painelstatus','manutencao']);
});
test('estado não confunde falta de verificação com online',()=>{
 assert.equal(L.state({discord:'online',site:'online',database:'online'}),'online');
 assert.equal(L.state({discord:'online',site:'online',database:'unknown'}),'online');
 assert.equal(L.state({discord:'online',site:'unknown'}),'unknown');
 assert.equal(L.state({discord:'online',site:'offline',database:'unknown'}),'degraded');
 assert.equal(L.state({discord:'offline',site:'online',database:'online'}),'offline');
 assert.equal(L.state({maintenance:true,discord:'online',site:'offline',database:'unknown'}),'maintenance');
 assert.equal(L.dbStatus({ok:true}),'unknown');
 assert.equal(L.dbStatus({supabase:{status:'operational'}}),'online');
 assert.equal(L.dbStatus({database:{ok:false}}),'offline');
 assert.equal(L.dbStatus({database:{ready:true}}),'online');
 assert.equal(L.dbStatus({database:{ready:false}}),'offline');
});
test('painel V2 mostra a última verificação e estado de manutenção',()=>{
 const {render}=require('../src/official-status');
 const data={discord:'online',site:'unknown',database:'unknown',ping:16,servers:4,checkedAt:1700000000000};
 const p=render(data,false,{siteUrl:'https://example.com',logoEmoji:'<:nero_status_logo:123456789012345678>'});
 const json=JSON.stringify(p.components[0].toJSON());
 assert.equal(p.flags,32768);assert.match(json,/Disponibilidade parcial/);assert.match(json,/NÃO VERIFICADO/);
 assert.match(json,/Última verificação/);assert.match(json,/1700000000/);assert.match(json,/16 ms/);
 assert.match(JSON.stringify(render(data,true).components[0].toJSON()),/Em manutenção/);
});
test('usa NERO_BOT_API como endereço do Nero Site quando CENTRAL_API_URL e NERO_STATUS_SITE_URL não estão definidos',()=>{
 const {siteAddress}=require('../src/official-status');
 const keys=['CENTRAL_API_URL','NERO_STATUS_SITE_URL','NERO_BOT_API'];
 const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.CENTRAL_API_URL='';
  process.env.NERO_STATUS_SITE_URL='';
  process.env.NERO_BOT_API='https://nero-site.example';
  assert.equal(siteAddress(),'https://nero-site.example');
  process.env.NERO_BOT_API='http://inseguro.example';
  assert.equal(siteAddress(),null);
 }finally{
  for(const k of keys){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}
 }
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
test('layout compacto: logo em linha, três divisórias e site, sem miniatura grande ou banco',()=>{
 const {render}=require('../src/official-status');
 const p=render({discord:'online',site:'online',database:'unknown',ping:19,servers:3,checkedAt:1700000000000},false,{siteUrl:'https://example.com',logoEmoji:'<:nero_status_logo:123456789012345678>'});
 const c=p.components[0].toJSON(),json=JSON.stringify(c);
 assert.equal(c.accent_color,0x22c55e);
 assert.equal(c.components.filter(x=>x.type===14).length,3);
 assert.ok(!c.components.some(x=>x.type===9));
 assert.match(json,/Nero Bot OFICIAL/);assert.match(json,/Sistema ONLINE/);assert.match(json,/Site oficial/);
 assert.doesNotMatch(json,/Banco de dados|Servidores atendidos/);
});
test('latência medida novamente a cada ciclo, com fallback explícito e sem valor fictício',async()=>{
 const {measureDiscordLatency}=require('../src/official-status-latency');
 const client={isReady:()=>true,ws:{ping:19}};
 let calls=0,clock=1000;
 const request=async(url,options)=>{
  assert.equal(url,'https://discord.com/api/v10/gateway');assert.equal(options.cache,'no-store');
  clock+=++calls===1?35:82;
  return {ok:true,body:{cancel:async()=>{}}};
 };
 assert.deepEqual(await measureDiscordLatency(client,{request,now:()=>clock}),{ping:35,pingSource:'API'});
 assert.deepEqual(await measureDiscordLatency(client,{request,now:()=>clock}),{ping:82,pingSource:'API'});
 assert.equal(calls,2);
 const fail=async()=>{throw Error('network');};
 assert.deepEqual(await measureDiscordLatency(client,{request:fail}),{ping:19,pingSource:'Gateway'});
 assert.deepEqual(await measureDiscordLatency({isReady:()=>true,ws:{ping:-1}},{request:fail}),{ping:null,pingSource:null});
 assert.deepEqual(await measureDiscordLatency({isReady:()=>false,ws:{ping:19}},{request:fail}),{ping:null,pingSource:null});
});
test('painel mantém layout e identifica a origem da latência',()=>{
 const {render}=require('../src/official-status');
 const data={discord:'online',site:'online',ping:35,pingSource:'API',checkedAt:1700000000000};
 const json=JSON.stringify(render(data).components[0].toJSON());
 assert.match(json,/35 ms/);assert.match(json,/\(API\)/);
 assert.match(JSON.stringify(render({...data,ping:null,pingSource:null}).components[0].toJSON()),/Não disponível/);
});
