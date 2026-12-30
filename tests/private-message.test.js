'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const D=require('discord.js');
const image=require('../src/dm-image');
const {sendDM,editDM}=require('../src/private-message');
const model={title:'Avaliação de atendimento',tone:'blue',status:'Encerrado',fields:[['Ticket','123'],['Orientação','Avalie de 1 a 5.']]};
const user={id:'123',username:'Ana Silva',send:async payload=>payload};
const guild={name:'Central'};
const fallback={content:'Avalie o atendimento',components:[
 new D.ActionRowBuilder().addComponents(new D.ButtonBuilder().setCustomId('nrate:1:123:5').setLabel('5').setStyle(2))
]};
test('Discord.js serializa imagem, botão clicável e texto alternativo sem menções',async()=>{
 const message=await sendDM(user,guild,fallback,model);
 const client=new D.Client({intents:[]});
 try{
  const payload=D.MessagePayload.create({client},message).resolveBody();
  await payload.resolveFiles();
  assert.equal(payload.files[0].name,'nero-comprovante.png');
  assert.equal(payload.body.components[0].components[0].custom_id,'nrate:1:123:5');
  assert.deepEqual(payload.body.allowed_mentions.parse,[]);
  assert.match(payload.body.attachments[0].description,/Avalie de 1 a 5/);
 }finally{await client.destroy();}
});
test('edição do PV substitui o anexo e remove os botões, sem editar um canal público',async()=>{
 const i={user,editReply:async payload=>payload};
 const edited=await editDM(i,guild,{content:'Obrigado'},model);
 assert.deepEqual(edited.attachments,[]);
 assert.equal(edited.files.length,1);
 assert.deepEqual(edited.components,[]);
 assert.throws(()=>editDM({...i,guildId:'123'},guild,{},model),/privada/);
});
test('falha na geração mantém o próprio painel V2 sem misturar flags de anexos',async t=>{
 t.mock.method(image,'render',async()=>{throw Error('sem fonte');});
 const original={flags:D.MessageFlags.IsComponentsV2,components:[new D.ContainerBuilder().addTextDisplayComponents(new D.TextDisplayBuilder().setContent('Resultado'))]};
 const result=await sendDM(user,guild,original,model);
 assert.equal(result.components,original.components);
 assert.equal(result.flags,original.flags);
 assert.equal(result.files,undefined);
});
test('preserva link da evidência, sem baixar comprovantes como avatar',async t=>{
 const url='https://example.org/evidence.png';
 const fetch=t.mock.method(global,'fetch',async()=>{throw Error('destino indevido');});
 const out=await sendDM({...user,displayAvatarURL:()=>url},guild,{embeds:[{image:{url}}]},model);
 assert.ok(out.content.includes(url));
 assert.equal(fetch.mock.callCount(),0);
});
test('foto e ícone são compostos no PNG e texto longo aumenta a altura',async t=>{
 const png=await sharp({create:{width:64,height:64,channels:3,background:'#ff0000'}}).png().toBuffer();
 t.mock.method(global,'fetch',async(url,options)=>{
  assert.equal(options.redirect,'error');
  return new Response(png,{headers:{'content-type':'image/png'}});
 });
 const card=await image.render({...model,name:'W'.repeat(40),guild:'W'.repeat(65),avatar:'https://cdn.discordapp.com/avatars/123/a.png',icon:'https://cdn.discordapp.com/icons/123/a.png'});
 const longer=await image.render({...model,fields:[['Observação','<texto> & teste '.repeat(50)]]});
 assert.ok((await sharp(longer).metadata()).height>(await sharp(card).metadata()).height);
 for(const [left,top] of [[145,144],[208,203]]){
  const pixel=await sharp(card).extract({left,top,width:1,height:1}).removeAlpha().raw().toBuffer();
  assert.deepEqual([...pixel],[255,0,0]);
 }
});
test('PVs paralelos isolam os dados e suportam falhas no meio da fila',async()=>{
 const results=await Promise.all(Array.from({length:6},(_,i)=>sendDM({...user,username:'Pessoa'+i},guild,fallback,
  {...model,fields:[['Protocolo',i===2?'x'.repeat(3000):String(i)]]})));
 results.forEach((x,i)=>{
  if(i===2)assert.equal(x.content,fallback.content);
  else assert.ok(x.files[0].description.startsWith('Pessoa'+i+'\n'));
 });
});

test('comprovante desenha letras distintas mesmo sem fontes do sistema',async()=>{
 async function largura(name) {
  const png=await image.render({...model,name,guild:'São Paulo'});
  const pixels=await sharp(png).extract({left:258,top:68,width:575,height:46}).greyscale().raw().toBuffer();
  let last=-1;
  pixels.forEach((v,i)=>{if(v<100)last=Math.max(last,i%575);});
  return last+1;
 }
 const narrow=await largura('IIIIIIII');
 assert.ok(narrow>40);
 assert.ok(await largura('WWWWWWWW')>2*narrow);
});
