'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/competitions');
const guild={name:'Servidor teste',iconURL:()=>null,bannerURL:()=>null};
const c={id:'teste',name:'Semana especial',description:'Evento do RP',criteria:'Organização',days:7,endAt:Date.parse('2099-12-07T23:00:00Z'),status:'active',points:{'123456789012345678':100,'234567890123456789':50},prizes:'Ouro\nPrata\nBronze'};
const serialize=p=>{assert.ok(p.flags&32768);return JSON.stringify(p.components.map(x=>x.toJSON()));};
test('comandos administrativos de competição',()=>{assert.deepEqual(C.commands.map(x=>x.toJSON().name),['painelcompeticao','ranking']);assert.ok(C.commands.every(x=>x.toJSON().default_member_permissions==='8'));});
test('prazo por dia de calendário no horário de Brasília',()=>{assert.equal(C.deadline(7,'20:00',Date.parse('2026-12-01T15:00:00Z')),Date.parse('2026-12-07T23:00:00Z'));assert.throws(()=>C.deadline(1,'10:00',Date.parse('2026-12-01T15:00:00Z')));assert.throws(()=>C.deadline(0,'20:00'));});
test('ranking ordena pontos, inclui zero e resolve empate de forma estável',()=>{assert.deepEqual(C.sorted({points:{'1':10,'2':50,'3':0,'4':50}}),[{id:'2',points:50},{id:'4',points:50},{id:'1',points:10},{id:'3',points:0}]);});
test('ranking e anúncio V2 sem inscrição',()=>{const r=serialize(C.ranking(guild,c));assert.match(r,/100 pts/);assert.match(r,/🥇/);const p=serialize(C.announcement(guild,c));assert.match(p,/sem inscrição/);assert.match(p,/Organização/);assert.doesNotMatch(p,/nc:publish/);assert.match(serialize(C.announcement(guild,c,true)),/nc:publish/);assert.match(serialize(C.winners(guild,c)),/Campeão/);});
test('configurações e seleção acumulável em V2',()=>{assert.match(serialize(C.settings(guild,{settings:{}})),/nc:channel:announce/);assert.match(serialize(C.pointPanel(guild,c,{ids:[],key:'teste'})),/nc:members:teste/);});

test('formulário de imagens usa upload nativo, separado dos cargos',()=>{
 const D=require('discord.js'),m=C.imagesModal(c);
 assert.equal(m.components.length,4);
 for(const x of m.components.slice(0,2)){assert.equal(x.type,D.ComponentType.Label);assert.equal(x.component.type,D.ComponentType.FileUpload);assert.equal(x.component.required,false);}
 assert.doesNotMatch(JSON.stringify(m),/Link HTTPS|participantIds/);
 const preview=serialize(C.announcement(guild,{...c,name:'🏆 Semana especial',days:1,participantRoleIds:['123456789012345678']},true));
 assert.match(preview,/1 dia/);assert.doesNotMatch(preview,/1 dias|🏆 🏆/);assert.match(preview,/nc:participants:teste/);assert.match(preview,/nc:roleids:teste/);
});
test('formulário vinculado ao painel privado mantém mensagem original',()=>{
 const i={isMessageComponent:()=>false,isModalSubmit:()=>true,isFromMessage:()=>true,message:{flags:{has:()=>true}}};
 assert.equal(C.privateOrigin(i),true);assert.equal(C.privateOrigin({...i,isFromMessage:()=>false}),false);
});
