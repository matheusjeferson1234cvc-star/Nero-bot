'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const modules=require('../src/site-module-config');
const role='123456789012345678',channel='223456789012345678',category='323456789012345678';
test('aplica atendimento sem apagar referência do painel nem tickets',()=>{
 const g={neroModules:{panels:{support:{channelId:channel,messageId:'msg123',options:[{label:'Ajuda',value:'ajuda'}]}},tickets:{t1:{id:'t1'}}}};
 const result=modules.apply(g,{support:{title:'Central BOPE',categoryId:category,logChannelId:channel,roleIds:[role],limit:3,deleteDelay:10,mentionStaff:true,allowClaim:true,allowOwnerClose:false,allowTransfer:true,requestRating:false,inactivity:24}});
 assert.equal(result.changed,true);
 assert.equal(g.neroModules.panels.support.title,'Central BOPE');
 assert.equal(g.neroModules.panels.support.channelId,channel);
 assert.equal(g.neroModules.panels.support.messageId,'msg123');
 assert.deepEqual(g.neroModules.panels.support.options,[{label:'Ajuda',value:'ajuda'}]);
 assert.ok(g.neroModules.tickets.t1);
});
test('aplica reuniões, hierarquia, competições, provas e boletins sem tocar no histórico',()=>{
 const g={meetingsV2:{items:{m1:{id:'m1'}},panel:null},hierarchy:{roles:[role],history:[{id:'h1'}]},competitions:{events:{e1:{id:'e1'}},settings:{}},examsV1:{exams:{p1:{id:'p1'}},settings:{}},boletins:{records:[{id:'b1'}]}};
 const cfg={meetings:{noticeChannelId:channel,categoryId:category,reportChannelId:channel},hierarchy:{managerRoles:[role],rankRoles:[role],showEmpty:true,count:false,titleStyle:'title',order:'custom',banner:false,channelId:channel},competitions:{announce:channel,logs:channel,winners:channel,roleIds:[role],dm:false,warn:false},exams:{category,logs:channel,approved:channel,rejected:channel,reviewRoles:[role]},boletins:{prisonChannelId:channel,vehicleChannelId:channel,prisonRoleId:role,vehicleRoleId:role}};
 const result=modules.apply(g,cfg);
 assert.equal(result.changed,true);
 assert.equal(g.meetingsV2.panel.channelId,channel);
 assert.equal(g.meetingsV2.categoryId,category);
 assert.deepEqual(g.hierarchy.roles,[role]);
 assert.deepEqual(g.hierarchy.managerRoles,[role]);
 assert.equal(g.hierarchy.publication.channelId,channel);
 assert.equal(g.competitions.settings.announce,channel);
 assert.equal(g.examsV1.settings.category,category);
 assert.equal(g.boletins.prisonChannelId,channel);
 assert.equal(g.meetingsV2.items.m1.id,'m1');
 assert.equal(g.competitions.events.e1.id,'e1');
 assert.equal(g.examsV1.exams.p1.id,'p1');
 assert.equal(g.boletins.records[0].id,'b1');
});
test('snapshot exporta apenas configurações e round-trip permanece estável',()=>{
 const g={neroModules:{panels:{support:{title:'Atendimento',roleIds:[role],options:[{label:'Ajuda',value:'ajuda'}]}}},meetingsV2:{items:{secret:{id:'secret'}},panel:{channelId:channel},categoryId:category,logs:{report:channel}},hierarchy:{roles:[role],managerRoles:[role],publication:{channelId:channel}},competitions:{settings:{announce:channel,logs:null,winners:null,roleIds:[role],dm:true,warn:true}},examsV1:{settings:{category,logs:channel,approved:null,rejected:null,reviewRoles:[role]}},boletins:{prisonChannelId:channel,records:[{private:true}]}};
 const snap=modules.snapshot(g);
 assert.equal(JSON.stringify(snap).includes('secret'),false);
 assert.equal(JSON.stringify(snap).includes('private'),false);
 const target={};modules.apply(target,snap);
 assert.deepEqual(modules.snapshot(target),snap);
});
test('rejeita IDs malformados e URLs não HTTPS',()=>{
 assert.throws(()=>modules.normalize({meetings:{noticeChannelId:'abc'}}),/inválido/);
 assert.throws(()=>modules.normalize({support:{bannerUrl:'http://example.com/a.png'}}),/HTTPS/);
});
