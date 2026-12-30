'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {handle}=require('../src/metas');
process.env.NERO_BOT_API='https://example.invalid';
process.env.BOT_SYNC_SECRET='test';
for(const code of ['META_SELF','META_APPROVED','META_REJECTED','META_MISSING','HTTP_500']){
 test('decisão de meta '+code,async t=>{
  const replies=[],edits=[];
  let writes=0;
  t.mock.method(global,'fetch',async(_,opts)=>{
   if(opts.method==='GET')return Response.json({config:{}});
   writes++;
   return Response.json({code,error:'Aviso de teste'},{status:code==='HTTP_500'?500:409});
  });
  const modal=code==='META_REJECTED';
  const i={guildId:'g',user:{id:'u'},client:{user:{id:'bot'}},guild:{members:{fetch:async()=>({permissions:{has:()=>true}})}},
   customId:modal?'metas:reject:id:c:m':'metas:approve:id',fields:{getTextInputValue:()=> 'motivo'},
   isButton:()=>!modal,isModalSubmit:()=>modal,inGuild:()=>true,isChatInputCommand:()=>false,
   isRoleSelectMenu:()=>false,isChannelSelectMenu:()=>false,
   deferReply:async o=>assert.equal(o.flags,64),editReply:async x=>replies.push(x),
   message:{author:{id:'bot'},embeds:[{title:'Análise'}],components:[{}],edit:async x=>edits.push(x)}};
  if(code==='HTTP_500')await assert.rejects(handle(i),/Aviso de teste/);
  else{
   assert.equal(await handle(i),true);
   assert.match(replies[0].content,/Aviso de teste/);
   if(['META_APPROVED','META_REJECTED'].includes(code))assert.deepEqual(edits[0].components,[]);
   else assert.equal(edits.length,0);
  }
  assert.equal(writes,1);
 });
}
