'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/competitions');
const guild={name:'Servidor teste',iconURL:()=>null,bannerURL:()=>null};
const c={id:'teste',name:'Semana especial',description:'Evento do RP',criteria:'Organização',days:7,endAt:Date.parse('2099-12-07T23:00:00Z'),status:'active',points:{'123456789012345678':100,'234567890123456789':50},prizes:'Ouro\nPrata\nBronze'};
const serialize=p=>{assert.ok(p.flags&32768);return JSON.stringify(p.components.map(x=>x.toJSON()));};
test('comandos administrativos de competição',()=>{assert.deepEqual(C.commands.map(x=>x.toJSON().name),['painelcompeticao','ranking','republicaraviso']);assert.ok(C.commands.every(x=>x.toJSON().default_member_permissions==='8'));});
test('prazo por dia de calendário no horário de Brasília',()=>{assert.equal(C.deadline(7,'20:00',Date.parse('2026-12-01T15:00:00Z')),Date.parse('2026-12-07T23:00:00Z'));assert.throws(()=>C.deadline(1,'10:00',Date.parse('2026-12-01T15:00:00Z')));assert.throws(()=>C.deadline(0,'20:00'));});
test('todos os membros humanos são incluídos sem seleção de cargos',async()=>{
 const members=new Map([
  ['123456789012345678',{id:'123456789012345678',user:{bot:false,username:'Ana'},displayName:'Ana'}],
  ['234567890123456789',{id:'234567890123456789',user:{bot:true,username:'Bot'},displayName:'Bot'}],
  ['345678901234567890',{id:'345678901234567890',user:{bot:false,username:'Bruno'},displayName:'Bruno'}]
 ]);
 const g={memberCount:3,members:{cache:members}},event={participantRoleIds:['999999999999999999'],participantRoles:{old:['x']}};
 await C.seedParticipants(g,event);
 assert.deepEqual(event.points,{'123456789012345678':0,'345678901234567890':0});
 assert.deepEqual(event.participantNames,{'123456789012345678':'Ana','345678901234567890':'Bruno'});
 assert.deepEqual(event.participantRoleIds,[]);assert.deepEqual(event.participantRoles,{});
});
test('todos os membros humanos entram na competição sem cargos elegíveis',async()=>{
 const members=new Map([
  ['123456789012345678',{id:'123456789012345678',user:{bot:false,username:'Ana'},displayName:'Ana'}],
  ['234567890123456789',{id:'234567890123456789',user:{bot:true,username:'Bot'},displayName:'Bot'}],
  ['345678901234567890',{id:'345678901234567890',user:{bot:false,username:'Bruno'},displayName:'Bruno'}]
 ]);
 const g={memberCount:3,members:{cache:members}},event={participantRoleIds:['999999999999999999'],participantRoles:{old:['x']}};
 await C.seedParticipants(g,event);
 assert.deepEqual(event.points,{'123456789012345678':0,'345678901234567890':0});
 assert.deepEqual(event.participantNames,{'123456789012345678':'Ana','345678901234567890':'Bruno'});
 assert.deepEqual(event.participantRoleIds,[]);assert.deepEqual(event.participantRoles,{});
});
test('ranking ordena pontos, inclui zero e resolve empate de forma estável',()=>{assert.deepEqual(C.sorted({points:{'1':10,'2':50,'3':0,'4':50}}),[{id:'2',points:50},{id:'4',points:50},{id:'1',points:10},{id:'3',points:0}]);});
test('ranking e anúncio V2 sem inscrição',()=>{const r=serialize(C.ranking(guild,c));assert.match(r,/100 pts/);assert.match(r,/🥇/);const post=C.announcement(guild,c);assert.equal(post.flags,undefined);assert.equal(post.components,undefined);assert.match(post.content,/Não é necessário realizar inscrição/);assert.match(post.content,/Organização/);assert.doesNotMatch(post.content,/nc:publish/);assert.match(serialize(C.announcement(guild,c,true)),/nc:publish/);assert.match(C.winners(guild,c).content,/Campeão/);});
test('configurações e seleção acumulável em V2',()=>{assert.match(serialize(C.settings(guild,{settings:{}})),/nc:channel:announce/);assert.match(serialize(C.pointPanel(guild,c,{ids:[],key:'teste'})),/nc:members:teste/);});

test('formulário de imagens usa upload nativo, separado dos cargos',()=>{
 const D=require('discord.js'),m=C.imagesModal(c);
 assert.equal(m.components.length,2);
 const uploads=m.components.filter(x=>x.component.type===D.ComponentType.FileUpload);assert.equal(uploads.length,1);
 assert.equal(uploads[0].type,D.ComponentType.Label);assert.equal(uploads[0].component.custom_id,'image');assert.equal(uploads[0].component.required,false);
 assert.doesNotMatch(JSON.stringify(m),/Link HTTPS|participantIds|winner|vencedores/);
 assert.equal(C.imagesModal({...c,image:'https://example.com/image.png'}).components.length,3);
 const preview=serialize(C.announcement(guild,{...c,name:'🏆 Semana especial',days:1,participantRoleIds:['123456789012345678']},true));
 assert.match(preview,/1 dia/);assert.doesNotMatch(preview,/1 dias|🏆 🏆/);assert.doesNotMatch(preview,/nc:participants:|nc:roleids:/);assert.match(preview,/nc:publish:teste/);
});
test('formulário vinculado ao painel privado mantém mensagem original',()=>{
 const i={isMessageComponent:()=>false,isModalSubmit:()=>true,isFromMessage:()=>true,message:{flags:{has:()=>true}}};
 assert.equal(C.privateOrigin(i),true);assert.equal(C.privateOrigin({...i,isFromMessage:()=>false}),false);
});

test('ranking mostra nomes persistidos e zero sem posição, sem filtrar por cargos',()=>{
 const event={...c,name:'🏆 Semana especial',points:{'1':0,'2':100,'3':0,'4':100},participantNames:{'1':'Ana','2':'Bruno','3':'Caio','4':'Davi'},participantRoles:{'1':['10']}};
 const g={...guild,roles:{cache:new Map([['10',{name:'Membros'}]])}};
 const rendered=serialize(C.ranking(g,event));
 assert.match(rendered,/CLASSIFICAÇÃO GERAL/);assert.match(rendered,/AINDA SEM PONTOS/);assert.match(rendered,/• — <@1>/);assert.match(rendered,/1º lugar — <@2>/);assert.match(rendered,/1º lugar — <@4>/);assert.match(rendered,/Ana/);assert.match(rendered,/Bruno/);assert.match(rendered,/Davi/);assert.doesNotMatch(rendered,/Membros/);
 assert.doesNotMatch(rendered,/1º lugar — <@1>|usuário-desconhecido/);assert.deepEqual(C.ranking(g,event).allowedMentions,{parse:[]});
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
 assert.match(post.content,/🏆・𝐒𝐄𝐌𝐀𝐍𝐀/);assert.match(post.content,/🎁・𝐏𝐑𝐄𝐌𝐈𝐀ÇÕ𝐄𝐒/);assert.match(post.content,/Todos os membros humanos deste servidor podem participar/);assert.doesNotMatch(post.content,/<@&123456789012345678>/);
 assert.deepEqual(post.allowedMentions,{parse:[]});assert.equal(post.flags,undefined);
 const normal=C.announcementEdit(guild,event,{flags:{has:()=>false}});assert.equal(normal.components,undefined);assert.deepEqual(normal.attachments,[]);
 const legacy=C.announcementEdit(guild,event,{flags:{has:()=>true}});assert.ok(legacy.flags&32768);
 assert.match(C.winners(guild,event).content,/Resultado teste/);
 assert.throws(()=>C.announcement(guild,{...event,description:'a'.repeat(900),criteria:'b'.repeat(900),prizes:'c'.repeat(600)}),/2.000 caracteres/);
});

test('anúncio publica somente uma mensagem, menciona everyone e deixa ranking para comando',async()=>{
 const event={...c,status:'draft'},saved=[],sent=[];
 const g={...guild,members:{me:{}},client:{user:{}}};
 const dest={id:'123',permissionsFor:()=>({has:()=>true}),send:async post=>{sent.push(post);return {id:'456',mentions:{everyone:true}};}};
 const out=await C.publishEvent(g,{},event,dest,{persist:()=>saved.push(event.status)});
 assert.equal(out.notified,true);assert.equal(event.status,'active');assert.equal(event.announcementMessage,'456');assert.equal(event.rankMessage,null);assert.equal(event.rankChannel,null);assert.deepEqual(saved,['active']);assert.equal(sent.length,1);
 assert.match(sent[0].content,/^@everyone\n/);assert.deepEqual(sent[0].allowedMentions,{parse:['everyone']});assert.equal(sent[0].components,undefined);
});
test('sem permissão de everyone, aviso é publicado sem notificação geral',async()=>{
 const D=require('discord.js'),event={...c,status:'draft'},g={...guild,members:{me:{}},client:{user:{}}};
 const dest={id:'123',permissionsFor:()=>({has:p=>p!==D.PermissionFlagsBits.MentionEveryone}),send:async post=>{assert.deepEqual(post.allowedMentions,{parse:[]});return {id:'456',mentions:{everyone:false}};}};
 const out=await C.publishEvent(g,{},event,dest,{persist:()=>{}});assert.equal(out.notified,false);assert.equal(event.status,'active');
});
test('publicação informa permissões ausentes sem enviar anúncio',()=>{
 const D=require('discord.js'),g={members:{me:{}},client:{user:{}}},dest={permissionsFor:()=>({has:p=>p!==D.PermissionFlagsBits.AttachFiles})};
 assert.throws(()=>C.checkPublishPermissions(g,dest,{files:[{}]}),/Anexar arquivos/);
 assert.doesNotThrow(()=>C.checkPublishPermissions(g,dest,{files:[]}));
});
test('se o anúncio for recusado, competição permanece rascunho',async()=>{
 const event={...c,status:'draft'},g={...guild,members:{me:{}},client:{user:{}}},dest={id:'123',permissionsFor:()=>({has:()=>true}),send:async()=>{throw Error('Missing Access');}};
 await assert.rejects(C.publishEvent(g,{},event,dest,{persist:()=>assert.fail('não deve gravar')}),/Discord recusou.*Missing Access/);
 assert.equal(event.status,'draft');
});

test('verifica aviso existente e evita duplicação, sem modificar pontuação',async()=>{
 const event={...c,announcementMessage:'123',announcementChannel:'456'},previous={id:'123',channelId:'456',author:{id:'bot'},flags:{has:()=>false}};
 const g={...guild,client:{user:{id:'bot'}}},dest={id:'456',send:async()=>assert.fail('aviso duplicado')};
 const out=await C.verifyAnnouncement(g,event,dest,{lookup:async()=>({messages:{fetch:async()=>previous}}),persist:()=>assert.fail('gravação desnecessária')});
 assert.equal(out.created,false);assert.equal(out.msg.id,'123');assert.deepEqual(event.points,c.points);
});
test('aviso V2 anterior é substituído por mensagem normal sem alterar o ranking',async()=>{
 const event={...c,announcementMessage:'123',announcementChannel:'456',rankMessage:'789'},saved=[],g={...guild,members:{me:{}},client:{user:{id:'bot'}}};let deleted=false;
 const previous={id:'123',channelId:'456',author:{id:'bot'},flags:{has:()=>true},delete:async()=>{deleted=true;}};
 const dest={id:'456',permissionsFor:()=>({has:()=>true}),send:async p=>{assert.equal(p.flags,undefined);assert.equal(p.components,undefined);assert.ok(p.content);assert.deepEqual(p.allowedMentions,{parse:[]});return {id:'124'};}};
 const out=await C.verifyAnnouncement(g,event,dest,{lookup:async()=>({messages:{fetch:async()=>previous}}),persist:()=>saved.push(event.announcementMessage)});
 assert.equal(out.created,true);assert.equal(deleted,true);assert.deepEqual(saved,['124']);assert.equal(event.rankMessage,'789');assert.deepEqual(event.points,c.points);
});
test('aviso excluído pode ser republicado sem reiniciar competição',async()=>{
 const event={...c,announcementMessage:'123',announcementChannel:'456',rankMessage:'789'},g={...guild,members:{me:{}},client:{user:{id:'bot'}}};
 const dest={id:'456',permissionsFor:()=>({has:()=>true}),send:async p=>({id:'125',content:p.content})};
 const out=await C.verifyAnnouncement(g,event,dest,{lookup:async()=>({messages:{fetch:async()=>{throw Object.assign(Error('Unknown Message'),{code:10008});}}}),persist:()=>{}});
 assert.equal(out.created,true);assert.equal(event.announcementMessage,'125');assert.equal(event.status,'active');assert.equal(event.rankMessage,'789');
});

test('nova distribuição limpa seleção e invalida sessão anterior',()=>{
 const g={id:'guild-test'},i={guildId:g.id,user:{id:'tester'}};
 const first=C.newPointSession(g,c,i.user.id);first.ids.push('123456789012345678');
 const next=C.newPointSession(g,c,i.user.id);
 assert.notEqual(next.key,first.key);assert.deepEqual(next.ids,[]);assert.equal(C.session(i,next.key),next);
 assert.throws(()=>C.session(i,first.key),/Seleção expirada/);
 assert.match(serialize(C.pointPanel(guild,c,next)),/nc:members:/);
});
test('recibo permite adicionar novamente e voltar; logs mostram antes e depois',()=>{
 const id='123456789012345678',record={id:'abc',ids:[id],delta:10,totals:{[id]:30},reason:'Participação',actor:id,at:Date.now()};
 const receipt=serialize(C.pointReceipt(guild,c,record));
 assert.match(receipt,/nc:points/);assert.match(receipt,/nc:home/);assert.match(receipt,/30 pts/);
 const log=serialize(C.pointLog(guild,c,record));assert.match(log,/20 → 30 pts/);assert.match(log,/Integrantes envolvidos/);assert.match(log,/Participação/);
 const dm=serialize(C.pointDM(guild,c,record,id));assert.match(dm,/Pontuação anterior/);assert.match(dm,/Pontuação atual/);assert.match(dm,/30 pts/);
});
test('resultado oficial notifica everyone quando autorizado',()=>{
 const yes=C.winners(guild,c,{permissionsFor:()=>({has:()=>true})});
 assert.match(yes.content,/^@everyone\n/);assert.deepEqual(yes.allowedMentions,{parse:['everyone']});
 const no=C.winners(guild,c,{permissionsFor:()=>({has:()=>false})});
 assert.deepEqual(no.allowedMentions,{parse:[]});assert.equal(yes.components,undefined);
});
