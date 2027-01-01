'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),D=require('discord.js');
const {preview,home,confirmation}=require('../src/nero-store');
const {templates}=require('../src/nero-store/templates');
const guild={id:'123456789123456789',ownerId:'owner',name:'**Teste**'};
const data=view=>view.components[0].toJSON().components;
const actions=view=>data(view).flatMap(c=>c.components||[]).map(c=>c.custom_id);
test('banner no topo e oito descrições distintas',()=>{
 const view=home(250),parts=data(view);
 assert.equal(parts[0].items[0].media.url,'attachment://nero-pay.gif');
 assert.ok(require('node:fs').existsSync(view.files[0].attachment));
 assert.equal(new Set(parts.at(-1).components[0].options.map(o=>o.description)).size,8);
 assert.ok(view.flags&D.MessageFlags.Ephemeral);
});
for(const key of Object.keys(templates)){
 test(key+' • prévia sem cobrança, revisão e saldo',()=>{
  const first=actions(preview(key,guild,'owner'));
  assert.deepEqual(first,['nstore:review:'+key,'nstore:reform:'+key,'nstore:details:'+key,'nstore:open']);
  assert.ok(!actions(preview(key,guild,'another')).includes('nstore:reform:'+key));
  const ready=confirmation(key,guild,250);
  assert.ok(actions(ready).some(a=>a.startsWith('nstore:install:'+key+':')));
  assert.match(JSON.stringify(data(ready)),/0,00/);
  assert.deepEqual(actions(confirmation(key,guild,249)),['nstore:open','nstore:pix']);
 });
}
test('reforma dispensa digitação e separa os recursos no arquivo',()=>{
 const plan={guildId:guild.id,guildName:guild.name,channels:[{id:'removed'}],protectedChannels:[{id:'kept'}],roles:[],protectedRoles:[]};
 const view=confirmation('pm',guild,500,{id:'intent',plan,expiresAt:Date.now()+600000});
 assert.deepEqual(actions(view),['nstore:reform-cancel:intent','nstore:reform-approve:intent']);
 const file=JSON.parse(view.files[0].attachment);
 assert.equal(file.excluir.canais[0].id,'removed');
 assert.equal(file.preservar.canais[0].id,'kept');
 assert.doesNotMatch(JSON.stringify(data(view)),/Digite|REFORMULAR 456789/);
});
