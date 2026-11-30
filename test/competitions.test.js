'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/competitions');
const guild={name:'Servidor teste',iconURL:()=>null,bannerURL:()=>null};
const c={id:'teste',name:'Semana especial',description:'Evento do RP',criteria:'Organização',days:7,endAt:Date.parse('2099-12-07T23:00:00Z'),status:'active',points:{'123456789012345678':100,'234567890123456789':50},prizes:'Ouro\nPrata\nBronze'};
const serialize=p=>{assert.ok(p.flags&32768);return JSON.stringify(p.components.map(x=>x.toJSON()));};
test('comandos administrativos de competição',()=>{assert.deepEqual(C.commands.map(x=>x.toJSON().name),['painelcompeticao','ranking']);assert.ok(C.commands.every(x=>x.toJSON().default_member_permissions==='8'));});
test('prazo por dia de calendário no horário de Brasília',()=>{assert.equal(C.deadline(7,'20:00',Date.parse('2026-12-01T15:00:00Z')),Date.parse('2026-12-07T23:00:00Z'));assert.throws(()=>C.deadline(1,'10:00',Date.parse('2026-12-01T15:00:00Z')));assert.throws(()=>C.deadline(0,'20:00'));});
test('ranking ordena pontos, omite zero e resolve empate de forma estável',()=>{assert.deepEqual(C.sorted({points:{'1':10,'2':50,'3':0,'4':50}}),[{id:'2',points:50},{id:'4',points:50},{id:'1',points:10}]);});
test('ranking e anúncio V2 sem inscrição',()=>{const r=serialize(C.ranking(guild,c));assert.match(r,/100 pts/);assert.match(r,/🥇/);const p=serialize(C.announcement(guild,c));assert.match(p,/sem inscrição/);assert.match(p,/Organização/);assert.doesNotMatch(p,/nc:publish/);assert.match(serialize(C.announcement(guild,c,true)),/nc:publish/);assert.match(serialize(C.winners(guild,c)),/Campeão/);});
test('configurações e seleção acumulável em V2',()=>{assert.match(serialize(C.settings(guild,{settings:{}})),/nc:channel:announce/);assert.match(serialize(C.pointPanel(guild,c,{ids:[],key:'teste'})),/nc:members:teste/);});

test('formulários usam labels e anexos nativos opcionais',()=>{
 const D=require('discord.js'),m=C.imagesModal(c);
 assert.equal(m.components.length,4);
 assert.equal(m.components[0].type,D.ComponentType.Label);
 for(const x of m.components.slice(0,2)){
  assert.equal(x.component.type,D.ComponentType.FileUpload);
  assert.equal(x.component.required,false);
  assert.equal(x.component.max_values,1);
 }
 const basic=C.modal('save:create:new','Dados da competição',[['name','Nome',100]]);
 assert.equal(basic.components[0].component.type,D.ComponentType.TextInput);
 assert.equal(basic.components[0].component.required,true);
});
test('ranking separa pódio e posições restantes e comprovante mostra saldo anterior e novo',()=>{
 const event={...c,points:{'1':100,'2':80,'3':70,'4':60}};
 const r=serialize(C.ranking(guild,event));
 assert.match(r,/PÓDIO/);assert.match(r,/DEMAIS COLOCADOS/);assert.match(r,/4º/);
 const receipt=serialize(C.pointsReceipt(guild,event,{delta:25,totals:{'1':100},actor:'2',reason:'Participação',id:'registro',at:Date.now()},'1'));
 assert.match(receipt,/75 pts/);assert.match(receipt,/\+25 pts/);assert.match(receipt,/100 pts/);
});

test('cancelamento estorna lote e preserva histórico, sem duplicar',()=>{
 const now=Date.now(),record={id:'orig',ids:['1','2'],delta:25,actor:'3',reason:'Participação',at:now-1,totals:{'1':100,'2':75}};
 const event={...c,status:'active',endAt:now+60000,points:{'1':100,'2':75},records:[record]};
 const rev=C.reverseRecord(event,record,'3','Registro incorreto',now);
 assert.deepEqual(event.points,{'1':75,'2':50});assert.equal(rev.reverses,'orig');assert.equal(record.cancelledAt,now);
 assert.throws(()=>C.reverseRecord(event,record,'3','Duplicado',now));assert.equal(event.records.length,2);
 assert.match(serialize(C.recordPanel(guild,event)),/Cancelado/);
});
test('navegação privada reconhece submissão de formulário vinculado à mensagem',()=>{
 const i={isMessageComponent:()=>false,isModalSubmit:()=>true,isFromMessage:()=>true,message:{flags:{has:()=>true}}};
 assert.equal(C.privateOrigin(i),true);
 assert.equal(C.privateOrigin({...i,isFromMessage:()=>false}),false);
});
test('seleção permite remover pessoas, cancelar e confirmar registro',()=>{
 const q={ids:['123456789012345678'],key:'teste',delta:25,reason:'Participação'};
 const p=serialize(C.pointPanel(guild,c,q));assert.match(p,/nc:unselect:teste/);assert.match(p,/nc:abortpoints:teste/);
 assert.match(serialize(C.pointConfirm(guild,c,q)),/nc:commitpoints:teste/);
});
