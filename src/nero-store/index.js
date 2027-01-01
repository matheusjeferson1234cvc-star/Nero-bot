'use strict';
const D=require('discord.js');
const crypto=require('node:crypto');
const {templates,missing,install,channelNames,layout}=require('./templates');
const reform=require('./reform');
const {Ephemeral,IsComponentsV2}=D.MessageFlags;
// A homologação é o modo padrão, mas a pausa explícita continua funcionando.
const testFlag=value=>['','true','1','yes','on'].includes(String(value??'').trim().toLowerCase());
const config=(env=process.env)=>({enabled:testFlag(env.NERO_STORE_ENABLED),testMode:testFlag(env.NERO_STORE_TEST_MODE),owner:String(env.NERO_STORE_OWNER_ID||env.BOT_OWNER_DISCORD_ID||'').trim(),secret:String(env.NERO_STORE_INTERNAL_SECRET||env.BOT_SYNC_SECRET||'').trim(),url:String(env.NERO_STORE_PUBLIC_URL||env.NERO_BOT_API||env.CENTRAL_API_URL||'https://nero.discloud.dev').trim().replace(/\/+$/,'').replace(/\/api$/i,'')});
const command=new D.SlashCommandBuilder().setName('nero-store').setDescription('Nero Pay • carteira e loja de modelos de servidores').addBooleanOption(o=>o.setName('publicar').setDescription('Publicar o painel da loja neste canal'));
const money=n=>(Number(n)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const uuidFrom=s=>{const h=crypto.createHash('sha256').update(String(s)).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32)};
const amount=s=>{const t=String(s).trim().replace(',','.');if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(t))return null;const cents=Math.round(Number(t)*100);return cents>=1000&&cents<=1000000?cents:null};
const button=(id,label,style=D.ButtonStyle.Secondary)=>new D.ButtonBuilder().setCustomId('nstore:'+id).setLabel(label).setStyle(style);
const row=(...components)=>new D.ActionRowBuilder().addComponents(...components);
const txt=s=>new D.TextDisplayBuilder().setContent(s);
const line=()=>new D.SeparatorBuilder().setDivider(true);
function panel(title,body,rows=[],ephemeral=true){
 const c=new D.ContainerBuilder().setAccentColor(0x7c3aed).addTextDisplayComponents(txt('## 🛒 | '+title),txt(body));
 if(rows.length)c.addSeparatorComponents(line()).addActionRowComponents(...rows);
 return {components:[c],flags:ephemeral?IsComponentsV2|Ephemeral:IsComponentsV2,allowedMentions:{parse:[]}};
}
async function api(i,action,data={},c=config()){
 if(!c.secret)throw Error('Integração do Nero Pay ainda não configurada.');
 const u=new URL(c.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('URL do Nero Pay inválida.');
 const r=await fetch(c.url+'/api/nero-store',{method:'POST',headers:{'Content-Type':'application/json','X-Nero-Store-Secret':c.secret},body:JSON.stringify({action,userId:i.user.id,testMode:true,...data}),signal:AbortSignal.timeout(45000)});
 let response;try{response=await r.json()}catch{throw Error('Nero Pay indisponível (HTTP '+r.status+').');}
 if(!r.ok)throw Error(String(response.error||'Nero Pay indisponível.').slice(0,300));
 return response;
}
function home(balance){
 const select=new D.StringSelectMenuBuilder().setCustomId('nstore:model').setPlaceholder('Escolha um modelo de servidor').addOptions(Object.entries(templates).map(([value,t])=>({label:t.label,value,description:'R$ 2,50 • instalar ou reformular'})));
 const view=panel('NERO PAY','### Sua carteira de teste\n**Saldo fictício:** '+money(balance)+'\n**Instalação ou reformulação:** R$ 2,50 por servidor\n**Recarga mínima:** R$ 10,00\n-# Homologação exclusiva do proprietário. Nenhuma cobrança real.',[row(select),row(button('pix','Recarregar via Pix',D.ButtonStyle.Primary),button('open','Atualizar saldo'),button('overview','Histórico e gestão'))]);
 view.files=[{attachment:require('node:path').join(__dirname,'../../assets/paineis/nero-pay.gif'),name:'nero-pay.gif'}];
 view.components[0].addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-pay.gif')));
 return view;
}
function modal(){
 return new D.ModalBuilder().setCustomId('nstore:pixmodal').setTitle('Nero Pay • Pix de teste').addComponents(
 row(new D.TextInputBuilder().setCustomId('amount').setLabel('Valor em reais (mín. R$ 10)').setStyle(D.TextInputStyle.Short).setRequired(true).setMaxLength(8)),
 row(new D.TextInputBuilder().setCustomId('email').setLabel('E-mail do pagador de teste').setStyle(D.TextInputStyle.Short).setRequired(true).setMaxLength(180)));
}
const isStore=i=>i.isChatInputCommand?.()&&i.commandName==='nero-store'||(i.isButton?.()||i.isStringSelectMenu?.()||i.isModalSubmit?.())&&i.customId?.startsWith('nstore:');
const authorized=(i,c)=>c.enabled&&c.testMode&&/^\d{17,20}$/.test(c.owner)&&i.user.id===c.owner&&i.memberPermissions?.has(D.PermissionFlagsBits.Administrator);
function accessMessage(i,c){
 if(!i.memberPermissions?.has(D.PermissionFlagsBits.Administrator))return 'Nero Pay: este comando exige permissão de administrador.';
 if(!/^\d{17,20}$/.test(c.owner))return 'Nero Pay desconfigurado: defina NERO_STORE_OWNER_ID (ou BOT_OWNER_DISCORD_ID) no bot e no site.';
 if(i.user.id!==c.owner)return 'Nero Pay: acesso de homologação restrito ao proprietário.';
 const pending=[];
 if(!c.enabled)pending.push('NERO_STORE_ENABLED=true');
 if(!c.testMode)pending.push('NERO_STORE_TEST_MODE=true');
 if(!c.secret)pending.push('NERO_STORE_INTERNAL_SECRET (ou BOT_SYNC_SECRET)');
 if(pending.length)return 'Nero Pay em homologação: confira as variáveis no bot e no site: '+pending.join(', ')+'. Nenhuma cobrança real está ativa.';
 return null;
}
async function reportReform(i,channelId,message){
 const suffix=channelId?'\nRelatório: <#'+channelId+'>':'';
 let sent=false;
 if(channelId){
  try{const channel=await i.guild.channels.fetch(channelId);if(channel?.send){await channel.send({content:message,allowedMentions:{parse:[]}});sent=true;}}catch{}
 }
 try{await i.editReply({content:message+(sent?suffix:''),allowedMentions:{parse:[]}});}catch{}
}
const pending=require('./recovery').ledger();
async function recover(){
 const c=config();
 if(c.enabled&&c.testMode&&c.secret)await pending.recover(api,c.owner);
}
async function build(i,key,id,options){
 const checkpoint=(stage,resources)=>api(i,'checkpoint',{id,stage,resources:{roleIds:resources.roleIds,channelIds:resources.channelIds}});
 let created;
 try{
  pending.save(id,i.user.id,'install_fail');
  created=await install(i.guild,key,options);
  await checkpoint('structure',created);
 }catch(e){
  if(e.installPartial)await checkpoint('partial',e.installPartial).catch(()=>{});
  throw e;
 }
 try{
  await i.editReply('Estrutura criada • Publicando painéis e vinculando os módulos…').catch(()=>{});
  await require('./modules').configure(i.guild,key,created,i.user.id);
  await checkpoint('modules',created);
  return created;
 }catch(cause){
  const e=Error('Falha ao configurar os módulos. Confira os canais criados antes de repetir.',{cause});
  e.installPartial=created;throw e;
 }
}
async function handle(i){
 if(!isStore(i))return false;
 const c=config();
 const access=accessMessage(i,c);
 if(access){await i.reply({content:access,flags:Ephemeral});return true;}
 try{
  if(i.isChatInputCommand()&&i.options.getBoolean('publicar')){
   if(!i.channel?.send)throw Error('Canal inválido.');
   const p=i.channel.permissionsFor?.(i.guild.members.me);
   if(!p?.has(D.PermissionFlagsBits.ViewChannel)||!p.has(D.PermissionFlagsBits.SendMessages))throw Error('Faltam as permissões Ver canais e Enviar mensagens para publicar a loja.');
   await i.deferReply({flags:Ephemeral});
   await i.channel.send(panel('NERO STORE','Modelos de servidores e carteira Nero Pay.\n-# Modo de homologação: exclusivo do proprietário.',[row(button('open','Abrir loja',D.ButtonStyle.Primary))],false));
   await i.editReply('Painel de teste publicado.');return true;
  }
  if(i.isButton()&&i.customId==='nstore:overview'){
   await i.deferReply({flags:Ephemeral});
   const {payments:p,jobs:j,balanceCents,history,errors}=await api(i,'overview');
   const lines=[
    'Créditos fictícios **'+money(balanceCents)+'** • Recebido em teste '+money(p.total),
    'Pix • '+p.approved+' aprovados / '+p.pending+' pendentes',
    'Instalações • '+j.completed+' concluídas / '+j.running+' em andamento / '+j.failed+' estornadas',
    '### Últimas movimentações',
    ...(history||[]).map(t=>'<t:'+Math.floor(Date.parse(t.created_at)/1000)+':d> '+money(t.delta_cents)+' • '+t.idempotency_key),
    '### Falhas recentes',
    ...(errors||[]).map(e=>e.template+' • servidor '+e.guild_id+' • '+e.id)
   ];
   const view=panel('Gestão • Homologação',lines.join('\n'),[row(button('open','Carteira'))]);
   view.flags=IsComponentsV2;await i.editReply(view);return true;
  }
  if(i.isButton()&&i.customId==='nstore:pix'){await i.showModal(modal());return true;}
  if(i.isStringSelectMenu()&&i.customId==='nstore:model'){
   const key=i.values[0];if(!templates[key])throw Error('Modelo inválido.');
   const missingPerms=missing(i.guild);if(missingPerms.length)throw Error('Faltam permissões: '+missingPerms.join(', ')+'.');
   const operation=crypto.randomUUID(),groups=layout(key);
   const choices=[button('install:'+key+':'+operation,'Instalar sem apagar',D.ButtonStyle.Success)];
   if(i.guild.ownerId===i.user.id)choices.push(button('reform:'+key,'Reformular servidor',D.ButtonStyle.Danger));
   await i.reply(panel('Escolher instalação','**Servidor:** '+i.guild.name+'\n**Modelo:** '+templates[key].label+'\n**Valor:** R$ 2,50 fictícios\n**Nova estrutura:** '+groups.length+' categorias, '+channelNames(key).length+' canais e '+templates[key].roles.length+' cargos.\n'+groups.map(g=>'• '+g.name+' ('+g.channels.length+')').join('\n')+'\n\n**Instalar sem apagar:** mantém a estrutura atual.\n**Reformular:** substitui canais e cargos antigos, sujeito à confirmação do dono do servidor. Nenhum dinheiro real será cobrado.',[row(...choices),row(button('open','Voltar'))]));return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform:')){
   const key=i.customId.split(':')[2];if(!templates[key])throw Error('Modelo inválido.');
   reform.ownerOnly(i.guild,i.user.id);
   await i.deferReply({flags:Ephemeral});
   const plan=await reform.preview(i.guild,i.user.id),intent=reform.makeIntent(plan,i.user.id,key);
   const protectedList=[...plan.protectedRoles.map(x=>'• Cargo: '+x.name+' — '+x.reason),...plan.protectedChannels.map(x=>'• Canal: '+x.name+' — '+x.reason)];
   const info=panel('Reformular servidor','**Servidor:** '+plan.guildName+' (`'+plan.guildId+'`)\n**Modelo:** '+templates[key].label+'\n**Exclusão definitiva:** '+plan.channels.length+' canal(is)/categorias e '+plan.roles.length+' cargo(s). O histórico, mensagens, anexos e atribuições dos cargos excluídos não poderão ser recuperados pelo Nero.\n**Preservar:** '+plan.protectedChannels.length+' canal(is)/categorias e '+plan.protectedRoles.length+' cargo(s), incluindo o próprio Nero e integrações.\n'+protectedList.slice(0,12).join('\n')+(protectedList.length>12?'\n-# Consulte todas as exceções no inventário.':'')+'\n\nO Nero cria a estrutura nova antes da exclusão. Confira o inventário e digite `'+intent.code+'` na próxima etapa. A autorização expira em 10 minutos. **R$ 2,50 fictícios.**',[row(button('reform-approve:'+intent.id,'Continuar com a exclusão',D.ButtonStyle.Danger),button('reform-cancel:'+intent.id,'Cancelar'))]);
   const buffer=Buffer.from(JSON.stringify(reform.backup(plan),null,2),'utf8');
   info.files=[{attachment:buffer,name:'nero-inventario-estrutura.json'}];
   info.components[0].addFileComponents(new D.FileBuilder().setURL('attachment://nero-inventario-estrutura.json'));
   info.flags=IsComponentsV2;await i.editReply(info);return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform-cancel:')){
   reform.cancelIntent(i.customId.split(':')[2],i.guild,i.user.id);await i.reply({content:'Reformulação cancelada. Nenhum canal ou cargo foi apagado.',flags:Ephemeral});return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform-approve:')){
   const id=i.customId.split(':')[2],intent=reform.getIntent(id,i.guild,i.user.id);
   const m=new D.ModalBuilder().setCustomId('nstore:reformmodal:'+id).setTitle('Exclusão definitiva de canais e cargos');
   m.addLabelComponents(new D.LabelBuilder().setLabel('Digite '+intent.code).setDescription('Confirme a reformulação do servidor e a exclusão irreversível dos itens listados.').setTextInputComponent(new D.TextInputBuilder().setCustomId('confirmation').setStyle(D.TextInputStyle.Short).setRequired(true).setMaxLength(40)));
   await i.showModal(m);return true;
  }
  if(i.isModalSubmit()&&i.customId.startsWith('nstore:reformmodal:')){
   const id=i.customId.split(':')[2],intent=reform.consumeIntent(id,i.guild,i.user.id,i.fields.getTextInputValue('confirmation'));
   await i.deferReply({flags:Ephemeral});
   // Validar novamente antes de reservar saldo; não utilizar planos expirados ou
   // que apontem para recursos diferentes dos apresentados ao dono.
   const refreshed=await reform.preview(i.guild,i.user.id);
   if(refreshed.digest!==intent.digest)throw Error('O servidor mudou depois da prévia. Gere uma nova confirmação; nada foi apagado.');
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:intent.key});
   if(!reserved.start){await i.editReply('Reformulação não iniciada: '+({busy:'já existe uma instalação em andamento neste servidor',running:'já está em andamento',completed:'já concluída',failed:'já encerrada',insufficient:'saldo insuficiente'}[reserved.status]||'operação indisponível')+'.');return true;}
   // O canal de origem poderá ser excluído. O relatório também fica no novo
   // canal privado de auditoria, sem depender da mensagem de interação antiga.
   await i.editReply('Reformulação iniciada. A estrutura nova será construída antes da exclusão; acompanhe o relatório em Auditoria Nero.').catch(()=>{});
   let result;
   try{result=await reform.execute(i.guild,intent.key,intent.plan,i.user.id,{sourceChannelId:i.channelId,operationId:id,installFn:(_,k,opts)=>build(i,k,id,opts)});}
   catch(e){
    result=e.reformResult||{created:{roles:0,channels:0},deletedChannels:0,deletedRoles:0};
    let refunded=false;try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{}
    const message='⚠️ '+String(e.message||'Reformulação interrompida.').slice(0,300)+'\nCriados: '+result.created.channels+' canal(is)/categorias, '+result.created.roles+' cargo(s). Excluídos: '+result.deletedChannels+' canal(is)/categorias, '+result.deletedRoles+' cargo(s). '+(refunded?'Saldo fictício estornado.':'Estorno não confirmado; código: '+id+'.');
    await reportReform(i,result.created.reportChannelId,message);
    console.warn('[Nero Store] reforma incompleta',i.guild.id,id,result.deletedChannels,result.deletedRoles,e.cause?.code||e.name);
    return true;
   }
   let settled=false;try{settled=(await pending.settle(api,i,'install_complete',id)).status==='completed'}catch{}
   const message='✅ Reformulação concluída!\n**Nova estrutura:** '+result.created.channels+' canal(is)/categorias e '+result.created.roles+' cargo(s).\n**Antigos removidos:** '+result.deletedChannels+' canal(is)/categorias e '+result.deletedRoles+' cargo(s).\n**Preservados por segurança/Discord:** '+result.protectedChannels+' canal(is)/categorias e '+result.protectedRoles+' cargo(s).\n'+(settled?'Custo fictício: R$ 2,50.':'Estrutura pronta, mas a carteira não confirmou a finalização; não repita a compra. Código: '+id+'.')+'\nOs cargos novos ainda precisam ser atribuídos e os módulos configurados.';
   await reportReform(i,result.created.reportChannelId,message);
   return true;
  }
  if(i.isModalSubmit()&&i.customId==='nstore:pixmodal'){
   const cents=amount(i.fields.getTextInputValue('amount')),email=i.fields.getTextInputValue('email').trim();
   if(cents===null)throw Error('Valor inválido. Informe entre R$ 10,00 e R$ 10.000,00.');
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_create',{id:uuidFrom(i.id),amountCents:cents,email});
   const status=p.status==='approved'?'Aprovado em teste':'Pendente de teste';
   const result=panel('PIX DE TESTE','**Valor:** '+money(cents)+'\n**Situação:** '+status+'\nNão utilize dinheiro real. Este pagamento deve ser processado apenas em ambiente de testes.'+(p.qrCode?'\n**Pix copia e cola:**\n`'+p.qrCode.replace(/[`\r\n]/g,'')+'`':''),[row(button('status:'+p.id,'Verificar pagamento',D.ButtonStyle.Primary),button('open','Voltar'))]);
   if(p.qrImage&&/^[a-zA-Z0-9+/=]+$/.test(p.qrImage)){
    const b=Buffer.from(p.qrImage,'base64');if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
     result.files=[{attachment:b,name:'nero-pix-teste.png'}];result.components[0].addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-pix-teste.png')));
    }
   }
   if(!p.qrCode&&!p.qrImage&&p.status!=='approved')throw Error('O Mercado Pago não retornou QR Code para este Pix de teste.');
   delete result.flags;result.flags=IsComponentsV2;await i.editReply(result);return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:status:')){
   await i.deferReply({flags:Ephemeral});const p=await api(i,'pix_status',{id:i.customId.split(':')[2]});await i.editReply('Pix de teste: '+(p.status==='approved'?'aprovado':'não aprovado')+' • saldo fictício: '+money(p.balanceCents));return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:install:')){
   const [, ,key,id]=i.customId.split(':');if(!templates[key])throw Error('Modelo inválido.');
   const m=missing(i.guild);if(m.length)throw Error('Faltam permissões: '+m.join(', ')+'.');
   await i.deferReply({flags:Ephemeral});
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:key});
   if(!reserved.start){await i.editReply('Instalação não iniciada: '+({busy:'já existe uma instalação em andamento neste servidor',running:'já está em andamento',completed:'já concluída',failed:'já encerrada',insufficient:'saldo insuficiente'}[reserved.status]||'operação indisponível')+'.');return true;}
   let counts;
   try{await i.editReply('Saldo reservado • Criando cargos e canais…').catch(()=>{});counts=await build(i,key,id);}
   catch(e){let refunded=false;try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{};console.warn('[Nero Store] instalação incompleta',i.guild.id,id,e.code||e.name);await i.editReply('Instalação incompleta. '+(refunded?'O saldo fictício foi estornado.':'Não foi possível confirmar o estorno; informe o código '+id+'.')+' Os itens já criados foram preservados. Confira as permissões e os limites do servidor.');return true;}
   try{await pending.settle(api,i,'install_complete',id);}catch(e){await i.editReply('Estrutura criada, mas não foi possível confirmar a finalização da carteira. Informe o código '+id+' e não repita a compra.');return true;}
   await i.editReply('✅ Instalação de teste concluída! **'+counts.channels+' canal(is)/categorias e '+counts.roles+' cargo(s)** criados. Valor fictício: R$ 2,50. Configure os painéis e atribua os cargos conforme necessário.');return true;
  }
  if(i.isChatInputCommand()||i.isButton()&&i.customId==='nstore:open'){
   await i.deferReply({flags:Ephemeral});const b=await api(i,'balance');const p=home(b.balanceCents);p.flags=IsComponentsV2;await i.editReply(p);return true;
  }
  await i.reply({content:'Opção não reconhecida. Abra /nero-store novamente.',flags:Ephemeral});
 }catch(e){
  const message='⚠️ '+String(e.message||'Falha na loja.').slice(0,400);
  if(i.deferred||i.replied)await i.editReply({content:message}).catch(()=>{});else await i.reply({content:message,flags:Ephemeral}).catch(()=>{});
 }
 return true;
}
module.exports={recover,command,handle,config,authorized,accessMessage,amount,uuidFrom,home,panel};
