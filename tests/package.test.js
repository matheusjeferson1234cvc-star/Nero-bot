const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
test('o pacote inclui a entrada, o gerador e o bloqueio das dependências',()=>{
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/nero-discloud.yml'),'utf8');
 assert.match(workflow,/zip .* index.js discloud.config package.json package-lock.json src assets/);
 assert.ok(require('../package-lock.json').packages['node_modules/sharp']);
 assert.ok(fs.existsSync(path.join(root,'src/dm-image.js')));
});
test('oito GIFs animados válidos, com os nomes atuais',()=>{
 for(const m of ['org','policia'])for(const p of ['registro','recrutamento','gestao','bateponto']){
  const f=fs.readFileSync(path.join(root,'assets','banners',`${m}-${p}.gif`));assert.equal(f.toString('ascii',0,6),'GIF89a');assert.ok(f.length>2000);
 }

});
test('Discloud possui configuração Node válida e não empacota token',()=>{
 const s=fs.readFileSync(path.join(root,'discloud.config'),'utf8');assert.match(s,/VERSION=latest/);assert.match(s,/MAIN=index.js/);
 assert.ok(!fs.existsSync(path.join(root,'.env')));
});
