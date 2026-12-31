'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {apiBase}=require('../src/metas');

test('Metas usa raiz da API sem duplicar o prefixo /api',()=>{
 assert.equal(apiBase('https://nero.example'),'https://nero.example');
 assert.equal(apiBase('https://nero.example/'),'https://nero.example');
 assert.equal(apiBase('https://nero.example/api'),'https://nero.example');
 assert.equal(apiBase(' https://nero.example/api/ '),'https://nero.example');
});

const {parseQuantity,formatQuantity,totalQuantity}=require('../src/meta-quantity');
test('Metas aceita até 12 dígitos com ou sem agrupamento brasileiro',()=>{
 for(const raw of ['1','99.999','100000','1.000.000','999999999999','999.999.999.999']){
  assert.equal(parseQuantity(raw),Number(raw.replaceAll('.','')));
 }
 for(const raw of ['0','','-1','1.2','1,5','1e5','0x10','1.23.456','1000000000000','1.000.000.000.000']){
  assert.equal(parseQuantity(raw),null,raw);
 }
 assert.equal(formatQuantity(999999999999),'999.999.999.999');
 assert.equal(formatQuantity('999999999999'),'999.999.999.999');
});

test('Metas soma entregas sem arredondar totais acima de Number.MAX_SAFE_INTEGER',()=>{
 const entries=Array(10001).fill({quantity:'999999999999'});
 assert.equal(formatQuantity(totalQuantity(entries)),'10.000.999.999.989.999');
});

test('Metas mantém a quantidade no formulário, API, análise e comprovante privado',async t=>{
 const {handle}=require('../src/metas');
 const previous={NERO_BOT_API:process.env.NERO_BOT_API,BOT_SYNC_SECRET:process.env.BOT_SYNC_SECRET};
 t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;});
 process.env.NERO_BOT_API='https://nero.example';
 process.env.BOT_SYNC_SECRET='teste';
 let modal,submission,review,receipt;
 t.mock.method(global,'fetch',async (url,opts)=>{
  const body=opts.body&&JSON.parse(opts.body);
  if(body?.action==='submit')submission=body;
  return Response.json({id:'123',config:{participantRoles:['role'],reviewChannelId:'channel'}});
 });
 const interaction={
  guildId:'guild',guild:{id:'guild',name:'Nero',members:{me:{permissions:{has:()=>true}},fetch:async()=>({roles:{cache:new Set(['role'])}})},roles:{cache:new Map([['role',{id:'role'}]])},
   channels:{cache:new Map([['channel',{id:'channel',guildId:'guild',isTextBased:()=>true,permissionsFor:()=>({has:()=>true}),send:async()=>{}}]]),fetch:async()=>({id:'channel',guildId:'guild',isTextBased:()=>true,permissionsFor:()=>({has:()=>true}),send:async payload=>{review=payload;return {id:'message'};}})}},
  user:{id:'123',username:'Ana',send:async payload=>{receipt=payload;}},
  inGuild:()=>true,isChatInputCommand:()=>false,isButton:()=>true,customId:'metas:register',
  showModal:async m=>{modal=m.toJSON();}
 };
 await handle(interaction);
 assert.equal(modal.components.find(c=>c.component.custom_id==='quantity').component.max_length,15);
 await handle({...interaction,customId:'metas:submit',isButton:()=>false,isRoleSelectMenu:()=>false,isChannelSelectMenu:()=>false,
  isModalSubmit:()=>true,deferReply:async()=>{},editReply:async()=>{},
  fields:{getTextInputValue:key=>({name:'Ana',rpId:'1',quantity:'999.999.999.999'})[key],
   getStringSelectValues:()=>['Materiais'],getUploadedFiles:()=>({first:()=>({url:'https://nero.example/image.png',name:'image.png'})})}});
 assert.equal(submission.quantity,999999999999);
 assert.match(review.embeds[0].data.description,/999\.999\.999\.999/);
 assert.match(receipt.files[0].description,/999\.999\.999\.999/);
});
