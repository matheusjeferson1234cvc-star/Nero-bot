'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {modulesSnapshot}=require('../src/site-sync');

test('snapshot envia configurações isoladas sem misturar histórico operacional',()=>{
 const g={
  settings:{
   pointMode:'team',timezone:'America/Sao_Paulo',
   panel:{title:'Central de Horas',description:'Painel',published:{channelId:'111111111111111111',messageId:'222222222222222222'}},
   justifications:{reviewChannelId:'333333333333333333',panel:{channelId:'444444444444444444',messageId:'555555555555555555'},panelVisual:{title:'Ausências'}},
   welcome:{join:{enabled:true,channelId:'666666666666666666',roleId:'777777777777777777'}}
  },
  recruitmentV2:{open:true,categoryId:'888888888888888888',questions:['Regra RP'],applications:{private:true},panel:{messageId:'999999999999999999'}},
  examsV1:{settings:{reviewRoles:['123456789012345678']},exams:{},attempts:{secret:true}},
  competitions:{settings:{announce:'234567890123456789',roleIds:['345678901234567890']},events:{private:true}},
  meetingsV2:{categoryId:'456789012345678901',panel:{channelId:'567890123456789012'},logs:{report:'678901234567890123'},items:{}},
  hierarchy:{roles:['789012345678901234'],managerRoles:['890123456789012345'],showEmpty:true,history:[{private:true}],publication:{ids:['901234567890123456']}},
  neroModules:{tickets:{},panels:{support:{title:'Atendimento',categoryId:'012345678901234567',roleIds:['123456789012345679'],channelId:'234567890123456780',messageId:'345678901234567801'}}},
  boletins:{prisonChannelId:'456789012345678902',vehicleChannelId:'567890123456789013',prisonRoleId:'678901234567890124',vehicleRoleId:'789012345678901235',records:[{private:true}],nextPrison:9}
 };
 const snapshot=modulesSnapshot(g);
 assert.equal(snapshot.configs.bateponto.pointMode,'team');
 assert.equal(snapshot.configs.recrutamento.categoryId,'888888888888888888');
 assert.deepEqual(snapshot.configs.provas.reviewRoles,['123456789012345678']);
 assert.equal(snapshot.configs.reunioes.categoryId,'456789012345678901');
 assert.deepEqual(snapshot.configs.hierarquia.roles,['789012345678901234']);
 assert.equal(snapshot.configs.atendimento.title,'Atendimento');
 assert.equal(snapshot.configs.atendimento.channelId,undefined);
 assert.equal(snapshot.configs.competicao.announce,'234567890123456789');
 assert.equal(snapshot.configs.boletins.prisonChannelId,'456789012345678902');
 assert.equal(snapshot.configs.boletins.records,undefined);
 assert.equal(snapshot.configs.boasVindas.join.enabled,true);
 assert.equal(snapshot.configs.metas.source,'site-managed');
 assert.equal(snapshot.configs.bateponto.panel.published,undefined);
 assert.equal(snapshot.configs.bateponto.justifications.panel,undefined);
 assert.equal(snapshot.configs.recrutamento.applications,undefined);
 assert.equal(snapshot.configs.hierarquia.history,undefined);
});
