'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {commands,dateValue,absenceApproved,config,supportPanel,ticketPanel,reportPanel,reportEvent,elapsed}=require('../src/nero-modules');
test('atendimento publica diretamente sem opções slash',()=>{
 const json=commands.map(c=>c.toJSON());
 assert.deepEqual(json.map(c=>c.name),['painelatendimento']);
 assert.equal(json[0].options.length,0);
 assert.equal(json[0].default_member_permissions,'8');
});
test('horário de Brasília, rejeitando datas inválidas e passadas',()=>{
 assert.equal(dateValue('2099-06-15 20:00'),Date.parse('2099-06-15T23:00:00Z'));
 assert.throws(()=>dateValue('2099-02-30 20:00'));
 assert.throws(()=>dateValue('2000-01-01 00:00'));
 assert.throws(()=>dateValue('amanhã'));
});
test('reutiliza somente justificativa aprovada do membro e da data',()=>{
 const g={settings:{timezone:'America/Sao_Paulo'},justifications:{a:{userId:'1',status:'approved',dates:['2099-06-15']},b:{userId:'2',status:'pending',date:'2099-06-15'}}};
 const when=Date.parse('2099-06-15T23:00:00Z');
 assert.equal(absenceApproved(g,'1',when),true);
 assert.equal(absenceApproved(g,'2',when),false);
 assert.equal(absenceApproved(g,'3',when),false);
 assert.equal(absenceApproved(g,'1',when+86400000),false);
});

test('configuração antiga migra cargo, tickets são temporários e não há transcrição',()=>{
 const cfg=config({roleId:'123456789012345678'});
 assert.deepEqual(cfg.roleIds,['123456789012345678']);assert.equal(cfg.deleteDelay,5);assert.equal(cfg.options.length,5);assert.equal(cfg.limit,1);
 const json=supportPanel({iconURL:()=>null},cfg).components[0].toJSON();
 assert.ok(JSON.stringify(json).includes('n41:settings:support'));
 const ticket={id:'abc123',owner:'123456789012345678',assignee:null};
 const open=JSON.stringify(ticketPanel(ticket,cfg).components[0].toJSON());assert.ok(open.includes('n41:claim:abc123'));assert.ok(open.includes('n41:close:abc123'));
 const closed=JSON.stringify(ticketPanel({...ticket,closing:true},cfg).components[0].toJSON());assert.ok(!closed.includes('n41:close:'));
});

test('relatório V2 reúne ações, tempos e não contém conversa nem assunto',()=>{
 const t={id:'abc123',owner:'123456789012345678',createdAt:1000,assignee:null,categoryLabel:'Suporte',subject:'SEGREDO'};
 reportEvent(t,'aberto',t.owner,1000);t.assignee='234567890123456789';reportEvent(t,'claim',t.assignee,61000);reportEvent(t,'release',t.assignee,62000);t.assignee=null;reportEvent(t,'encerrado',t.owner,121000);t.closed=true;t.closedAt=121000;t.closedBy=t.owner;
 assert.equal(t.firstClaimAt,61000);assert.equal(elapsed(t.createdAt,t.firstClaimAt),'1min 0s');
 const payload=reportPanel(t),body=JSON.stringify(payload.components[0].toJSON());
 assert.equal(payload.flags,32768);assert.equal(payload.content,undefined);assert.ok(body.includes('Atendimento assumido'));assert.ok(body.includes('2min 0s'));assert.ok(body.includes('Confirmada'));assert.ok(!body.includes('SEGREDO'));
 for(let i=0;i<30;i++)reportEvent(t,'claim',t.owner,200000+i);
 assert.equal(t.history.length,20);assert.equal(t.firstClaimAt,61000);
});

test('permissões de atendimento: somente dono do servidor ou equipe autorizada assume',()=>{
 const policy=require('../src/nero-modules').ticketPolicy;
 const base={guildOwnerId:'owner',ticketOwnerId:'requester',assigneeId:null,ticketRoleIds:['support'],memberRoleIds:[]};
 assert.equal(policy({...base,userId:'random'}).canClaim,false);
 assert.equal(policy({...base,userId:'attendant',memberRoleIds:['support']}).canClaim,true);
 assert.equal(policy({...base,userId:'owner'}).canClaim,true);
 assert.equal(policy({...base,userId:'requester'}).canClaim,false);
});
test('permissões de fechamento: dono do servidor, responsável atribuído ou solicitante',()=>{
 const policy=require('../src/nero-modules').ticketPolicy;
 const base={guildOwnerId:'owner',ticketOwnerId:'requester',assigneeId:'assignee',ticketRoleIds:['support'],memberRoleIds:['support']};
 assert.equal(policy({...base,userId:'random'}).canClose,false);
 assert.equal(policy({...base,userId:'attendant'}).canClose,false);
 assert.equal(policy({...base,userId:'owner'}).canClose,true);
 assert.equal(policy({...base,userId:'assignee'}).canClose,true);
 assert.equal(policy({...base,userId:'requester'}).canClose,true);
});
test('somente dono do servidor ou responsável atribuído pode liberar e transferir',()=>{
 const policy=require('../src/nero-modules').ticketPolicy;
 const base={guildOwnerId:'owner',ticketOwnerId:'requester',assigneeId:'assignee',ticketRoleIds:['support'],memberRoleIds:['support']};
 assert.equal(policy({...base,userId:'random'}).canManage,false);
 assert.equal(policy({...base,userId:'attendant'}).canManage,false);
 assert.equal(policy({...base,userId:'owner'}).canManage,true);
 assert.equal(policy({...base,userId:'assignee'}).canManage,true);
});

test('cargos atuais respeitam opções privadas, responsáveis e exclusão de @everyone',()=>{
 const {currentTicketRoles}=require('../src/nero-modules');
 const cfg=config({roleId:'geral',responsibleRoleIds:['lider','guild'],options:[{value:'privada',roleIds:['restrito']}]});
 assert.deepEqual(currentTicketRoles(cfg,null,'guild'),['geral','lider']);
 assert.deepEqual(currentTicketRoles(cfg,'privada','guild'),['restrito','lider']);
 assert.deepEqual(currentTicketRoles(cfg,'removida','guild'),['lider']);
});

test('assumir atualiza membro após deferir e ignora cargos revogados do ticket',async t=>{
 const {handle}=require('../src/nero-modules'),store=require('../src/store');
 const ticket={id:'ticket',channelId:'canal',roleIds:['antigo'],assignee:null};
 const root={neroModules:{tickets:{ticket},panels:{support:{roleIds:['atual'],responsibleRoleIds:['lider']}}}};
 t.mock.method(store,'get',()=>root);
 t.mock.method(store,'save',()=>{});
 for(const role of ['antigo','atual','lider']){
  ticket.assignee=null;
  const calls=[];
  const i={client:{user:{id:'bot'}},guildId:'guild',channelId:'canal',customId:'n41:claim:ticket',user:{id:'user'},isChatInputCommand:()=>false,
   guild:{ownerId:'owner',members:{async fetch(opts){calls.push(opts);return {roles:{cache:new Map([[role,true]])}};}}},
   async deferReply(){calls.push('defer');this.deferred=true;},async editReply(){},async followUp(){}};
  assert.equal(await handle(i),true);
  assert.deepEqual(calls,['defer',{user:'user',force:true}]);
  assert.equal(ticket.assignee,role==='antigo'?null:'user');
 }
});
