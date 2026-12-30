'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { MODULES, PANELS, defaultGuild, migrateGuild, cfg } = require('../src/config');

test('os dois módulos oferecem os quatro painéis configuráveis', () => {
  const g = defaultGuild();
  assert.deepEqual(Object.keys(MODULES), ['org', 'policia']);
  assert.deepEqual(Object.keys(PANELS), ['registro','recrutamento','gestao','bateponto']);
  for (const m of Object.keys(MODULES)) {
    for (const p of Object.keys(PANELS)) assert.ok(cfg(g,m,p).title.includes(MODULES[m].label));
  }
});
test('cargos e canais independentes entre Organização e Polícia', () => {
  const g = defaultGuild();
  cfg(g,'org','registro').roles.turnos.noite = '123';
  cfg(g,'org','recrutamento').channels.analises = '345';
  assert.equal(cfg(g,'policia','registro').roles.turnos.noite,null);
  assert.equal(cfg(g,'policia','recrutamento').channels.analises,null);
});
test('plantões e formulários persistem no modelo', () => {
  const g = defaultGuild();
  g.applications.a = {status:'pendente'};
  g.dutyCards.b = {status:'paused'};
  const restored = migrateGuild(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(restored.applications,g.applications);
  assert.deepEqual(restored.dutyCards,g.dutyCards);
});
test('migração mantém fichas e plantões e completa os painéis', () => {
  const g = migrateGuild({duties:{'org:u1':{startedAt:10}},applications:{a:{status:'pendente'}}});
  assert.equal(g.applications.a.status,'pendente');
  assert.equal(g.dutyCards['org:u1'].userId,'u1');
  assert.equal(cfg(g,'policia','gestao').channels.promocoes,null);
  assert.deepEqual(g.movements,{});
});
test('configurações específicas têm precedência sobre os padrões antigos', () => {
  const g = migrateGuild({modules:{org:{roles:{lider:'geral'},channels:{logs:'logs'},
    panelSettings:{registro:{roles:{lider:'especial'},channels:{logs:'registro'}}}}}});
  assert.equal(cfg(g,'org','registro').roles.lider,'especial');
  assert.equal(cfg(g,'org','registro').channels.logs,'registro');
  assert.equal(cfg(g,'org','recrutamento').roles.lider,'geral');
  assert.equal(cfg(g,'org','recrutamento').channels.logs,'logs');
});
