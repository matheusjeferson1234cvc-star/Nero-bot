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
 assert.equal(panel.flags,F.IsComponentsV2);assert.equal(panel.components[0].toJSON().components.length,4);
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
 const i={guild:g,guildId:g.id,memberPermissions:{has:()=>true},commandName:'boasvindas',isChatInputCommand:()=>!i.customId,reply:p=>payload=p,update:p=>payload=p};
 const ui=()=>JSON.stringify(payload.components[0].toJSON());
 await welcome.handle(i);
 for(const key of ['join','leave','invites','boost','audit'])assert(ui().includes('wel:open:'+key));
 assert.match(ui(),/Log Geral/);
 i.customId='wel:open:audit';
 await welcome.handle(i);
 for(const key of ['ga:canal','ga:eventos','ga:off','wel:back'])assert(ui().includes(key));
 i.customId='wel:back';await welcome.handle(i);
 assert.match(ui(),/wel:open:audit/);
 assert(!ui().includes('ga:canal'));
 i.memberPermissions.has=()=>false;i.customId='wel:open:audit';await welcome.handle(i);
 assert.equal(payload.flags,F.Ephemeral);assert.match(payload.content,/administradores/);
});
