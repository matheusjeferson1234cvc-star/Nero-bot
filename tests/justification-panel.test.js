'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('src/ui.js','utf8');
const bot=fs.readFileSync('src/bot.js','utf8');

test('painel público mostra somente o ícone de engrenagem para configurações',()=>{
 assert.match(ui,/button\('just:config','','ButtonStyle\.Secondary','⚙️'\)/);
 assert.doesNotMatch(ui,/button\('just:config','Configurações'/);
});

test('canais de justificativa são selecionados na própria tela de configuração',()=>{
 assert.match(ui,/channelSelect\('save:just-review:all'\)/);
 assert.match(ui,/channelSelect\('save:just-log:all'\)/);
 assert.doesNotMatch(ui,/button\('cfg:just-review'/);
 assert.doesNotMatch(ui,/button\('cfg:just-log'/);
});

test('salvar a aparência mantém o administrador na mesma tela de configurações',()=>{
 assert.match(bot,/ui\.justificationConfig\(s,updated\?/);
});
