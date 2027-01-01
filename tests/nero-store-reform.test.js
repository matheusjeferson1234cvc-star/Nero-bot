'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),D=require('discord.js');
const {templates,layout,install,overwrites}=require('../src/nero-store/templates');
const R=require('../src/nero-store/reform');
const O='123456789012345678',G='234567890123456789',B='345678901234567890',T=D.ChannelType,P=D.PermissionFlagsBits;
function mock({failCreate=false,failDelete=false}={}){
 const events=[],roles=new D.Collection(),channels=new D.Collection();let seq=100;
 const me={id:B,permissions:new D.PermissionsBitField(P.Administrator),roles:{cache:new D.Collection()}};
 const guild={id:G,name:'Servidor de teste',ownerId:O,systemChannelId:null,publicUpdatesChannelId:null,rulesChannelId:'rules',afkChannelId:null,safetyAlertsChannelId:null,members:{me,fetchMe:async()=>me},fetch:async()=>guild};
 const role=(id,name,opts={})=>{
  const r={id,name,position:1,managed:false,editable:true,permissions:new D.PermissionsBitField(0n),color:0,...opts,delete:async()=>{events.push('delete-role:'+id);roles.delete(id);}};
  roles.set(id,r);return r;
 };
 const channel=(id,name,opts={})=>{
  const c={id,name,type:T.GuildText,parentId:null,deletable:true,position:1,permissionOverwrites:{cache:new D.Collection()},...opts,delete:async()=>{if(failDelete&&id==='old-text')throw Error('sem acesso');events.push('delete-channel:'+id);channels.delete(id);}};
  channels.set(id,c);return c;
 };
 role(G,'@everyone',{editable:false});const own=role('nero','Nero Bot');me.roles.cache.set(own.id,own);
 role('managed','Integração',{managed:true});role('upper','Dono',{editable:false});role('old-role','Antigo');
 channel('protected-category','Comunidade',{type:T.GuildCategory});channel('rules','Regras exigidas',{parentId:'protected-category'});
 channel('old-category','Categoria antiga',{type:T.GuildCategory});channel('old-text','Texto antigo',{parentId:'old-category'});channel('old-voice','Voz antiga',{type:T.GuildVoice});
 guild.roles={cache:roles,fetch:async()=>roles,create:async(data)=>{events.push('create-role');return role('new-r'+(++seq),data.name,{permissions:new D.PermissionsBitField(data.permissions),color:data.color});}};
 guild.channels={cache:channels,fetch:async()=>channels,create:async(data)=>{events.push('create-channel');if(failCreate)throw Error('limite');return channel('new-c'+(++seq),data.name,{type:data.type,parentId:data.parent||null});}};
 return {guild,events,roles,channels,role,channel};
}
test('todos os modelos têm categorias separadas, recepção pública e auditoria privada; PRF não tem metas',()=>{
 for(const key of Object.keys(templates)){
  const cats=layout(key);assert.equal(cats.length,({'fac-coop':12,familia:7,comunidade:8})[key]??15);assert.equal(cats.some(c=>c.id==='selection'),!['familia','comunidade'].includes(key));
  assert.equal(cats[0].access,'public');assert.equal(cats.find(c=>c.id==='audit').access,'leaders');
  assert.equal(new Set(cats.flatMap(c=>c.channels.map(ch=>ch.id))).size,cats.flatMap(c=>c.channels).length);
 }
 assert.ok(!layout('prf').some(c=>c.channels.some(x=>x.id.includes('metas'))));
 const {guild}=mock(),def=templates['fac-coop'],rs=def.roles.map((name,i)=>({id:'r'+i}));
 const audit=overwrites(guild,def,rs,'leaders',true);
 assert.deepEqual(audit.filter(x=>x.id.startsWith('r')).map(x=>x.id),['r0','r1']);
 assert.ok(audit.find(x=>x.id===G).deny.includes(P.ViewChannel));
 assert.ok(!audit.some(x=>(x.allow||[]).includes(P.Administrator)));
 const registration=overwrites(guild,def,rs,'registration');
 assert.ok(registration.some(x=>x.id==='r'+def.roles.indexOf('Resp. Registro')));
 assert.ok(!registration.some(x=>x.id==='r'+def.roles.indexOf('Resp. Recrutamento')));
});
test('prévia é do dono, preserva cargos do Nero, integrações, hierarquia e categoria de regras',async()=>{
 const {guild}=mock();await assert.rejects(R.preview(guild,'outro'),/dono real/);
 const p=await R.preview(guild,O);
 assert.deepEqual(p.roles.map(x=>x.id),['old-role']);
 assert.deepEqual(p.protectedRoles.map(x=>x.id).sort(),[G,'managed','nero','upper'].sort());
 assert.deepEqual(p.channels.map(x=>x.id),['old-category','old-text','old-voice']);
 assert.deepEqual(p.protectedChannels.map(x=>x.id),['protected-category','rules']);
 assert.equal(R.backup(p).channels.length,5);
});
test('confirmação expira, vincula servidor e usuário e é consumida uma só vez',async()=>{
 const {guild}=mock(),p=await R.preview(guild,O),a=R.makeIntent(p,O,'familia',1000);
 assert.throws(()=>R.getIntent(a.id,{...guild,id:'outro'},O,1001),/expirada|inválida/);
 assert.throws(()=>R.consumeIntent(a.id,guild,O,undefined,1001),/inválida/);
 const stale=R.prepareIntent(a.id,guild,O,1001).approval;
 R.prepareIntent(a.id,guild,O,1001);
 assert.throws(()=>R.consumeIntent(a.id,guild,O,stale,1001),/inválida/);
 assert.equal(R.consumeIntent(a.id,guild,O,a.approval,1001).key,'familia');
 assert.throws(()=>R.consumeIntent(a.id,guild,O,a.approval,1002),/expirada|inválida/);
 const cancelled=R.makeIntent(p,O,'familia');R.cancelIntent(cancelled.id,guild,O);assert.throws(()=>R.getIntent(cancelled.id,guild,O),/expirada|inválida/);
 const b=R.makeIntent(p,O,'familia',1000);assert.throws(()=>R.getIntent(b.id,guild,O,1000+R.TTL),/expirada/);
});
test('mudança após prévia impede qualquer criação ou exclusão',async()=>{
 const {guild,events,channel}=mock(),p=await R.preview(guild,O);channel('new-old','Novo canal');
 await assert.rejects(R.execute(guild,'familia',p,O),/mudou desde a prévia/);
 assert.deepEqual(events,[]);
});
test('reforma cria tudo antes de apagar, protege Nero, integrações, regras e objetos novos',async()=>{
 const {guild,events,roles,channels}=mock(),p=await R.preview(guild,O);
 const result=await R.execute(guild,'fac-coop',p,O,{sourceChannelId:'old-text'});
 assert.equal(result.deletedRoles,1);assert.equal(result.deletedChannels,3);
 assert.ok(events.lastIndexOf('create-channel')<events.findIndex(x=>x.startsWith('delete-')));
 assert.ok(events.indexOf('delete-channel:old-text')<events.indexOf('delete-channel:old-category'));
 assert.ok(events.indexOf('delete-role:old-role')>events.indexOf('delete-channel:old-category'));
 for(const id of ['nero','managed','upper',G,...result.created.roleIds])assert.ok(roles.has(id),id);
 for(const id of ['rules','protected-category',...result.created.channelIds])assert.ok(channels.has(id),id);
 assert.equal(channels.has('old-category'),false);
});
test('falha na construção preserva integralmente os objetos antigos',async()=>{
 const {guild,events,roles,channels}=mock({failCreate:true}),p=await R.preview(guild,O);
 await assert.rejects(R.execute(guild,'familia',p,O),e=>e.reformResult.deletedChannels===0&&e.reformResult.deletedRoles===0);
 assert.ok(!events.some(x=>x.startsWith('delete-')));assert.ok(roles.has('old-role'));assert.ok(channels.has('old-text'));
});
test('mudança na proteção durante a construção interrompe antes de apagar',async()=>{
 const {guild,events,roles}=mock(),p=await R.preview(guild,O);
 const installFn=async(...args)=>{const fresh=await install(...args);guild.members.me.roles.cache.set('old-role',roles.get('old-role'));return fresh;};
 await assert.rejects(R.execute(guild,'familia',p,O,{installFn}),e=>e.reformResult.deletedChannels===0&&e.reformResult.deletedRoles===0);
 assert.ok(!events.some(x=>x.startsWith('delete-')));
});
test('falha na exclusão não prossegue para apagar cargos e mantém relatório novo',async()=>{
 const {guild,events,roles}=mock({failDelete:true}),p=await R.preview(guild,O);
 await assert.rejects(R.execute(guild,'familia',p,O),e=>e.reformResult.deletedRoles===0&&Boolean(e.reformResult.created.reportChannelId));
 assert.ok(!events.some(x=>x.startsWith('delete-role')));assert.ok(roles.has('old-role'));
});
test('instalação aditiva preserva itens antigos e impede duplicação da nova estrutura',async()=>{
 const {guild,events,roles,channels}=mock();await install(guild,'familia');
 assert.ok(roles.has('old-role'));assert.ok(channels.has('old-text'));assert.ok(!events.some(x=>x.startsWith('delete-')));
 await assert.rejects(install(guild,'familia'),/Já existe/);
});

test('falha ao registrar o início da exclusão impede apagar objetos antigos',async()=>{
 const {guild,events}=mock(),p=await R.preview(guild,O);
 const journal=async stage=>{if(stage==='deleting')throw Error('disco indisponível');};
 await assert.rejects(R.execute(guild,'familia',p,O,{journal}),e=>e.reformResult.deletedChannels===0&&e.reformResult.deletedRoles===0);
 assert.ok(!events.some(x=>x.startsWith('delete-')));
});
test('BOPE no celular • somente o dono revisa e confirma sem teclado, sem cobrança duplicada',async t=>{
 const tmp=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'nero-reform-'));
 const env={DATA_DIR:tmp,NERO_STORE_ENABLED:'true',NERO_STORE_TEST_MODE:'true',NERO_STORE_OWNER_ID:O,NERO_STORE_INTERNAL_SECRET:'internal'};
 const prior={...process.env};Object.assign(process.env,env);
 t.after(()=>{for(const k of Object.keys(env)){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];}});
 const store=require('../src/nero-store'),{guild,events,channels}=mock(),calls=[];
 guild.iconURL=()=>null;
 const create=guild.channels.create;
 guild.channels.create=async data=>{
  const c=await create(data);
  c.send=async payload=>{events.push('post:'+c.name);JSON.stringify(payload);return {id:'message'};};
  return c;
 };
 guild.channels.fetch=async id=>id?channels.get(id):channels;
 const sync=require('../src/site-sync');
 for(const name of ['requestUpdate','requestRecruitmentUpdate','pushGuildSettings'])t.mock.method(sync,name,async()=>{});
 t.mock.method(global,'fetch',async(_,opts)=>{
  const {action,stage}=JSON.parse(opts.body);calls.push(stage||action);
  return {ok:true,json:async()=>({balanceCents:1000,start:true,status:'completed'})};
 });
 let payload;
 const click=async customId=>{
  const menu=customId==='nstore:model'||customId.startsWith('nstore:operation:');
  const i={guild,user:{id:O},channelId:'old-text',memberPermissions:new D.PermissionsBitField(P.Administrator),
   message:{flags:new D.MessageFlagsBitField(D.MessageFlags.Ephemeral)},customId,values:[customId.startsWith('nstore:operation:')?'reform':'bope'],
   isChatInputCommand:()=>false,isModalSubmit:()=>false,isStringSelectMenu:()=>menu,isButton:()=>!menu,
   deferUpdate:async()=>{i.deferred=true;},editReply:async p=>{payload=p;},reply:async p=>{payload=p;}};
  await store.handle(i);
  return payload.components[0].toJSON().components.flatMap(x=>x.components||[]).map(x=>x.custom_id);
 };
 guild.ownerId='outro';
 assert.ok(!(await click('nstore:model')).includes('nstore:reform:bope'));
 guild.ownerId=O;
 assert.ok((await click('nstore:model')).includes('nstore:configure:bope'));
 assert.ok((await click('nstore:configure:bope')).includes('nstore:verify:review:bope'));
 assert.ok((await click('nstore:details:bope')).includes('nstore:preview:bope'));
 channels.set('conflict',{type:T.GuildCategory,name:layout('bope')[0].name});
 const blocked=await click('nstore:review:bope');
 assert.ok(!blocked.some(id=>id.startsWith('nstore:install:')));
 assert.deepEqual(calls,[]);
 channels.delete('conflict');
 const review=await click('nstore:operation:bope');
 assert.equal(payload.files[0].name,'inventario.json');
 assert.equal(review.length,2);
 assert.ok(review.some(id=>id.startsWith('nstore:reform-cancel:')));
 const final=review.find(id=>id.startsWith('nstore:reform-final:'));
 assert.ok(final&&final.length<=100);
 assert.deepEqual(calls,['balance']);assert.deepEqual(events,[]);
 await click(final);
 assert.deepEqual(calls,['balance','install_begin','structure','modules','install_complete','balance']);
 assert.ok(events.includes('delete-channel:old-text'));
 assert.equal(events[0],'delete-role:old-role');
 assert.ok(events.some(v=>v.startsWith('post:')));
 assert.ok(channels.has('rules'));
 await click(final);
 assert.equal(calls.filter(x=>x==='install_begin').length,1);
});
test('reforma com limpeza prévia contabiliza a perda de cargos se a construção falhar',async()=>{
 const {guild,events,roles}=mock({failCreate:true});
 const plan=await R.preview(guild,O,'familia');
 await assert.rejects(R.execute(guild,'familia',plan,O,{rolesFirst:true}),e=>e.reformResult.deletedRoles===1&&e.reformResult.deletedChannels===0);
 assert.equal(events[0],'delete-role:old-role');
 for(const id of [G,'nero','managed','upper'])assert.ok(roles.has(id));
});
test('reforma bloqueia criação se a limpeza dos cargos falhar',async()=>{
 const {guild,events,roles}=mock();
 roles.get('old-role').delete=async()=>{throw Error('Discord');};
 const plan=await R.preview(guild,O,'familia');
 await assert.rejects(R.execute(guild,'familia',plan,O,{rolesFirst:true}),/Remoção de cargos interrompida/);
 assert.deepEqual(events,[]);
});
