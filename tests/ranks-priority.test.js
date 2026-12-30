'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {migrateGuild,cfg}=require('../src/config');

test('migração prioriza ranking específico, depois bate-ponto e depois geral por nível',()=>{
 const g=migrateGuild({modules:{org:{
  roles:{rank1:'geral1',rank2:'geral2',rank3:'geral3'},
  panelSettings:{
   plantao:{roles:{rank1:'ponto1',rank2:'ponto2'}},
   ranking:{roles:{rank1:'ranking1'}}
  }
 }}});
 assert.deepEqual(cfg(g,'org','bateponto').roles.rank,['ranking1','ponto2','geral3']);
 assert.deepEqual(cfg(g,'policia','bateponto').roles.rank,[null,null,null]);
});
