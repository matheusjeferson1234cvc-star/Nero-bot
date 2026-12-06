'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('src/ui.js','utf8');

test('seletores de canal de justificativa têm finalidade explícita',()=>{
 assert.match(ui,/1\/2 • Canal que recebe os pedidos/);
 assert.match(ui,/2\/2 • Canal do histórico das decisões/);
 assert.match(ui,/Recebe os pedidos enviados pelos membros/);
 assert.match(ui,/Guarda os registros das decisões/);
});

test('histórico separado é opcional e usa canal de análise como padrão',()=>{
 assert.match(ui,/Usa o canal de análise/);
 assert.match(ui,/não precisa configurar um canal de histórico separado/);
});

test('os canais continuam selecionados diretamente na mesma tela',()=>{
 assert.match(ui,/channelSelect\('save:just-review:all'/);
 assert.match(ui,/channelSelect\('save:just-log:all'/);
});
