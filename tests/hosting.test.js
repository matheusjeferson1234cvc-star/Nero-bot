
'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
test('manifesto Node, entrada e configuração da hospedagem são coerentes',()=>{
 const pkg=require('../package.json');const config=fs.readFileSync(path.join(root,'discloud.config'),'utf8');
 assert.equal(pkg.main,'index.js');assert.equal(pkg.scripts.start,'node index.js');
 for(const field of ['TYPE=bot','MAIN=index.js','VERSION=latest'])assert.ok(config.includes(field));
 for(const dep of ['discord.js','dotenv'])assert.ok(pkg.dependencies[dep]);
});
test('ZIP usa os painéis atuais e os ícones da auditoria',()=>{
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/nero-discloud.yml'),'utf8');
 const zip=workflow.split('\n').find(line=>line.includes('zip -q -r '));
 assert.ok(zip.endsWith(' src assets/paineis assets/log-geral'));
 assert.doesNotMatch(workflow,/make-nero-v43|welcome-card/);
});
test('código não contém um Dockerfile próprio com FROM node:undefined',()=>{
 for(const f of ['Dockerfile','dockerfile'])if(fs.existsSync(path.join(root,f)))assert.ok(!fs.readFileSync(path.join(root,f),'utf8').includes('node:undefined'));
});
