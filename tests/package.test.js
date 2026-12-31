const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
test('o pacote inclui a entrada, o gerador e o bloqueio das dependências',()=>{
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/nero-discloud.yml'),'utf8');
 assert.match(workflow,/zip .* index.js discloud.config package.json package-lock.json src assets/);
 assert.ok(require('../package-lock.json').packages['node_modules/sharp']);
 assert.ok(fs.existsSync(path.join(root,'src/dm-image.js')));
});
test('os banners entregues pelo bot correspondem aos anexos',()=>{
 const panelGif=require('../src/panel-gif');
 for(const name of fs.readdirSync(path.join(root,'assets','paineis'))){
  const asset=panelGif(path.basename(name,'.gif'));
  assert.equal(asset.name,'nero-'+name);
  assert.equal(asset.attachment,path.join(root,'assets','paineis',name));
 }
});
test('Discloud possui configuração Node válida e não empacota token',()=>{
 const s=fs.readFileSync(path.join(root,'discloud.config'),'utf8');assert.match(s,/VERSION=latest/);assert.match(s,/MAIN=index.js/);
 assert.ok(!fs.existsSync(path.join(root,'.env')));
});
