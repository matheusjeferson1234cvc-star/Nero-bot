'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/competitions');
const guild={name:'Servidor teste',iconURL:()=>null,bannerURL:()=>null};
const c={id:'teste',name:'Semana especial',description:'Evento do RP',criteria:'Organização',days:7,endAt:Date.parse('2099-12-07T23:00:00Z'),status:'active',points:{'123456789012345678':100,'234567890123456789':50},prizes:'Ouro\nPrata\nBronze'};
const serialize=p=>{assert.ok(p.flags&32768);return JSON.stringify(p.components.map(x=>x.toJSON()));};
test('comandos administrativos de competição',()=>{assert.deepEqual(C.commands.map(x=>x.toJSON().name),['painelcompeticao','ranking']);assert.ok(C.commands.every(x=>x.toJSON().default_member_permissions==='8'));});
test('prazo por dia de calendário no horário de Brasília',()=>{assert.equal(C.deadline(7,'20:00',Date.parse('2026-12-01T15:00:00Z')),Date.parse('2026-12-07T23:00:00Z'));assert.throws(()=>C.deadline(1,'10:00',Date.parse('2026-12-01T15:00:00Z')));assert.throws(()=>C.deadline(0,'20:00'));});
test('ranking ordena pontos, inclui zero e resolve empate de forma estável',()=>{assert.deepEqual(C.sorted({points:{'1':10,'2':50,'3':0,'4':50}}),[{id:'2',points:50},{id:'4',points:50},{id:'1',points:10},{id:'3',points:0}]);});
test('ranking e anúncio V2 sem inscrição',()=>{const r=serialize(C.ranking(guild,c));assert.match(r,/100 pts/);assert.match(r,/🥇/);const post=C.announcement(guild,c);assert.equal(post.flags,undefined);assert.equal(post.components,undefined);assert.match(post.content,/sem inscrição/);assert.match(post.content,/Organização/);assert.doesNotMatch(post.content,/nc:publish/);assert.match(serialize(C.announcement(guild,c,true)),/nc:publish/);assert.match(C.winners(guild,c).content,/Campeão/);});
test('configurações e seleção acumulável em V2',()=>{assert.match(serialize(C.settings(guild,{settings:{}})),/nc:channel:announce/);assert.match(serialize(C.pointPanel(guild,c,{ids:[],key:'teste'})),/nc:members:teste/);});

test('formulário de imagens usa upload nativo, separado dos cargos',()=>{
 const D=require('discord.js'),m=C.imagesModal(c);
 assert.equal(m.components.length,2);
 const uploads=m.components.filter(x=>x.component.type===D.ComponentType.FileUpload);assert.equal(uploads.length,1);
 assert.equal(uploads[0].type,D.ComponentType.Label);assert.equal(uploads[0].component.custom_id,'image');assert.equal(uploads[0].component.required,false);
 assert.doesNotMatch(JSON.stringify(m),/Link HTTPS|participantIds|winner|vencedores/);
 assert.equal(C.imagesModal({...c,image:'https://example.com/image.png'}).components.length,3);
 const preview=serialize(C.announcement(guild,{...c,name:'🏆 Semana especial',days:1,participantRoleIds:['123456789012345678']},true));
 assert.match(preview,/1 dia/);assert.doesNotMatch(preview,/1 dias|🏆 🏆/);assert.match(preview,/nc:participants:teste/);assert.match(preview,/nc:roleids:teste/);
});
test('formulário vinculado ao painel privado mantém mensagem original',()=>{
 const i={isMessageComponent:()=>false,isModalSubmit:()=>true,isFromMessage:()=>true,message:{flags:{has:()=>true}}};
 assert.equal(C.privateOrigin(i),true);assert.equal(C.privateOrigin({...i,isFromMessage:()=>false}),false);
});

test('ranking mostra nomes persistidos, cargos separados e zero sem posição',()=>{
 const event={...c,name:'🏆 Semana especial',points:{'1':0,'2':100,'3':0,'4':100},participantNames:{'1':'Ana','2':'Bruno','3':'Caio','4':'Davi'},participantRoles:{'1':['10']}};
 const g={...guild,roles:{cache:new Map([['10',{name:'Membros'}]])}};
 const rendered=serialize(C.ranking(g,event));
 assert.match(rendered,/CLASSIFICAÇÃO GERAL/);assert.match(rendered,/AINDA SEM PONTOS/);assert.match(rendered,/• — Ana/);assert.match(rendered,/1º lugar — Bruno/);assert.match(rendered,/1º lugar — Davi/);assert.match(rendered,/Membros/);
 assert.doesNotMatch(rendered,/<@1>|1º lugar — Ana|usuário-desconhecido/);
});
test('anúncio inclui bytes do arquivo na galeria e falha explicitamente se ausente',()=>{
 const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
 const dir=path.join(path.dirname(require('../src/store').paths.file),'competition-images'),name=randomUUID()+'.webp',file=path.join(dir,name);
 fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,Buffer.from('fixture'));
 try{const p=C.announcement(guild,{...c,image:{file:name}});assert.equal(p.files.length,1);assert.equal(p.files[0].name,name);assert.deepEqual(p.files[0].attachment,Buffer.from('fixture'));assert.equal(p.components,undefined);assert.match(serialize(C.announcement(guild,{...c,image:{file:name}},true)),/attachment:\/\//);}
 finally{fs.unlinkSync(file);}
 assert.throws(()=>C.announcement(guild,{...c,image:{file:name}}),/Envie o arquivo novamente/);
});

test('banner automático usa contornos de letras, independente das fontes da hospedagem',async()=>{
 const svg=C.competitionBannerSvg('Nero Bot 🐦 • São Paulo',[170,25,35]);
 assert.doesNotMatch(svg,/<text\b|font-family/);
 assert.ok((svg.match(/<path fill="#ffffff"/g)||[]).length>=20);
 const sharp=require('sharp'),png=await sharp(Buffer.from(svg)).png().toBuffer(),meta=await sharp(png).metadata();
 assert.equal(meta.width,1000);assert.equal(meta.height,300);assert.equal(meta.format,'png');
});

test('upload único recebe PNG, guarda arquivo e anexa somente ao final do anúncio',async()=>{
 const D=require('discord.js'),sharp=require('sharp'),fs=require('node:fs'),path=require('node:path');
 const bytes=await sharp({create:{width:64,height:32,channels:3,background:'#eac26d'}}).png().toBuffer();
 const att={size:bytes.length,url:'https://cdn.discordapp.com/ephemeral-attachments/1/2/test.png'};
 const prev=global.fetch;let image;
 try{
  global.fetch=async()=>new Response(bytes,{status:200});
  image=await C.receiveImage({fields:{getUploadedFiles:(key,required)=>{assert.equal(key,'image');assert.equal(required,false);return new D.Collection([['2',att]]);}}},'image');
  const p=C.announcement(guild,{...c,image});
  assert.equal(p.files.length,1);
  assert.equal(p.components,undefined);const comp=C.announcement(guild,{...c,image},true).components[0].toJSON().components;
  assert.equal(comp.at(-1).type,D.ComponentType.MediaGallery);
  assert.equal((await sharp(p.files[0].attachment).metadata()).format,'webp');
  assert.equal(C.winners(guild,{...c,winnerImage:image}).files.length,0);
  assert.equal(await C.receiveImage({fields:{getUploadedFiles:()=>new D.Collection()}},'image'),null);
 }finally{global.fetch=prev;if(image)fs.unlinkSync(path.join(path.dirname(require('../src/store').paths.file),'competition-images',image.file));}
});

test('publicações normais estilizadas, preview V2 e edição compatível com anúncio antigo',()=>{
 const event={...c,participantRoleIds:['123456789012345678']};
 const post=C.announcement(guild,event);
 assert.match(post.content,/🏆・𝐒𝐄𝐌𝐀𝐍𝐀/);assert.match(post.content,/🎁・𝐏𝐑𝐄𝐌𝐈𝐀ÇÕ𝐄𝐒/);assert.match(post.content,/<@&123456789012345678>/);
 assert.deepEqual(post.allowedMentions,{parse:[]});assert.equal(post.flags,undefined);
 const normal=C.announcementEdit(guild,event,{flags:{has:()=>false}});assert.equal(normal.components,undefined);assert.deepEqual(normal.attachments,[]);
 const legacy=C.announcementEdit(guild,event,{flags:{has:()=>true}});assert.ok(legacy.flags&32768);
 assert.match(C.winners(guild,event).content,/Resultado teste/);
 assert.throws(()=>C.announcement(guild,{...event,description:'a'.repeat(900),criteria:'b'.repeat(900),prizes:'c'.repeat(600)}),/2.000 caracteres/);
});

test('aviso publicado permanece ativo mesmo se envio do ranking falhar',async()=>{
 const event={...c,status:'draft'};let sends=0,saves=0,deletes=0;
 const dest={id:'10',name:'eventos',send:async p=>{sends++;if(sends===2)throw Object.assign(Error('erro do ranking'),{code:50035});assert.equal(p.components,undefined);assert.match(p.content,/COMUNICADO OFICIAL/);return {id:'20',url:'https://discord.com/channels/1/10/20',delete:async()=>{deletes++;}};}};
 const result=await C.publishEvent(guild,event,dest,()=>saves++);
 assert.equal(event.status,'active');assert.equal(event.announcementMessage,'20');assert.equal(event.announcementChannel,'10');assert.equal(result.rank,null);assert.equal(saves,1);assert.equal(deletes,0);
});
test('publicação bem-sucedida registra aviso e ranking separadamente',async()=>{
 const event={...c,status:'draft'};let sends=0,saves=0;
 const dest={id:'10',name:'eventos',send:async()=>({id:String(++sends)})};
 const result=await C.publishEvent(guild,event,dest,()=>saves++);
 assert.equal(result.msg.id,'1');assert.equal(result.rank.id,'2');assert.equal(event.rankMessage,'2');assert.equal(saves,2);
});
test('falha de envio do anúncio mantém rascunho e mostra código do Discord',async()=>{
 const event={...c,status:'draft'};
 const dest={name:'eventos',send:async()=>{throw Object.assign(Error('Missing permissions'),{code:50013});}};
 await assert.rejects(()=>C.publishEvent(guild,event,dest,()=>assert.fail('não deve salvar')),/50013/);
 assert.equal(event.status,'draft');
});
test('verifica permissões de publicação e anexos',()=>{
 const D=require('discord.js'),g={members:{me:{}},client:{user:{}}},channel={name:'eventos',permissionsFor:()=>({has:bit=>bit!==D.PermissionFlagsBits.AttachFiles})};
 assert.doesNotThrow(()=>C.verifyPublishPermissions(g,channel,[]));
 assert.throws(()=>C.verifyPublishPermissions(g,channel,[{}]),/Anexar arquivos/);
});
