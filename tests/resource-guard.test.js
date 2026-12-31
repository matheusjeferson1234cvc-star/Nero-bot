'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('discord.js'),guard=require('../src/resource-guard'),store=require('../src/store'),core=require('../src/core');
const G='123456789012345678',C='223456789012345678',OTHER='323456789012345678',R='423456789012345678',M='523456789012345678';
const err=code=>Object.assign(new Error('Discord failure'),{code});
function example(){
 const g=core.defaultGuild();
 g.settings.presenceLogChannelId=C;g.settings.auditChannelId=OTHER;
 g.settings.shifts.manha.logChannelId=C;g.settings.shifts.manha.roleIds=[R,OTHER];
 g.settings.welcome.join={enabled:true,channelId:C,message:'Bem-vindo'};
 g.settings.panel.published={channelId:C,messageId:M};
 g.registration={settings:{logChannelId:C,approvedRoleIds:[R],nicknameTag:'TAG'},records:{id:{logChannelId:C,roleId:R,messageId:M}},panel:{channelId:OTHER,messageId:M}};
 g.recruitmentV2={categoryId:C,reportChannelId:OTHER,approvedRoleIds:[R],applications:{a:{channelId:C}},updatedAt:'2026-01-01T00:00:00Z'};
 g.hierarchy={adminPanels:{[C]:M,[OTHER]:M},publication:{channelId:C,ids:[M]}};
 g.neroModules={panels:{support:{categoryId:C,channelId:OTHER,messageId:M,options:[{categoryId:C,roleIds:[R]}]}},tickets:{a:{channelId:C}}};
 g.boletins={prisonRoleId:R,prisonChannelId:C,outputChannelId:OTHER,records:[{channelId:C}]};
 return g;
}
const sync=()=>require('../src/site-sync');
function mockStore(t,g){
 t.mock.method(store,'peek',()=>g);const saved=t.mock.method(store,'save',()=>{});
 t.mock.method(sync(),'requestUpdate',()=>true);t.mock.method(sync(),'requestRecruitmentUpdate',()=>true);
 return saved;
}
test('canal excluído desconfigura referências operacionais, mantém histórico e os outros canais',()=>{
 const g=example(),r=guard.prune(g,'channel',C);
 assert.ok(r.count>5);assert.equal(r.recruitmentChanged,true);
 assert.equal(g.settings.presenceLogChannelId,null);
 assert.equal(g.settings.shifts.manha.logChannelId,null);
 assert.equal(g.settings.auditChannelId,OTHER);
 assert.equal(g.settings.welcome.join.enabled,false);
 assert.deepEqual(g.settings.panel.published,{channelId:null,messageId:null});
 assert.equal(g.registration.settings.logChannelId,null);
 assert.equal(g.registration.settings.nicknameTag,'TAG');
 assert.equal(g.registration.records.id.logChannelId,C);
 assert.equal(g.hierarchy.publication,null);
 assert.deepEqual(g.hierarchy.adminPanels,{[OTHER]:M});
 assert.equal(g.neroModules.panels.support.options[0].categoryId,null);
 assert.equal(g.neroModules.tickets.a.channelId,C);
 assert.equal(g.recruitmentV2.applications.a.channelId,C);
 assert.equal(g.boletins.outputChannelId,null);
 assert.equal(guard.prune(g,'channel',C).count,0);
});
test('mensagem apagada só limpa o ID associado ao canal correto',()=>{
 const g=example();guard.prune(g,'message',M,OTHER);
 assert.equal(g.registration.panel.channelId,OTHER);
 assert.equal(g.registration.panel.messageId,null);
 assert.equal(g.settings.panel.published.messageId,M);
 assert.deepEqual(g.hierarchy.adminPanels,{[C]:M});
 assert.equal(g.registration.records.id.messageId,M);
});
test('cargo excluído não apaga outros cargos nem transforma boletim restrito em acesso público',()=>{
 const g=example();guard.prune(g,'role',R);
 assert.deepEqual(g.settings.shifts.manha.roleIds,[OTHER]);
 assert.deepEqual(g.registration.settings.approvedRoleIds,[]);
 assert.equal(g.boletins.prisonRoleId,null);
 assert.equal(g.boletins.prisonRoleIdDeleted,true);
});
test('50001, 50013, 404 genérico e erro transitório preservam configuração; 10003 persiste uma vez',t=>{
 const g=example(),saved=mockStore(t,g),guild={id:G,client:{}};
 for(const e of [err(50001),err(50013),{status:404},err(502),err(10008)])assert.equal(guard.clearOnError(guild,'channel',C,e),0);
 assert.equal(g.settings.presenceLogChannelId,C);
 assert.equal(saved.mock.callCount(),0);
 assert.ok(guard.clearOnError(guild,'channel',C,err(10003))>0);
 assert.equal(guard.clearOnError(guild,'channel',C,err(10003)),0);
 assert.equal(saved.mock.callCount(),1);
});
test('revisão pendente do site não reaplica canal comprovadamente excluído, nem apaga outro sem acesso',async()=>{
 const raw={presenceLogChannelId:C,auditChannelId:OTHER,modules:{registration:{logChannelId:C,approvedRoleIds:[R]},hierarchy:{channelId:C,rankRoles:[R]},meetings:{noticeChannelId:C}}};
 const guild={id:G,channels:{cache:new Map(),fetch:async id=>{throw err(id===C?10003:50001);}},roles:{cache:new Map([[R,{}]])}};
 const result=await guard.cleanIncoming(guild,raw);
 assert.equal(result.changed,true);
 assert.equal(raw.presenceLogChannelId,C);
 assert.equal(result.config.presenceLogChannelId,null);
 assert.equal(result.config.auditChannelId,OTHER);
 assert.equal(result.config.modules.registration.logChannelId,null);
 assert.deepEqual(result.config.modules.registration.approvedRoleIds,[R]);
 assert.equal(result.config.modules.hierarchy.channelId,null);
 assert.equal(result.config.modules.meetings.noticeChannelId,null);
});
test('permissões exigidas são exibidas em português e não removem canais válidos',async t=>{
 const g=example(),saved=mockStore(t,g),me={permissions:{has:()=>false}};
 const channel={guildId:G,isTextBased:()=>true,send:()=>{},permissionsFor:()=>({has:p=>p===D.PermissionFlagsBits.ViewChannel})};
 const guild={id:G,members:{me},channels:{cache:new Map([[C,channel]])},roles:{cache:new Map()}};
 let payload;
 const i={guild,reply:async p=>{payload=p;}};
 assert.equal(await guard.warn(i,'Registro',[guard.channel(C,'Análise'),guard.guildPerms('ManageRoles','ManageNicknames')]),true);
 const body=payload.components[0].toJSON().components[0].content;
 assert.match(body,/Enviar mensagens/);assert.match(body,/Gerenciar cargos/);assert.match(body,/Gerenciar apelidos/);
 assert.ok(payload.flags&D.MessageFlags.Ephemeral);
 assert.equal(g.registration.settings.logChannelId,C);assert.equal(saved.mock.callCount(),0);
});
test('configuração opcional vazia não impede uso',async()=>{
 const guild={id:G,members:{me:{permissions:{has:()=>true}}},roles:{cache:new Map()},channels:{cache:new Map()}};
 assert.deepEqual(await guard.issues(guild,[guard.category(null,'Categoria',{optional:true}),guard.role(null,'Recrutador',{optional:true})]),[]);
});
test('scan não remove cache ausente por indisponibilidade e limpa cargo inexistente confirmado',async t=>{
 const g=example();mockStore(t,g);
 const guild={id:G,client:{},channels:{cache:new Map(),fetch:async()=>{throw err(50001);}},roles:{cache:new Map([[OTHER,{}]]),fetch:async()=>null}};
 await guard.scan(guild);
 assert.equal(g.settings.presenceLogChannelId,C);
 assert.deepEqual(g.settings.shifts.manha.roleIds,[OTHER]);
 assert.equal(g.boletins.prisonRoleIdDeleted,true);
});
test('último cargo de uma opção privada removido não concede acesso à equipe geral',()=>{
 const g=example(),support=g.neroModules.panels.support;
 support.roleIds=[OTHER];support.options[0].value='privado';
 guard.prune(g,'role',R);
 assert.equal(support.options[0].roleIdsDeleted,true);
 assert.deepEqual(require('../src/nero-modules').currentTicketRoles(require('../src/nero-modules').config(support),'privado',G),[]);
});
