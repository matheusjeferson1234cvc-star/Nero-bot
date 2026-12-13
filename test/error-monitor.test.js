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
  const embed = monitor.embedFor({ source: 'Gateway Discord', event: 'shardReconnecting', error: new Error('x'.repeat(3000)) });
  for (const field of embed.toJSON().fields || []) assert.ok(field.value.length <= 1024, field.name + ' excedeu 1024 caracteres');
});

test('cartão identifica claramente falha encaminhada pelo Nero Site', () => {
  const json = monitor.embedFor({ system: 'NERO SITE', source: 'API /api/health', event: 'healthCheckFailed', forwardedBy: 'Nero Bot • Recebimento de alertas', error: new Error('API indisponível') }).toJSON();
  assert.equal(json.title, '🚨 ALERTA DE ERRO • NERO SITE');
  assert.ok(json.fields.some(field => field.name === 'Sistema afetado' && field.value === 'NERO SITE'));
  assert.ok(json.fields.some(field => field.name === 'Origem técnica' && field.value === 'API /api/health'));
  assert.ok(json.fields.some(field => field.name === 'Encaminhado por' && field.value.includes('Nero Bot')));
});

test('reconexão temporária do shard é estado informativo, não alerta crítico', () => {
  const { EventEmitter } = require('node:events');
  const client = new EventEmitter();
  const previousWarn = console.warn, previousInfo = console.info;
  const processHandlers = {
    unhandledRejection: process.listeners('unhandledRejection'),
    uncaughtException: process.listeners('uncaughtException')
  };
  const warnings = [], infos = [];
  console.warn = (...args) => warnings.push(args.join(' '));
  console.info = (...args) => infos.push(args.join(' '));
  try {
    monitor.install(client);
    client.emit('shardReconnecting', 0);
    client.emit('shardReady', 0);
    client.emit('shardResume', 0, 3);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Shard 0 tentando reconectar/);
    assert.equal(infos.length, 2);
    assert.match(infos[0], /Shard 0 pronto/);
    assert.match(infos[1], /recuperado; eventos reproduzidos: 3/);
  } finally {
    console.warn = previousWarn;
    console.info = previousInfo;
    for (const event of ['unhandledRejection', 'uncaughtException']) {
      for (const listener of process.listeners(event)) {
        if (!processHandlers[event].includes(listener)) process.removeListener(event, listener);
      }
    }
  }
});
