'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const D=require('discord.js');
const {ComponentType:C}=D;
const ui=require('../src/ui');
const recruitment=require('../src/recruitment-v2');
const registration=require('../src/registration');
const meeting=require('../src/meeting-form');
const competitions=require('../src/competitions');
const exams=require('../src/exams');
const support=require('../src/nero-modules');
const metas=require('../src/metas');
const guild={id:'123456789012345678',name:'Servidor RP',iconURL:()=>null};
const settings=require('../src/core').defaultGuild().settings;

function inspectPanel(payload){
 assert.ok(payload.flags & D.MessageFlags.IsComponentsV2);
 const ids=new Set(),nodes=[],files=new Map((payload.files||[]).map(f=>[f.name,f.attachment]));
 function visit(node){
  nodes.push(node);
  if(node.custom_id){
   assert.ok(node.custom_id.length<=100,node.custom_id);
   assert.ok(!ids.has(node.custom_id),'Ação duplicada '+node.custom_id);
   ids.add(node.custom_id);
  }
  if(node.type===C.ActionRow){
   const buttons=node.components.every(child=>child.type===C.Button);
   assert.ok(node.components.length>0&&node.components.length<=(buttons?5:1));
  }
  if(node.type===C.StringSelect)assert.ok(node.options.length>0&&node.options.length<=25);
  for(const item of node.items||[]){
   const url=item.media.url;
   if(!url.startsWith('attachment://'))continue;
   const name=url.slice('attachment://'.length);
   assert.ok(files.has(name),'Anexo ausente '+name);
   const file=files.get(name);
   if(typeof file==='string')assert.ok(fs.statSync(file).size>0);
  }
  for(const child of node.components||[])visit(child);
  if(node.accessory)visit(node.accessory);
 }
 for(const builder of payload.components)visit(builder.toJSON?builder.toJSON():builder);
 assert.ok(nodes.length>0&&nodes.length<=40,'Total de componentes V2 '+nodes.length);
 return {ids,nodes};
}
function inspectModal(modal){
 const data=(modal.toJSON?modal:new D.ModalBuilder(modal)).toJSON();
 assert.ok(data.title.length<=45&&data.custom_id.length<=100);
 assert.ok(data.components.length>=1&&data.components.length<=5);
 const fields=data.components.map(row=>row.component||row.components[0]);
 assert.equal(new Set(fields.map(field=>field.custom_id)).size,fields.length);
 return Object.fromEntries(fields.map(field=>[field.custom_id,field]));
}

test('painéis públicos usam os builders do Discord e resolvem os anexos locais',async()=>{
 const exam={...exams.validateExam({name:'Avaliação',description:'Responda no ticket.',questions:'Questão 1\nQuestão 2',minutes:30,roles:[]}),id:'abc',open:true};
 for(const payload of [ui.panel(settings.panel,'team'),ui.panel(settings.panel,'individual'),
  ui.justificationPanel(),recruitment.publicPanel({open:true},guild),
  registration.publicPanel(guild,{}),
  support.supportPanel(guild,{}),await metas.panel({},guild),exams.publicPanel(exam)]){
  assert.ok(inspectPanel(payload).ids.size>0);
 }
});

test('configurações e turnos respeitam os limites dos componentes V2',()=>{
 const panels=[ui.config,ui.mandatoryConfig,ui.logsConfig,ui.notificationsConfig,ui.presenceConfig,ui.modeConfig,ui.justificationConfig];
 for(const build of panels)inspectPanel(build(settings));
 for(const shift of Object.keys(settings.shifts))inspectPanel(ui.shiftConfig(settings,shift));
 inspectPanel(competitions.settings(guild,{settings:{roleIds:[]}}));
});

test('paginação de convites apresenta até 25 nomes e mantém cada candidato uma vez',()=>{
 const candidates=Array.from({length:51},(_,index)=>({id:String(index),label:'Nome '+index,desc:'Noite'}));
 const values=[];
 for(const page of [0,1,2]){
  const {ids,nodes}=inspectPanel(ui.candidateView({page,candidates,kind:'draft',key:'abc',selected:[],shift:'noite'}));
  assert.ok(ids.has('draft:send'));
  values.push(...nodes.find(node=>node.type===C.StringSelect).options.map(o=>o.value));
 }
 assert.deepEqual(values,candidates.map(c=>c.id));
});

test('modais reais preservam os requisitos de anexo e seleção',async t=>{
 for(const required of [false,true]){
  const fields=inspectModal(recruitment.candidateModal({requireImage:required}));
  assert.equal(fields.rpImage.required,required);
  assert.equal(fields.rpImage.min_values,Number(required));
 }
 inspectModal(recruitment.bannerModal());
 assert.equal(inspectModal(competitions.imagesModal({id:'abc',image:'banner'})).image.required,false);
 const creation=inspectModal(meeting.meetingModal(C,D.TextInputStyle,D.ChannelType));
 assert.equal(creation.roles.max_values,25);
 assert.deepEqual(creation.voice.channel_types,[D.ChannelType.GuildVoice]);
 let modal;
 const roleId='223456789012345678',channelId='323456789012345678',everyone={},bot={permissions:{has:()=>true}};
 t.mock.method(require('../src/store'),'get',()=>({registration:{settings:{logChannelId:channelId,approvedRoleIds:[roleId]}}}));
 const configuredGuild={...guild,members:{me:bot},roles:{everyone,cache:new Map([[roleId,{id:roleId,editable:true,permissions:{has:()=>false}}]])},channels:{cache:new Map([[channelId,{guildId:guild.id,isTextBased:()=>true,send:()=>{},permissionsFor:m=>({has:()=>m!==everyone})}]])}};
 await registration.handle({guild:configuredGuild,customId:'nero-reg:apply',user:{id:'test'},isChatInputCommand:()=>false,isButton:()=>true,showModal:async value=>{modal=value;}});
 const fields=inspectModal(modal);
 assert.equal(fields.evidence.required,true);
 assert.equal(fields.evidence.max_values,1);
 assert.equal(fields.whatsapp.required,true);
});

test('o comando de registro respeita o banner e o título salvos mesmo sem ícone',async t=>{
 const store=require('../src/store');
 const custom={bannerUrl:'https://example.org/reg.gif',panelTitle:'Registro da unidade',panelDescription:'Preencha o formulário.'};
 const data={registration:{settings:custom}};
 t.mock.method(store,'get',()=>data);
 t.mock.method(store,'save',()=>{});
 let message;
 const channel={id:'channel',isTextBased:()=>true,send:async payload=>{message=payload;return {id:'message'};}};
 await registration.handle({guild,channel,commandName:'painelregistro',isChatInputCommand:()=>true,
  options:{getChannel:()=>channel},deferReply:async()=>{},editReply:async()=>{},
  memberPermissions:{has:p=>p===D.PermissionFlagsBits.Administrator}}, {user:{id:'bot'}});
 const {nodes}=inspectPanel(message);
 assert.equal(nodes.find(n=>n.type===C.MediaGallery).items[0].media.url,custom.bannerUrl);
 assert.ok(nodes.some(n=>n.content?.includes(custom.panelTitle)));
 assert.deepEqual(data.registration.panel,{channelId:'channel',messageId:'message'});
});

test('reuniões, hierarquia e boletins mantêm a mídia padrão e personalizada sem exceder limites V2',async()=>{
 const meetings=require('../src/meeting-v2'),hierarchy=require('../src/hierarchy'),boletins=require('../src/boletins-ui');
 for(const bannerUrl of [null,'https://example.org/painel.gif']){
  for(const payload of [meetings.main({items:{},bannerUrl}),await hierarchy.panel({bannerUrl}),boletins.panel(bannerUrl)]){
   const {nodes,ids}=inspectPanel(payload);assert.ok(ids.size>0);
   if(bannerUrl)assert.equal(nodes.find(n=>n.type===C.MediaGallery).items[0].media.url,bannerUrl);
  }
 }
 inspectPanel(boletins.config({records:[]}));
});

test('abas de boas-vindas e painel de competições abrem com as interações reais, sem publicar ou salvar',async t=>{
 const store=require('../src/store'),welcome=require('../src/welcome');
 const g={...guild,members:{me:{permissions:{has:()=>true}}},roles:{everyone:{}},channels:{cache:new Map()}};
 const data=require('../src/core').defaultGuild();
 t.mock.method(store,'get',()=>data);t.mock.method(store,'save',()=>assert.fail('Consulta não deve salvar'));
 const replies=[],interaction={guild:g,guildId:g.id,memberPermissions:{has:()=>true},
  isChatInputCommand:()=>false,reply:async p=>replies.push(p),update:async p=>replies.push(p),
  deferUpdate:async()=>{},editReply:async p=>replies.push(p)};
 await welcome.handle({...interaction,isChatInputCommand:()=>true,commandName:'boasvindas'});
 for(const kind of ['join','leave','invites','boost'])await welcome.handle({...interaction,customId:'wel:open:'+kind});
 assert.equal(replies.length,5);for(const p of replies)assert.ok(inspectPanel(p).ids.size);
 const logs=require('../src/guild-audit');
 inspectPanel(logs.panel(g,{channelId:null,events:logs.keys}));
 let competition;
 await competitions.handle({...interaction,isChatInputCommand:()=>true,commandName:'painelcompeticao',isMessageComponent:()=>false,isModalSubmit:()=>false,isButton:()=>false,isStringSelectMenu:()=>false,
  deferReply:async function(){this.deferred=true},editReply:async p=>{competition=p}});
 assert.ok(inspectPanel(competition).ids.has('nc:settings'));
 const status=require('../src/official-status');
 inspectPanel(status.render({discord:'online',site:'online',checkedAt:Date.now(),ping:22},false,{siteUrl:'https://nero.discloud.dev/'}));
});
