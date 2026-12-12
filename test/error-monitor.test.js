'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const monitor = require('../src/error-monitor');

test('sanitize oculta segredos comuns', () => {
  const value = monitor.sanitize('DISCORD_TOKEN=abc123 token:xyz987?key=secretvalue');
  assert.doesNotMatch(value, /abc123|xyz987|secretvalue/);
  assert.match(value, /REDACTED/);
});

test('cartão de erro respeita limites de campos do Discord', () => {
  const embed = monitor.embedFor({ source: 'Teste', event: 'test', error: new Error('x'.repeat(3000)) });
  for (const field of embed.toJSON().fields || []) assert.ok(field.value.length <= 1024, field.name + ' excedeu 1024 caracteres');
});
