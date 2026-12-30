'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {ComponentType, ChannelType, MessageFlags} = require('discord.js');
const ui = require('../src/ui');
const {defaultSettings, SHIFTS} = require('../src/core');

function components(payload) {
  assert.ok(payload.flags & MessageFlags.IsComponentsV2);
  const items = payload.components[0].toJSON().components;
  assert.ok(items.length > 0 && items.length <= 10);
  return items;
}
function buttons(payload) {
  return components(payload).flatMap(item => item.components || []);
}

test('painéis públicos referenciam os GIFs anexados', () => {
  for (const [panel,name] of [[ui.panel({}),'central-de-ponto.gif'],[ui.justificationPanel(),'justificacao-dark.gif']]) {
    assert.equal(panel.files[0].name,name);
    const gallery = components(panel).find(c => c.type === ComponentType.MediaGallery);
    assert.equal(gallery.items[0].media.url,'attachment://'+name);
  }
});

test('cada turno permite configurar cargos, responsáveis e logs separadamente', () => {
  for (const shift of Object.keys(SHIFTS)) {
    const ids = buttons(ui.shiftConfig(defaultSettings(),shift)).map(c => c.custom_id);
    for (const action of ['hours','roles','super','log']) assert.ok(ids.includes('cfg:'+action+':'+shift));
  }
});

test('personalização do cabeçalho mantém as ações de ponto', () => {
  const panel = ui.panel({title:'Turno Alfa'});
  assert.ok(components(panel).some(c => c.content?.includes('Turno Alfa')));
  const ids = buttons(panel).map(c => c.custom_id);
  for (const id of ['bp:toggle','bp:pause','bp:mine','bp:ranking']) assert.ok(ids.includes(id));
});

test('menu da central identifica cargos, canais e logs com emojis', () => {
  const menu = buttons(ui.config(defaultSettings()));
  for (const id of ['cfg:service','cfg:logs','cfg:presence','cfg:audit']) {
    assert.ok(menu.find(c => c.custom_id === id)?.emoji?.name);
  }
});

test('somente advertência ativa permite revogação', () => {
  const warning = {id:'W1',userId:'123',shift:'noite',date:'2026-12-01',level:1,reason:'Teste'};
  for (const status of ['active','revoked']) {
    const actions = buttons(ui.warningLog({...warning,status}));
    assert.equal(actions.some(c => c.custom_id === 'warn:revoke:W1'),status === 'active');
  }
});

test('seletores permitem limpar cargos e restringem canais a texto', () => {
  const [role] = ui.roleSelect('roles',3).toJSON().components;
  const [channel] = ui.channelSelect('logs').toJSON().components;
  assert.equal(role.type,ComponentType.RoleSelect);
  assert.equal(role.min_values,0);
  assert.equal(role.max_values,3);
  assert.deepEqual(channel.channel_types,[ChannelType.GuildText]);
  assert.equal(channel.max_values,1);
});

test('convites e gerenciamento de equipe aparecem somente no modo equipe', () => {
  for (const mode of ['individual','team']) {
    const ids = buttons(ui.panel({},mode)).map(c => c.custom_id);
    for (const id of ['bp:team','bp:invites']) assert.equal(ids.includes(id),mode === 'team');
    assert.ok(ids.includes('bp:config'));
  }
});
