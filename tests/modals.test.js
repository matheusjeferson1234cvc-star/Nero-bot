'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {ComponentType, TextInputStyle} = require('discord.js');
const modals = require('../src/modals');

function fields(modal) {
  const data = modal.toJSON();
  assert.ok(data.title.length <= 45);
  assert.ok(data.components.length > 0 && data.components.length <= 5);
  return data.components.map(label => label.component);
}

test('registro e última página do recrutamento aceitam um único RG fictício opcional', () => {
  const questions = Array.from({length:5}, (_,i) => ({text:'Pergunta '+i, required:true}));
  const first = fields(modals.recPage('org',0,questions));
  assert.ok(first.every(c => c.type === ComponentType.TextInput));
  for (const modal of [modals.register('org','noite'),modals.recPage('org',1,questions)]) {
    const uploads = fields(modal).filter(c => c.type === ComponentType.FileUpload);
    assert.equal(uploads.length,1);
    assert.equal(uploads[0].required,false);
    assert.equal(uploads[0].min_values,0);
    assert.equal(uploads[0].max_values,1);
  }
});

test('advertência exige motivo dentro dos limites do Discord', () => {
  const [reason] = fields(modals.mgReason('org','warn','123'));
  assert.equal(reason.custom_id,'motivo');
  assert.equal(reason.required,true);
  assert.equal(reason.max_length,400);
});

test('modal de promoção vincula motivo obrigatório ao integrante e módulo', () => {
  const modal = modals.mgReason('policia','promocao','123');
  assert.equal(modal.toJSON().custom_id,'mgReason:policia:promocao:123');
  const [reason] = fields(modal);
  assert.equal(reason.style,TextInputStyle.Paragraph);
  assert.equal(reason.required,true);
});
