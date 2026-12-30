'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const modules=require('../src/site-module-config');
const role='123456789012345678',channel='223456789012345678',category='323456789012345678';
test('atendimento recebe ajustes sem apagar painel, opções existentes ou tickets',()=>{
 const g={neroModules:{panels:{support:{channelId:channel,messageId:'msg123',options:[{label:'Ajuda',value:'ajuda',emoji:'🎫',roleIds:[role],categoryId:category}]}},tickets:{t1:{id:'t1'}}}};
 modules.apply(g,{support:{title:'Central BOPE',categoryId:category,logChannelId:channel,roleIds:[role],limit:3,deleteDelay:10,mentionStaff:true,allowClaim:true,allowOwnerClose:false,allowTransfer:true,requestRating:false,inactivity:24}});
 assert.equal(g.neroModules.panels.support.title,'Central BOPE');assert.equal(g.neroModules.panels.support.channelId,channel);assert.equal(g.neroModules.panels.support.messageId,'msg123');assert.deepEqual(g.neroModules.panels.support.options,[{label:'Ajuda',value:'ajuda',emoji:'🎫',roleIds:[role],categoryId:category}]);assert.ok(g.neroModules.tickets.t1);
});
test('reuniões, hierarquia, competições, provas e boletins recebem configurações sem apagar histórico',()=>{
 const g={meetingsV2:{items:{m1:{id:'m1'}},panel:null},hierarchy:{roles:[role],history:[{id:'h1'}]},competitions:{events:{e1:{id:'e1'}},settings:{}},examsV1:{exams:{p1:{id:'p1'}},settings:{}},boletins:{records:[{id:'b1'}]}};
 const cfg={meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:channel},hierarchy:{managerRoles:[role],rankRoles:[role],showEmpty:true,count:false,titleStyle:'normal',order:'manual',banner:false,channelId:channel},competitions:{announce:channel,logs:channel,winners:channel,roleIds:[role],dm:false,warn:false},exams:{category,logs:channel,approved:channel,rejected:channel,reviewRoles:[role]},boletins:{prisonChannelId:channel,vehicleChannelId:channel,prisonRoleId:role,vehicleRoleId:role,bannerUrl:'https://example.com/banner.png'}};
 modules.apply(g,cfg);
 assert.equal(g.meetingsV2.panel.channelId,channel);assert.equal(g.meetingsV2.categoryId,category);assert.deepEqual(g.hierarchy.roles,[role]);assert.deepEqual(g.hierarchy.managerRoles,[role]);assert.equal(g.hierarchy.siteChannelId,channel);assert.equal(g.competitions.settings.announce,channel);assert.equal(g.competitions.settings.dm,false);assert.equal(g.examsV1.settings.category,category);assert.equal(g.boletins.prisonChannelId,channel);assert.equal(g.boletins.bannerUrl,'https://example.com/banner.png');assert.equal(g.boletins.siteRefreshPending,true);assert.equal(g.meetingsV2.items.m1.id,'m1');assert.equal(g.competitions.events.e1.id,'e1');assert.equal(g.examsV1.exams.p1.id,'p1');assert.equal(g.boletins.records[0].id,'b1');
});
test('snapshot exporta apenas configurações e permite reaplicar sem duplicar registros',()=>{
 const g={neroModules:{panels:{support:{title:'Atendimento',roleIds:[role],options:[{label:'Ajuda',value:'ajuda'}]}}},meetingsV2:{items:{secret:{id:'secret'}},panel:{channelId:channel},categoryId:category,logs:{report:channel}},hierarchy:{roles:[role],managerRoles:[role],publication:{channelId:channel}},competitions:{settings:{announce:channel,logs:null,winners:null,roleIds:[role],dm:true,warn:true,banner:{private:'image'}}},examsV1:{settings:{category,logs:channel,approved:null,rejected:null,reviewRoles:[role]}},boletins:{prisonChannelId:channel,records:[{private:true}]}};
 const snap=modules.snapshot(g);assert.equal(JSON.stringify(snap).includes('secret'),false);assert.equal(JSON.stringify(snap).includes('private'),false);
 const target={};modules.apply(target,snap);assert.deepEqual(modules.snapshot(target),snap);
});
test('valida cargos e canais no servidor antes de aceitar a sincronização',()=>{
 const cfg=modules.normalize({support:{categoryId:category,logChannelId:channel,roleIds:[role]}});
 assert.doesNotThrow(()=>modules.assertResources(cfg,[{id:role,managed:false}], [{id:channel,type:0},{id:category,type:4}], '999999999999999999'));
 assert.throws(()=>modules.assertResources(cfg,[],[{id:channel,type:0},{id:category,type:4}],'999999999999999999'),/cargo inválido/);
 assert.throws(()=>modules.assertResources(cfg,[{id:role,managed:false}],[{id:channel,type:0}],'999999999999999999'),/canal ou categoria inválida/);
});
test('rejeita IDs malformados e URLs não HTTPS',()=>{assert.throws(()=>modules.normalize({meetings:{noticeChannelId:'abc'}}),/inválido/);assert.throws(()=>modules.normalize({support:{bannerUrl:'http://example.com/a.png'}}),/HTTPS/);});

test('sincroniza advertências sem apagar cartões ou pendências existentes',()=>{
 const r1='423456789012345678',r2='523456789012345678',r3='623456789012345678';
 const g={hierarchy:{roles:[],managerRoles:[],discipline:{cards:[{id:'adv1'}],pending:{user:{id:'pending'}},roleIds:[null,null,null]}}};
 const config={hierarchy:{managerRoles:[],rankRoles:[],showEmpty:false,count:true,titleStyle:'upper',order:'discord',banner:true,channelId:null,warnings:{enabled:true,managerRoles:[role],roleIds:[r1,r2,r3],publicationChannelId:channel}}};
 modules.apply(g,config);
 assert.equal(g.hierarchy.discipline.enabled,true);assert.deepEqual(g.hierarchy.discipline.roleIds,[r1,r2,r3]);assert.equal(g.hierarchy.discipline.publicationChannelId,channel);assert.equal(g.hierarchy.discipline.legacyJustificationsMigrated,true);assert.equal(g.hierarchy.discipline.cards[0].id,'adv1');assert.equal(g.hierarchy.discipline.pending.user.id,'pending');
 assert.deepEqual(modules.snapshot(g).hierarchy.warnings.roleIds,[r1,r2,r3]);
});

test('publicação da Central de Reuniões é uma solicitação idempotente e não expõe IDs no snapshot',()=>{
 const g={meetingsV2:{items:{m1:{id:'m1'}},panel:{channelId:channel,messageId:'msg1'},logs:{}}};
 const request='nero-publish-20261210-abc123';
 const cfg=modules.normalize({meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:channel,publishRequestId:request}});
 const first=modules.apply(g,cfg);
 assert.equal(first.changed,true);
 assert.equal(g.meetingsV2.panel.sitePublishPending,true);
 assert.equal(g.meetingsV2.sitePublishRequestId,request);
 delete g.meetingsV2.panel.sitePublishPending;
 const second=modules.apply(g,cfg);
 assert.equal(second.changed,false);
 assert.equal(g.meetingsV2.panel.sitePublishPending,undefined);
 const snapshot=modules.snapshot(g);
 assert.equal(snapshot.meetings.publishRequestId,null);
 assert.equal(JSON.stringify(snapshot).includes(request),false);
 assert.equal(g.meetingsV2.items.m1.id,'m1');
});

test('aplica e exporta banners independentes sem misturar servidores nem apagar histórico',()=>{
 const urls={support:'https://assets.example.com/support.png',meetings:'https://assets.example.com/meetings.webp',hierarchy:'https://assets.example.com/hierarchy.jpg',competitions:'https://assets.example.com/competitions.gif',boletins:'https://assets.example.com/boletins.png'};
 const g={neroModules:{panels:{support:{channelId:channel,messageId:'support-msg'}}},meetingsV2:{items:{m1:{id:'m1'}},panel:{channelId:channel},logs:{}},hierarchy:{roles:[role],adminPanels:{[channel]:'hierarchy-msg'}},competitions:{settings:{},events:{e1:{id:'e1'}}},boletins:{records:[{id:'b1'}]}};
 const cfg={support:{bannerUrl:urls.support},meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:channel,bannerUrl:urls.meetings},hierarchy:{managerRoles:[],rankRoles:[role],showEmpty:false,count:true,titleStyle:'upper',order:'discord',banner:true,bannerUrl:urls.hierarchy,channelId:channel},competitions:{announce:channel,logs:channel,winners:channel,roleIds:[role],dm:true,warn:true,bannerUrl:urls.competitions},boletins:{prisonChannelId:channel,vehicleChannelId:channel,prisonRoleId:role,vehicleRoleId:role,bannerUrl:urls.boletins}};
 modules.apply(g,cfg);
 assert.equal(g.neroModules.panels.support.bannerUrl,urls.support);
 assert.equal(g.meetingsV2.bannerUrl,urls.meetings);
 assert.equal(g.meetingsV2.panel.sitePublishPending,true);
 assert.equal(g.hierarchy.bannerUrl,urls.hierarchy);
 assert.equal(g.hierarchy.sitePanelRefreshPending,true);
 assert.equal(g.competitions.settings.bannerUrl,urls.competitions);
 assert.equal(g.boletins.bannerUrl,urls.boletins);
 const snap=modules.snapshot(g);
 for(const key of Object.keys(urls))assert.equal(snap[key==='support'?'support':key].bannerUrl,urls[key]);
 assert.equal(g.meetingsV2.items.m1.id,'m1');assert.equal(g.competitions.events.e1.id,'e1');assert.equal(g.boletins.records[0].id,'b1');
});
test('remover banner do site restaura o padrão sem preservar a URL antiga da hierarquia',()=>{
 const g={hierarchy:{bannerUrl:'https://assets.example.com/old.png',roles:[],managerRoles:[],banner:true},meetingsV2:{panel:{},items:{},logs:{},bannerUrl:'https://assets.example.com/old.png'}};
 modules.apply(g,{hierarchy:{managerRoles:[],rankRoles:[],showEmpty:false,count:true,titleStyle:'upper',order:'discord',banner:true,bannerUrl:null,channelId:null},meetings:{noticeChannelId:null,categoryId:null,reportChannelId:null,bannerUrl:null}});
 assert.equal(g.hierarchy.bannerUrl,null);
 assert.equal(g.hierarchy.sitePanelRefreshPending,true);
 assert.equal(g.meetingsV2.bannerUrl,null);
 assert.equal(g.meetingsV2.panel.sitePublishPending,true);
});


test('registro mantém TAG, nome e ID sem separador pontuação',()=>{
 const cfg=modules.normalize({registration:{nicknameTag:'BOPE',nicknameTemplate:'[{tag}] {name} | {id}'}});
 assert.equal(cfg.registration.nicknameTemplate,'『{tag}』 {name} {id}');
 assert.equal(cfg.registration.nicknameTag,'BOPE');
 assert.equal(cfg.registration.nicknameTemplate.includes('{id}'),true);
});

test('ignora entradas nulas nas coleções Discord ao validar recursos',()=>{
 const cfg=modules.normalize({support:{categoryId:category,logChannelId:channel,roleIds:[role]}});
 assert.doesNotThrow(()=>modules.assertResources(cfg,[null,{id:role,managed:false}],[null,{id:channel,type:0},{id:category,type:4}], '999999999999999999'));
});

test('Atendimento sincroniza responsáveis e remoção explícita de cargos por opção',()=>{
 const g={};
 const option={value:'ajuda',label:'Ajuda'};
 modules.apply(g,{support:{options:[{...option,roleIds:[role],categoryId:category}]}});
 modules.apply(g,{support:{responsibleRoleIds:[role],options:[{...option,roleIds:[],categoryId:null}]}});
 const {support}=modules.snapshot(g);
 assert.deepEqual(support.responsibleRoleIds,[role]);
 assert.deepEqual(support.options[0].roleIds,[]);
 assert.equal(support.options[0].categoryId,null);
});
