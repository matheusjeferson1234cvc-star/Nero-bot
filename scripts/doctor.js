'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {commands}=require('../src/commands');
const {forGuild}=require('../src/official-status-logic');
const id='123456789012345678';
const official=forGuild(id,commands,id);
if(new Set(official.map(c=>c.name)).size!==official.length)throw Error('Comando duplicado');
for(const name of ['painelregistro','painelrecrutamento','painelbateponto','monitoramento']){
 if(!official.some(c=>c.name===name))throw Error('Comando ausente: '+name);
}
for(const file of fs.readdirSync(path.join(root,'src')).filter(f=>f.endsWith('.js'))){
 require('node:child_process').execFileSync(process.execPath,['--check',path.join(root,'src',file)]);
}
require('./check');
const count=fs.readdirSync(path.join(root,'assets/paineis')).filter(f=>f.endsWith('.gif')).length;
if(count!==24)throw Error('Confira os 24 banners dos painéis');
console.log(official.length+' comandos no servidor oficial e '+count+' GIFs de painel.');
