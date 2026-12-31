'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {AuditLogEvent:A,Events:E,MessageFlags:F}=require('discord.js');
const ga=require('../src/guild-audit');
const guildId='111111111111111111',dest='222222222222222222',actor='333333333333333333',target='444444444444444444';
function fixture(){
 const client=new EventEmitter(),sent=[],cfg={channelId:dest,events:ga.keys};
 const g={id:guildId,roles:{everyone:{}},members:{me:{permissions:{has:()=>true}}},channels:{cache:new Map()}};
 const c={guildId,id:dest,type:0,permissionsFor:r=>({has:()=>r===g.members.me}),send:async p=>{p.components[0].toJSON();sent.push(p)}};
 g.channels.cache.set(dest,c);
 client.user={id:'555555555555555555'};client.guilds={cache:new Map([[guildId,g]])};
 const drain=ga.install(client,()=>cfg);
 return {g,c,cfg,client,drain,sent};
}
const entry=(action,changes=[])=>({action,changes,id:'123',targetId:target,executorId:actor,createdTimestamp:1700000000000});
test('comando administrativo e painel V2',async()=>{
 const {g,cfg}=fixture();
 assert.equal(ga.command.toJSON().default_member_permissions,'8');
 const panel=ga.panel(g,cfg);
 assert.equal(panel.flags,F.IsComponentsV2);assert.match(JSON.stringify(panel.components[0].toJSON()),/ga:preview/);
 let reply;
 await ga.handle({commandName:'logs-gerais',memberPermissions:{has:()=>false},reply:p=>reply=p});
 assert.equal(reply.flags,F.Ephemeral);
});
test('adição e remoção independentes, deduplicação e menções desativadas',async()=>{
 const {g,client,drain,sent}=fixture();
 const e=entry(A.MemberRoleUpdate,['$add','$remove'].map(key=>({key,new:[{id:target,name:'@everyone'}]})));
 for(let i=0;i<2;i++)client.emit(E.GuildAuditLogEntryCreate,e,g);
 await drain();assert.equal(sent.length,2);
 assert.notEqual(sent[0].components[0].toJSON().accent_color,sent[1].components[0].toJSON().accent_color);
 assert.deepEqual(sent[0].allowedMentions.parse,[]);assert(!JSON.stringify(sent).includes('@everyone'));
});
test('apelido inclui antes, depois e responsável do Discord',()=>{
 const [row]=ga.audit(entry(A.MemberUpdate,[{key:'nick',old:'Antigo',new:'Novo'}]));
 const raw=JSON.stringify(ga.card(row));
 for(const x of ['Antigo','Novo',actor,target])assert(raw.includes(x));
});
test('eventos administrativos, categoria, alterações de permissão e castigo',()=>{
 for(const a of [A.RoleCreate,A.RoleUpdate,A.RoleDelete,A.GuildUpdate,A.ChannelCreate,A.ChannelDelete,A.ChannelUpdate,A.ChannelOverwriteCreate,A.ChannelOverwriteUpdate,A.ChannelOverwriteDelete,A.MemberKick,A.MemberBanAdd,A.MemberBanRemove]){
  assert(ga.card(ga.audit(entry(a))[0]).components[0].toJSON());
 }
 assert.equal(ga.audit(entry(A.ChannelCreate,[{key:'type',new:4}]))[0].title,'Categoria criada');
 assert.equal(ga.audit(entry(A.RoleUpdate,[{key:'permissions',old:'0',new:'8'}]))[0].kind,'permissoes');
 assert.equal(ga.audit(entry(A.MemberUpdate,[{key:'communication_disabled_until',new:null}]))[0].kind,'moderacao');
});
test('voz sem registrar entrada ou saída de membros',async()=>{
 const {client,sent,g,drain}=fixture();
 for(const e of [E.GuildMemberAdd,E.GuildMemberRemove])assert.equal(client.listenerCount(e),0);
 for(const channelId of ['a','b'])client.emit(E.VoiceStateUpdate,{channelId:'a'},{guild:g,id:target,channelId});
 await drain();assert.equal(sent.length,1);
});
test('mensagens sem conteúdo, inclusive exclusão sem cache, sem loop',async()=>{
 const {client,sent,drain}=fixture();
 for(const t of ['MESSAGE_UPDATE','MESSAGE_DELETE','MESSAGE_DELETE_BULK']){
  for(const channel_id of [dest,actor])client.emit(E.Raw,{t,d:{guild_id:guildId,channel_id,edited_timestamp:'2026-12-01',content:'SEGREDO',id:target,ids:[target]}});
 }
 await drain();assert.equal(sent.length,3);assert(!JSON.stringify(sent).includes('SEGREDO'));
});
test('bloqueia canal público, canal de outro servidor, evento desligado e pausa',async()=>{
 const {g,c,cfg,client,drain,sent}=fixture();
 const emit=async()=>{client.emit(E.VoiceStateUpdate,{channelId:null},{channelId:actor,id:target,guild:g});await drain()};
 c.guildId=actor;await emit();c.guildId=g.id;
 cfg.events=['cargos'];await emit();cfg.events=ga.keys;
 cfg.channelId=null;await emit();cfg.channelId=dest;
 c.permissionsFor=()=>({has:()=>true});await emit();assert.equal(sent.length,0);
});
test('sincronização aplica canais e filtros de forma independente por servidor',()=>{
 const core=require('../src/core'),web=require('../src/web-config');
 const a=core.defaultGuild(),b=core.defaultGuild(),guildAudit={channelId:dest,events:['apelidos']};
 web.apply(a,{guildAudit},1);
 assert.deepEqual(a.settings.guildAudit,guildAudit);
 assert(!b.settings.guildAudit?.channelId);
 assert.throws(()=>web.apply(a,{guildAudit:{channelId:dest,events:['saida']}},2));
});
test('Boas-vindas abre Log Geral e volta ao menu sem publicar',async()=>{
 const welcome=require('../src/welcome'),{g}=fixture();
 let payload;
 const i={guild:g,guildId:g.id,memberPermissions:{has:()=>true},commandName:'boasvindas',isChatInputCommand:()=>!i.customId,reply:p=>payload=p,update:p=>payload=p,
  deferUpdate:async()=>{i.deferred=true;},editReply:p=>{assert(i.deferred);payload=p;}};
 const ui=()=>JSON.stringify(payload.components[0].toJSON());
 await welcome.handle(i);
 for(const key of ['join','leave','invites','boost','audit'])assert(ui().includes('wel:open:'+key));
 assert.match(ui(),/Log Geral/);
 i.customId='wel:open:audit';
 await welcome.handle(i);
 for(const key of ['ga:canal','ga:eventos','ga:off','wel:back'])assert(ui().includes(key));
 assert.equal(payload.files[0].name,'nero-logs-gerais.gif');
 assert.match(ui(),/attachment:\/\/nero-logs-gerais\.gif/);
 i.deferred=false;i.customId='wel:back';await welcome.handle(i);
 assert.deepEqual(payload.attachments,[]);
 assert.match(ui(),/wel:open:audit/);
 assert(!ui().includes('ga:canal'));
 i.memberPermissions.has=()=>false;i.customId='wel:open:audit';await welcome.handle(i);
 assert.equal(payload.flags,F.Ephemeral);assert.match(payload.content,/administradores/);
});
test('cartões V2 usam miniatura local nas nove categorias e data compacta',()=>{
 for(const kind of ga.keys){
  const row={kind,tone:'edit',title:'Teste',lines:['Canal'],actor,at:1700000000000};
  const data=ga.card(row),json=data.components[0].toJSON();
  assert.equal(json.components[0].accessory.media.url,'attachment://'+data.files[0].name);
  assert.equal(data.files[0].attachment.readUInt32BE(0),0x89504e47);
  const plain=ga.card(row,false);
  assert(!plain.files);
  assert.match(JSON.stringify(plain.components[0].toJSON()),/<t:1700000000:t>/);
 }
});
test('exclusão sem cache exibe o ID uma vez e não atribui a ação',async()=>{
 const {client,sent,drain}=fixture();
 client.emit(E.Raw,{t:'MESSAGE_DELETE',d:{guild_id:guildId,channel_id:actor,id:target}});
 await drain();
 const json=JSON.stringify(sent[0].components[0].toJSON());
 assert.equal(json.split(target).length,2);
 assert.doesNotMatch(json,/Responsável/);
});
test('rejeição do anexo tenta cartão simples, falha ambígua não duplica',async()=>{
 const {client,g,c,drain}=fixture(),calls=[];
 c.send=async p=>{calls.push(!!p.files);if(p.files)throw {code:calls.length===1?50013:'ETIMEDOUT'}};
 for(const id of ['1','2'])client.emit(E.GuildAuditLogEntryCreate,{...entry(A.MemberBanAdd),id},g);
 await drain();assert.deepEqual(calls,[true,false,true]);
});

test('menu mostra três grupos, destino atual, avisos e opções com descrição',()=>{
 const {g,cfg,c}=fixture();
 const ui=ga.panel(g,cfg).components[0].toJSON();
 const raw=JSON.stringify(ui);
 for(const title of ['Membros','Estrutura','Atividade','9 de 9','Ativo'])assert(raw.includes(title));
 const controls=ui.components.flatMap(v=>v.components||[]);
 const menu=controls.find(v=>v.custom_id==='ga:eventos');
 assert.equal(menu.options.length,9);
 assert(menu.options.every(o=>o.default&&o.emoji.name&&o.description));
 assert.equal(controls.find(v=>v.custom_id==='ga:canal').default_values[0].id,dest);
 g.members.me.permissions.has=()=>false;
 assert.match(JSON.stringify(ga.panel(g,cfg)),/Ver registro de auditoria/);
 c.permissionsFor=()=>({has:()=>true});
 assert.match(JSON.stringify(ga.panel(g,cfg)),/Verifique o canal/);
});
test('prévia privada com e sem anexo não publica no canal',async()=>{
 const {g,sent}=fixture();
 for(const allowed of [true,false]){
  let preview;
  await ga.handle({customId:'ga:preview',guild:g,user:{id:actor},memberPermissions:{has:()=>true},
   appPermissions:{has:()=>allowed},reply:p=>preview=p});
  assert.equal(preview.flags,F.IsComponentsV2|F.Ephemeral);
  assert.equal(!!preview.files,allowed);
  assert.match(JSON.stringify(preview.components[0].toJSON()),/Prévia/);
 }
 assert.equal(sent.length,0);
});
