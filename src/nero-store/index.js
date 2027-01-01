'use strict';
const D=require('discord.js');
const crypto=require('node:crypto');
const {templates,missing,install,layout,conflicts,capacity}=require('./templates');
const admin=require('./admin');
const pricing=require('./pricing.json');
const reform=require('./reform');
const {Ephemeral,IsComponentsV2}=D.MessageFlags;
// A homologação é o modo padrão, mas a pausa explícita continua funcionando.
const testFlag=value=>['','true','1','yes','on'].includes(String(value??'').trim().toLowerCase());
const config=(env=process.env)=>({enabled:testFlag(env.NERO_STORE_ENABLED),testMode:testFlag(env.NERO_STORE_TEST_MODE),owner:String(env.NERO_STORE_OWNER_ID||env.BOT_OWNER_DISCORD_ID||'').trim(),secret:String(env.NERO_STORE_INTERNAL_SECRET||env.BOT_SYNC_SECRET||'').trim(),url:String(env.NERO_STORE_PUBLIC_URL||env.NERO_BOT_API||env.CENTRAL_API_URL||'https://nero.discloud.dev').trim().replace(/\/+$/,'').replace(/\/api$/i,'')});
const command=new D.SlashCommandBuilder().setName('nero-store').setDescription('Nero Pay • carteira e loja de modelos de servidores').addBooleanOption(o=>o.setName('publicar').setDescription('Publicar o painel da loja neste canal')).addBooleanOption(o=>o.setName('administracao').setDescription('Preparar a central privada no servidor administrativo'));
const money=n=>(Number(n)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const uuidFrom=s=>{const h=crypto.createHash('sha256').update(String(s)).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32)};
const amount=s=>{const t=String(s).trim().replace(',','.');if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(t))return null;const [whole,frac='']=t.split('.');const cents=Number(whole)*100+Number(frac.padEnd(2,'0'));return cents>=pricing.minimum&&cents<=pricing.maximum?cents:null};
const button=(id,label,style=D.ButtonStyle.Secondary)=>new D.ButtonBuilder().setCustomId('nstore:'+id).setLabel(label).setStyle(style);
const row=(...components)=>new D.ActionRowBuilder().addComponents(...components);
const txt=s=>new D.TextDisplayBuilder().setContent(s);
const line=()=>new D.SeparatorBuilder().setDivider(true);
function panel(title,body,rows=[],ephemeral=true){
 const c=new D.ContainerBuilder().setAccentColor(accent).addTextDisplayComponents(txt('## '+title),txt(body));
 if(rows.length)c.addSeparatorComponents(line()).addActionRowComponents(...rows);
 return {components:[c],flags:ephemeral?IsComponentsV2|Ephemeral:IsComponentsV2,allowedMentions:{parse:[]}};
}
async function api(i,action,data={},c=config()){
 if(!c.secret)throw Error('Integração do Nero Pay ainda não configurada.');
 const u=new URL(c.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('URL do Nero Pay inválida.');
 const r=await fetch(c.url+'/api/nero-store',{method:'POST',headers:{'Content-Type':'application/json','X-Nero-Store-Secret':c.secret},body:JSON.stringify({action,userId:i.user.id,testMode:true,...data}),signal:AbortSignal.timeout(45000)});
 let response;try{response=await r.json()}catch{throw Error('Nero Pay indisponível (HTTP '+r.status+').');}
 if(!r.ok)throw Error(String(response.error||'Nero Pay indisponível.').slice(0,300));
 if(response.pricing&&Object.keys(pricing).some(k=>pricing[k]!==response.pricing[k]))throw Error('Preços em atualização. Tente novamente em instantes.');
 return response;
}
const back=()=>button('open','Voltar à loja');
const accent=0x9056ff;
function banner(view,key){
 const name=key?'store-'+key+'.png':'nero-pay.gif';
 view.files=[{attachment:require('node:path').join(__dirname,key?'banners':'../../assets/paineis',name),name}];
 const media=new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+name).setDescription(key?templates[key].label:'NERO PAY • NERO STORE'));
 view.components[0].spliceComponents(0,0,media);
 return view;
}
function home(balance,reserved=0){
 const select=new D.StringSelectMenuBuilder().setCustomId('nstore:model').setPlaceholder('Selecione um modelo de servidor').addOptions(
  Object.entries(templates).map(([value,t])=>({label:t.label,value,emoji:t.emoji,description:t.groups.find(g=>g.id==='members').name+' • '+t.roles.length+' cargos • '+value.toUpperCase()})));
 const view=panel('💳 Minha carteira','**Saldo disponível**\n## '+money(balance)+(reserved?'\nReservado  '+money(reserved):'')+
  '\nInstalação ou reforma  **'+money(pricing.price)+'**\nRecarga mínima  **'+money(pricing.minimum)+'**',
  [row(button('pix','💳 Recarregar saldo',D.ButtonStyle.Primary),button('overview','📑 Histórico')),row(select)]);
 view.components[0].addTextDisplayComponents(txt('-# Homologação • Créditos fictícios'));
 return banner(view);
}
const safeName=name=>D.escapeMarkdown(name.replace(/[\r\n]/g,' '));
function summary(key,guild){
 const groups=layout(key),channels=groups.flatMap(g=>g.channels);
 const voice=channels.filter(c=>c.type===D.ChannelType.GuildVoice).length;
 return '**'+templates[key].label+'**  →  '+safeName(guild.name)+'\n-# '+groups.length+' categorias  •  '+(channels.length-voice)+' de texto  •  '+voice+' de voz  •  '+templates[key].roles.length+' cargos  •  '+templates[key].systems.length+' sistemas';
}
function price(balance){
 return '**Disponível**  '+money(balance)+'\n**Custo**  '+money(pricing.price)+' fictícios\n'+(balance>=pricing.price?'**Saldo após o serviço**  '+money(balance-pricing.price)+'\n-# Se falhar, a reserva é estornada.':'Saldo insuficiente. Recarga mínima de '+money(pricing.minimum)+'.');
}
const drafts=new Map();
const draftKey=(i,key)=>[i.guild.id,i.user.id,key].join(':');
function preferences(i,key){
 const draft=drafts.get(draftKey(i,key));
 return draft?.expires>Date.now()?draft.options:{};
}
function personalize(key){
 const modal=new D.ModalBuilder().setTitle('Personalizar servidor').setCustomId('nstore:preferences:'+key);
 for(const [id,label,max] of [['org','Organização',48],['tag','TAG do registro',24],['color','Cor principal • #RRGGBB',7]]){
  if(id==='tag'&&key==='comunidade')continue;
  modal.addLabelComponents(new D.LabelBuilder().setLabel(label).setTextInputComponent(new D.TextInputBuilder().setCustomId(id).setStyle(D.TextInputStyle.Short).setRequired(false).setMaxLength(max)));
 }
 return modal;
}
function configuration(i,key,mode='review'){
 const t=templates[key],options=preferences(i,key);
 const menu=new D.StringSelectMenuBuilder().setCustomId('nstore:operation:'+key).setPlaceholder('Tipo de instalação')
  .addOptions({value:'review',label:'Instalação segura',description:'Manter a estrutura atual',default:mode==='review'});
 if(i.guild.ownerId===i.user.id)menu.addOptions({value:'reform',label:'Reformulação completa',description:'Revisar exclusões antes de confirmar',default:mode==='reform'});
 return panel('⚙️ Configurar servidor',summary(key,i.guild)+'\n\n'+t.systems.join('  ·  ')+
  (options.org?'\n**Organização**  '+safeName(options.org):'')+(options.tag?'\n**TAG**  '+safeName(options.tag):'')+
  '\n-# Canais, cargos, permissões, painéis e logs serão configurados no servidor acima.',
  [row(menu),row(button('custom:'+key,'Personalizar'),button('verify:'+mode+':'+key,'Verificar servidor',D.ButtonStyle.Primary)),row(button('preview:'+key,'Voltar'))]);
}
async function inspect(i,key,mode){
 if(mode==='reform')reform.ownerOnly(i.guild,i.user.id);
 const [roles,channels]=await Promise.all([i.guild.roles.fetch(),i.guild.channels.fetch()]);
 const problems=[...missing(i.guild,key),...capacity(i.guild,key,roles,channels)];
 if(mode==='review'&&(await conflicts(i.guild,key)).length)problems.push('Existem categorias com esses nomes. Use um servidor vazio para um teste seguro.');
 const protectedPlan=reform.buildPlan(i.guild,{roles:[...roles.values()],channels:[...channels.values()].filter(Boolean)});
 return {problems,count:protectedPlan.protectedChannels.length+protectedPlan.protectedRoles.length};
}
async function diagnostic(i,key,mode){
 const {problems,count}=await inspect(i,key,mode);
 const {balanceCents}=await api(i,'balance');
 if(balanceCents<pricing.price)problems.push('Saldo insuficiente. Recarregue a carteira.');
 const music=i.guild.client?.lavalink?.nodeManager?.nodes?.some?.(n=>n.connected);
 const state=problems.length?problems.map(x=>'❌ '+x).join('\n'):'✓ Autorização e permissões do NERO\n✓ Hierarquia e capacidade disponíveis\n✓ Saldo suficiente';
 return panel(problems.length?'Instalação bloqueada':'🛡️ Diagnóstico do servidor',summary(key,i.guild)+'\n\n'+state+
  '\n**Recursos protegidos**  '+count+'\n**Lavalink**  '+(music?'Conectado':'Conexão não confirmada')+'\n-# Nenhum crédito descontado.',
  [row(problems.length?button('verify:'+mode+':'+key,'Verificar novamente'):button(mode+':'+key,'Continuar',D.ButtonStyle.Success),button('open','Cancelar'))]);
}
function preview(key,guild,user){
 const t=templates[key];
 return banner(panel(t.emoji+' '+t.label,summary(key,guild)+'\n\n**Sistemas incluídos**\n'+t.systems.join('  ·  ')+
  '\n\n**Valor**  '+money(pricing.price)+'\n-# Confira os canais e as permissões antes de confirmar.',
  [row(button('details:'+key,'Ver estrutura'),button('configure:'+key,'Configurar',D.ButtonStyle.Primary)),row(back())]),key);
}
function confirmation(key,guild,balance,intent){
 const cancel=intent?button('reform-cancel:'+intent.id,'Cancelar'):button('open','Cancelar');
 const action=balance<pricing.price?button('pix','Recarregar via Pix',D.ButtonStyle.Primary):intent?
  button('reform-approve:'+intent.id,'Continuar',D.ButtonStyle.Primary):
  button('install:'+key+':'+crypto.randomUUID(),'Instalar por '+money(pricing.price),D.ButtonStyle.Success);
 const view=panel(intent?'Revisar reformulação':'Confirmar instalação',summary(key,guild));
 const box=view.components[0];
 box.addSeparatorComponents(line());
 if(intent){
  const p=intent.plan;
  box.setAccentColor(0xf05c65).addTextDisplayComponents(
   txt('**Excluir**  '+p.channels.length+' canais e categorias · '+p.roles.length+' cargos\n**Manter**  '+p.protectedChannels.length+' canais e categorias · '+p.protectedRoles.length+' cargos'),
   txt('-# A lista abaixo não inclui mensagens nem anexos. A exclusão é permanente.')
  );
  const name='inventario.json';
  view.files=[{attachment:Buffer.from(JSON.stringify({
   aviso:reform.backup(p).notice,servidor:p.guildName,id:p.guildId,
   excluir:{canais:p.channels,cargos:p.roles},preservar:{canais:p.protectedChannels,cargos:p.protectedRoles}
  },null,2)),name}];
  box.addFileComponents(new D.FileBuilder().setURL('attachment://'+name));
 }else box.addTextDisplayComponents(txt('**O que muda**\nO NERO cria a estrutura e vincula os módulos aos novos canais. Os canais e cargos atuais serão mantidos.'));
 box.addSeparatorComponents(line()).addTextDisplayComponents(txt(price(balance)));
 box.addActionRowComponents(row(cancel,action));
 return view;
}
function finalReview(intent,guild){
 const p=intent.plan;
 const view=panel('Confirmar exclusão', '**'+safeName(guild.name)+'**  ·  '+templates[intent.key].label+
  '\n-# Servidor '+guild.id+'\n\n**Excluir '+p.channels.length+' canais e categorias e '+p.roles.length+' cargos?**'+
  '\nAs mensagens, os anexos e as atribuições desses itens serão perdidos. Não é possível desfazer.'+
  '\n\nA nova estrutura será criada primeiro.\n**Custo**  '+money(pricing.price)+' fictícios\n-# Expira <t:'+Math.floor(intent.expiresAt/1000)+':R>',
  [row(button('reform-cancel:'+intent.id,'Cancelar')),row(button('reform-final:'+intent.id+':'+intent.approval,'Excluir e reformular',D.ButtonStyle.Danger))]);
 view.components[0].setAccentColor(0xff3844);
 return view;
}
async function navigate(i,render){
 const privateView=i.message?.flags?.has(Ephemeral);
 if(privateView)await i.deferUpdate();else await i.deferReply({flags:Ephemeral});
 try{
  const view=await render();
  await i.editReply({...view,flags:IsComponentsV2,attachments:[]});
 }catch(e){
  const view=panel('Não foi possível continuar',String(e.message).slice(0,300),[row(back())]);
  await i.editReply({...view,flags:IsComponentsV2,attachments:[]});
 }
 return true;
}
const presets=[pricing.minimum,500,1000,2000,5000];
function recharge(selected=pricing.minimum){
 const menu=new D.StringSelectMenuBuilder().setCustomId('nstore:pick').setPlaceholder('Valor da recarga')
  .addOptions(...presets.map(v=>({label:money(v),value:String(v),default:v===selected})),{label:'Outro valor',value:'custom'});
 return panel('💳 Adicionar saldo','**Recarga mínima**  '+money(pricing.minimum)+'\n-# Homologação • Não utilize dinheiro real.',
  [row(menu),row(button('generate:'+selected,'Gerar pagamento',D.ButtonStyle.Primary),back())]);
}
function modal(value){
 const m=new D.ModalBuilder().setCustomId('nstore:pixmodal:'+value).setTitle('Pix de teste • '+(value==='custom'?'Outro valor':money(value)));
 const field=(id,label,max)=>new D.LabelBuilder().setLabel(label).setTextInputComponent(new D.TextInputBuilder().setCustomId(id).setStyle(D.TextInputStyle.Short).setRequired(true).setMaxLength(max));
 if(value==='custom')m.addLabelComponents(field('amount','Valor em reais (mín. '+money(pricing.minimum)+')',8));
 return m.addLabelComponents(field('email','E-mail do pagador de teste',180));
}
const statusText={pending:'🟡 Aguardando pagamento',approved:'✅ Pagamento confirmado',cancelled:'Pix cancelado',expired:'Pix expirado'};
function receipt(p){
 return panel(statusText[p.status]||'Consultar Pix','**Valor**  '+money(p.amountCents)+'\n**Saldo de teste**  '+money(p.balanceCents)+'\n-# Pedido '+p.id,[row(back(),button('overview','Histórico'))]);
}
async function watchPix(i,id){
 const start=Date.now();
 async function check(){
  if(Date.now()-start>13*60000)return;
  try{
   const p=await api(i,'pix_status',{id});
   if(p.status!=='pending'){
    await i.editReply({...receipt(p),flags:IsComponentsV2,attachments:[]});return;
   }
  }catch(e){if(e.code===10062||e.code===10015)return;}
  setTimeout(check,45000).unref();
 }
 setTimeout(check,15000).unref();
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
  try{const channel=await i.guild.channels.fetch(channelId);if(channel?.send){await channel.send({content:message.split('\n').slice(0,message.startsWith('##')?4:1).join('\n'),allowedMentions:{parse:[]}});sent=true;}}catch{}
 }
 try{await progress(i,'Relatório da reformulação',message.replace(/^## /,'')+(sent?suffix:''),true);}catch{}
}
const pending=require('./recovery').ledger();
async function recover(client){
 if(client&&admin.adminId()){
  const update=()=>{
   const c=config(),guild=client.guilds.cache.get(admin.adminId());
   if(c.enabled&&c.testMode&&c.secret&&admin.allowed(guild,c.owner))admin.refresh(guild,c.owner,api).catch(()=>console.warn('[NERO Pay] Central administrativa pendente.'));
  };
  update();setInterval(update,300000).unref();
 }
 const c=config();
 if(c.enabled&&c.testMode&&c.secret){
  await pending.recover(api,c.owner);
  if(client)setInterval(()=>pending.recover(api,c.owner).catch(()=>console.warn('[NERO] Reconciliação pendente')),300000).unref();
 }
}
function progress(i,title,body,done=false,color=accent){
 const view=panel(title,body,done?[row(back())]:[]);
 view.components[0].setAccentColor(color);
 return i.editReply({...view,flags:IsComponentsV2,attachments:[]});
}
const queue=require('./queue');
async function build(i,key,id,params={}){
 return queue.enqueue(id,i.guild,key,async save=>{
 const options=preferences(i,key);
 const total=layout(key).length+5;
 let step=1;
 async function onStep(stage,resources){
  save(stage,resources);
  const percent=Math.floor(++step*100/total);
  const done=Math.floor(percent/10);
  if(stage==='roles'||step%3===0||stage==='panels'){
   const label=stage==='roles'?'Cargos criados':stage==='panels'?'Painéis publicados':'Categoria pronta • '+layout(key).find(g=>g.id===stage)?.name;
   await progress(i,'📦 '+templates[key].label,'**'+percent+'%**  '+ '▰'.repeat(done)+'▱'.repeat(10-done)+'\n'+label+'\n-# Pedido '+id).catch(()=>{});
  }
 }

 const checkpoint=(stage,resources)=>api(i,'checkpoint',{id,stage,resources:{roleIds:resources.roleIds,channelIds:resources.channelIds}});
 let created;
 try{
  created=await install(i.guild,key,{...params,options,onStep});
  await checkpoint('structure',created);
 }catch(e){
  if(e.installPartial)await checkpoint('partial',e.installPartial).catch(()=>{});
  throw e;
 }
 try{
  await progress(i,(params.reform?'Reformulando • ':'Instalando • ')+templates[key].label,'**Estrutura criada**\nPublicando painéis e vinculando módulos…').catch(()=>{});
  await require('./modules').configure(i.guild,key,created,i.user.id,{options,onStep});
  save('settings',{messages:created.messages,syncPending:created.syncPending,byCategory:created.byCategory,byChannel:created.byChannel});
  const [roles,channels]=await Promise.all([i.guild.roles.fetch(),i.guild.channels.fetch()]);
  if(!created.roleIds.every(id=>roles.has(id))||!created.channelIds.every(id=>channels.has(id)))throw Error('Estrutura incompleta.');
  await checkpoint('modules',created);
  return created;
 }catch(cause){
  const e=Error('Falha ao configurar os módulos. Confira os canais criados antes de repetir.',{cause});
  e.installPartial=created;throw e;
 }
 });
}
async function handle(i){
 if(!isStore(i))return false;
 if(/^nstore:(record|active|interview)/.test(i.customId||'')){
  try{await require('./actions').handle(i);}catch{
   const content='Não foi possível concluir. Verifique os canais e permissões.';
   if(i.deferred)await i.editReply(content);else if(!i.replied)await i.reply({content,flags:Ephemeral});
  }
  return true;
 }
 const c=config();
 const access=accessMessage(i,c);
 if(access){await i.reply({content:access,flags:Ephemeral});return true;}
 try{
  if(i.isChatInputCommand()&&i.options.getBoolean('administracao')){
   await i.deferReply({flags:Ephemeral});
   await admin.refresh(i.guild,c.owner,api,true);
   await i.editReply('Central privada atualizada.');return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:admin:')){
   if(!admin.allowed(i.guild,c.owner))throw Error('Servidor não autorizado.');
   await i.deferReply({flags:Ephemeral});
   const tab=i.customId.split(':')[2];
   if(tab==='3'){await admin.refresh(i.guild,c.owner,api);await i.editReply('Painel atualizado.');return true;}
   const data=await api(i,'overview');
   const lines=tab==='0'?data.recentPayments?.map(p=>statusText[p.status]+'  '+money(p.amount_cents)+' • '+p.id):
    tab==='1'?['Concluídas '+data.jobs.completed+' • Em andamento '+data.jobs.running+' • Falhas '+data.jobs.failed,...(data.errors||[]).map(e=>e.guild_id+' • '+e.template+' • '+e.id)]:
    data.history?.map(t=>money(t.delta_cents)+' • '+t.idempotency_key);
   await i.editReply(lines?.join('\n')||'Nenhuma operação.');return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:report:')){
   const data=queue.report(i.customId.split(':')[2],i.guild.id);
   await i.reply({flags:Ephemeral,files:[{name:'relatorio.json',attachment:Buffer.from(JSON.stringify(data,null,2))}]});return true;
  }
  if(i.isChatInputCommand()&&i.options.getBoolean('publicar')){
   if(!require('../official-status-logic').official(i.guild.id))throw Error('A loja pública é exclusiva do servidor oficial do NERO.');
   if(!i.channel?.send)throw Error('Canal inválido.');
   const p=i.channel.permissionsFor?.(i.guild.members.me);
   if(!p?.has(D.PermissionFlagsBits.ViewChannel)||!p.has(D.PermissionFlagsBits.SendMessages)||!p.has(D.PermissionFlagsBits.AttachFiles))throw Error('Faltam as permissões Ver canais, Enviar mensagens e Anexar arquivos para publicar a loja.');
   await i.deferReply({flags:Ephemeral});
   const publication=await i.channel.send(banner(panel('🛒 NERO Store','Escolha uma das oito estruturas e configure seu servidor com canais, cargos, permissões e painéis.\n\n**Instalação completa**  '+money(pricing.price)+'\n-# NERO PAY • Homologação exclusiva do proprietário',[row(button('open','🛒 Acessar loja',D.ButtonStyle.Primary),button('help','📚 Como funciona'))],false)));
   const store=require('../store');store.get(i.guild.id).storePublication={channelId:i.channel.id,messageId:publication.id};store.save();
   await i.editReply('Painel de teste publicado.');return true;
  }
  if(i.isButton()&&i.customId==='nstore:overview'){
   return navigate(i,async()=>{
    const {payments:p,jobs:j,balanceCents,history,errors,recentPayments,refundedCents}=await api(i,'overview');
    const labels={pix:'Recarga Pix',install:'Instalação ou reforma',refund:'Estorno'};
    const view=panel('Extrato e gestão','-# HOMOLOGAÇÃO  /  SALDO FICTÍCIO\n## '+money(balanceCents));
    const box=view.components[0];
    box.addSeparatorComponents(line()).addTextDisplayComponents(
     txt('**Pix**   '+money(p.total)+' recebidos em teste\n'+p.approved+' aprovados  ·  '+p.pending+' pendentes'),
     txt('**Instalações**\n'+j.completed+' concluídas  ·  '+j.running+' em andamento  ·  '+j.failed+' estornadas')
    ).addSeparatorComponents(line()).addTextDisplayComponents(txt('### Últimas movimentações\n'+
     (history?.map(t=>'<t:'+Math.floor(Date.parse(t.created_at)/1000)+':d>  ·  '+(labels[t.idempotency_key.split(':')[0]]||'Operação')+'   **'+(t.delta_cents>0?'+':'')+money(t.delta_cents)+'**').join('\n')||'Nenhuma movimentação até agora.')));
    if(recentPayments?.length)box.addTextDisplayComponents(txt('### Últimos pedidos Pix\n'+recentPayments.slice(0,5).map(p=>money(p.amount_cents)+' • '+statusText[p.status]+'\n-# '+p.id).join('\n')));
    if(refundedCents)box.addTextDisplayComponents(txt('**Estornos**  '+money(refundedCents)));
    if(errors?.length)box.addTextDisplayComponents(txt('### Falhas recentes\n'+errors.map(e=>templates[e.template].label+'  ·  Servidor '+e.guild_id+'\n-# Operação '+e.id).join('\n')));
    box.addActionRowComponents(row(back(),button('overview','Atualizar')));
    return view;
   });
  }
  if(i.isButton()&&i.customId==='nstore:help')return navigate(i,()=>panel('Como funciona','1. Abra a carteira e escolha um modelo.\n2. Confira o servidor e revise o diagnóstico.\n3. Confirme a instalação. A reforma pode apagar canais e exige a autorização do dono.\n-# Uma recarga mínima paga uma instalação.',[row(back())]));
  if(i.isButton()&&i.customId==='nstore:pix')return navigate(i,()=>recharge());
  if(i.isStringSelectMenu()&&i.customId==='nstore:pick'){
   if(i.values[0]==='custom'){await i.showModal(modal('custom'));return true;}
   const v=Number(i.values[0]);if(!presets.includes(v))throw Error('Valor inválido.');
   return navigate(i,()=>recharge(v));
  }
  if(i.isButton()&&i.customId.startsWith('nstore:generate:')){
   const v=Number(i.customId.split(':')[2]);if(!presets.includes(v))throw Error('Valor inválido.');
   await i.showModal(modal(v));return true;
  }
  if(i.isStringSelectMenu()&&i.customId==='nstore:model'){
   const key=i.values[0];if(!templates[key])throw Error('Modelo inválido.');

   return navigate(i,()=>preview(key,i.guild,i.user.id));
  }
  if(/^nstore:(configure|custom|preferences|operation|verify):/.test(i.customId||'')){
   const [,action,a,b]=i.customId.split(':'),key=action==='verify'?b:a;
   if(!Object.hasOwn(templates,key))throw Error('Modelo inválido.');
   if(action==='custom'){await i.showModal(personalize(key));return true;}
   if(action==='preferences'){
    const get=id=>i.fields.getTextInputValue(id).trim();
    const color=get('color');
    if(color&&!/^#[0-9a-f]{6}$/i.test(color))throw Error('Cor inválida. Use # seguido de seis dígitos hexadecimais.');
    const options={org:get('org'),tag:key==='comunidade'?undefined:get('tag'),color:color?parseInt(color.slice(1),16):undefined};
    drafts.set(draftKey(i,key),{options,expires:Date.now()+1800000});
   }
   const mode=action==='operation'?i.values[0]:action==='verify'?a:'review';
   if(!['review','reform'].includes(mode))throw Error('Operação inválida.');
   if(mode==='reform')reform.ownerOnly(i.guild,i.user.id);
   return navigate(i,()=>action==='verify'?diagnostic(i,key,mode):configuration(i,key,mode));
  }
  if(i.isButton()&&/^nstore:(details|preview):/.test(i.customId)){
   const [,mode,key]=i.customId.split(':');
   if(!Object.hasOwn(templates,key))throw Error('Modelo inválido.');
   if(mode==='preview')return navigate(i,()=>preview(key,i.guild,i.user.id));
   const list=layout(key).map(g=>'**'+g.name.replace(/━━/g,'').trim()+'**\n'+g.channels.map(ch=>(ch.type===D.ChannelType.GuildVoice?'🔊 ':'')+ch.name.split('・').at(-1)).join(' · ')).join('\n\n');
   return navigate(i,()=>panel(templates[key].label,list,[row(button('preview:'+key,'Voltar ao modelo'),back())]));
  }
  if(i.isButton()&&/^nstore:(review|reform):/.test(i.customId)){
   const [,mode,key]=i.customId.split(':');
   if(!Object.hasOwn(templates,key))throw Error('Modelo inválido.');
   if(mode==='reform')reform.ownerOnly(i.guild,i.user.id);
   return navigate(i,async()=>{
    if(mode==='review'){
     const matches=await conflicts(i.guild,key);
     if(matches.length){
      const options=[back()];
      if(i.guild.ownerId===i.user.id)options.push(button('reform:'+key,'Revisar reforma'));
      return panel('Estrutura já existente','O NERO encontrou categorias com os mesmos nomes. Nenhum saldo foi reservado.\n\n'+
       matches.map(g=>g.name.replace(/━━/g,'').trim()).join('\n')+'\n\nPara testar sem apagar nada, use um servidor vazio.',[row(...options)]);
     }
    }
    const {problems}=await inspect(i,key,mode);
    if(problems.length)throw Error(problems.join(' • '));
    const {balanceCents}=await api(i,'balance');
    const intent=mode==='reform'?reform.makeIntent(await reform.preview(i.guild,i.user.id,key),i.user.id,key):null;
    return confirmation(key,i.guild,balanceCents,intent);
   });
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform-cancel:')){
   reform.cancelIntent(i.customId.split(':')[2],i.guild,i.user.id);return navigate(i,()=>panel('Reformulação cancelada','Nenhum canal ou cargo foi apagado. Seu saldo permanece intacto.',[row(back())]));
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform-approve:')){
   const id=i.customId.split(':')[2];
   return navigate(i,()=>finalReview(reform.prepareIntent(id,i.guild,i.user.id),i.guild));
  }
  if(i.isModalSubmit()&&i.customId.startsWith('nstore:reformmodal:')){
   await i.reply({content:'Esta tela foi substituída. Abra /nero-store e revise a reformulação sem digitar um código.',flags:Ephemeral});return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:reform-final:')){
   const [,,id,approval]=i.customId.split(':');
   await i.deferUpdate();
   const intent=reform.consumeIntent(id,i.guild,i.user.id,approval);
   // Validar novamente antes de reservar saldo; não utilizar planos expirados ou
   // que apontem para recursos diferentes dos apresentados ao dono.
   const refreshed=await reform.preview(i.guild,i.user.id,intent.key);
   const {problems}=await inspect(i,intent.key,'reform');if(problems.length)throw Error(problems.join(' • '));
   if(refreshed.digest!==intent.digest)throw Error('O servidor mudou depois da prévia. Gere uma nova confirmação; nada foi apagado.');
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:intent.key});
   if(!reserved.start){await progress(i,'Reformulação não iniciada',({busy:'já existe uma instalação em andamento neste servidor',running:'já está em andamento',completed:'já concluída',failed:'já encerrada',insufficient:'saldo insuficiente'}[reserved.status]||'operação indisponível')+'.',true);return true;}
   // O canal de origem poderá ser excluído. O relatório também fica no novo
   // canal privado de auditoria, sem depender da mensagem de interação antiga.
   let result;
   try{
   pending.save(id,i.user.id,'install_fail');
   await progress(i,'Reformulando o servidor','Criando a nova estrutura antes de excluir a antiga. O relatório ficará em **Logs gerais**.').catch(()=>{});
   result=await reform.execute(i.guild,intent.key,intent.plan,i.user.id,{sourceChannelId:i.channelId,operationId:id,installFn:(_,k,opts)=>build(i,k,id,opts)});}
   catch(e){
    result=e.reformResult||{created:{roles:0,channels:0},deletedChannels:0,deletedRoles:0};
    let refunded=false;try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{}
    const message='⚠️ '+String(e.message||'Reformulação interrompida.').slice(0,300)+'\nCriados: '+result.created.channels+' canal(is)/categorias, '+result.created.roles+' cargos. Excluídos: '+result.deletedChannels+' canal(is)/categorias, '+result.deletedRoles+' cargos. '+(refunded?'Saldo fictício estornado.':'Estorno não confirmado; código: '+id+'.');
    admin.log(i,id,intent.key,'Reformulação',refunded?'Estornado':'Pendente',e).catch(()=>{});
    await reportReform(i,result.created.reportChannelId,message);
    console.warn('[Nero Store] reforma incompleta',i.guild.id,id,result.deletedChannels,result.deletedRoles,e.cause?.code||e.name);
    return true;
   }
   let settled=false;try{settled=(await pending.settle(api,i,'install_complete',id)).status==='completed'}catch{}
   admin.log(i,id,intent.key,'Reformulação',settled?'Concluída':'Pendente').catch(()=>{});
   const current=await api(i,'balance').catch(()=>null);
   const message='## Reformulação concluída\n**Criados**   '+result.created.channels+' canais e categorias · '+result.created.roles+' cargos.\n**Removidos**   '+result.deletedChannels+' canais e categorias · '+result.deletedRoles+' cargos.\n**Preservados**   '+result.protectedChannels+' canais e categorias · '+result.protectedRoles+' cargos.\n'+(settled?'Custo fictício • '+money(pricing.price):'Estrutura pronta, mas a carteira não confirmou a finalização; não repita a compra. Código: '+id+'.')+(current?'\nSaldo de teste • '+money(current.balanceCents):'')+'\nSite • '+(result.created.syncPending?'Sincronização pendente':'Gravação verificada')+'\nConfira os painéis e atribua os novos cargos. Pedido '+id;
   await reportReform(i,result.created.reportChannelId,message);
   return true;
  }
  if(i.isModalSubmit()&&i.customId.startsWith('nstore:pixmodal:')){
   const value=i.customId.split(':')[2],cents=value==='custom'?amount(i.fields.getTextInputValue('amount')):Number(value);
   if(cents===null||(value!=='custom'&&!presets.includes(cents)))throw Error('Informe entre '+money(pricing.minimum)+' e '+money(pricing.maximum)+'.');
   const email=i.fields.getTextInputValue('email').trim();
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_create',{id:uuidFrom(i.id),amountCents:cents,email});
   if(p.status!=='pending'){
    await i.editReply({...receipt({...p,...await api(i,'balance')}),flags:IsComponentsV2});return true;
   }
   const expiry=Date.parse(p.expiresAt);
   const result=panel('💠 Pagamento via Pix','**'+money(cents)+'**  ·  '+statusText.pending+'\n'+(Number.isFinite(expiry)?'Expira <t:'+Math.floor(expiry/1000)+':f>\n':'')+'-# Pedido '+p.id+'\n-# Homologação • Não use dinheiro real. O saldo será atualizado após a confirmação.',[row(button('status:'+p.id,'Verificar pagamento',D.ButtonStyle.Primary),back())]);
   const actions=result.components[0].components.pop();
   if(p.qrCode)result.components[0].addActionRowComponents(row(button('copy:'+p.id,'📋 Exibir código Pix')));
   if(p.qrCode)result.components[0].addTextDisplayComponents(txt('**Pix copia e cola**\n```\n'+p.qrCode.replace(/[`\r\n]/g,'')+'\n```'));
   if(p.qrImage&&/^[a-zA-Z0-9+/=]+$/.test(p.qrImage)){
    const b=Buffer.from(p.qrImage,'base64');if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
     result.files=[{attachment:b,name:'nero-pix-teste.png'}];result.components[0].addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-pix-teste.png')));
    }
   }
   result.components[0].addActionRowComponents(actions);
   if(!p.qrCode&&!result.files&&p.status!=='approved')throw Error('O Mercado Pago não retornou QR Code para este Pix de teste.');
   delete result.flags;result.flags=IsComponentsV2;await i.editReply(result);watchPix(i,p.id);return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:copy:')){
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_status',{id:i.customId.split(':')[2]});
   if(p.status!=='pending'){await i.editReply({...receipt(p),flags:IsComponentsV2});return true;}
   const code=String(p.qrCode||'');
   await i.editReply({content:code&&code.length<1990&&!/[\r\n`]/.test(code)?'```\n'+code+'\n```':'Código Pix indisponível.',allowedMentions:{parse:[]}});return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:status:')){
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_status',{id:i.customId.split(':')[2]});
   const view=receipt(p);
   await i.editReply({...view,flags:IsComponentsV2});return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:install:')){
   const [, ,key,id]=i.customId.split(':');if(!templates[key])throw Error('Modelo inválido.');
   const m=missing(i.guild,key);if(m.length)throw Error('Faltam permissões: '+m.join(', ')+'.');
   if(i.message?.flags?.has(Ephemeral))await i.deferUpdate();else await i.deferReply({flags:Ephemeral});
   const {problems}=await inspect(i,key,'review');if(problems.length)throw Error(problems.join(' • '));
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:key});
   if(!reserved.start){
    await progress(i,'Instalação não iniciada',({busy:'Outra instalação está em andamento neste servidor.',running:'Esta instalação já está em andamento.',completed:'Esta instalação já foi concluída.',failed:'Esta operação já foi encerrada.',insufficient:'Saldo insuficiente. Recarregue sua carteira.'}[reserved.status]||'Operação indisponível.'),true);
    return true;
   }
   let result;
   try{
    pending.save(id,i.user.id,'install_fail');
    await i.editReply({...banner(panel('📦 Preparando seu servidor',templates[key].label+' • '+money(pricing.price)+' fictícios reservados\nCriando cargos e canais…')),flags:IsComponentsV2,attachments:[]}).catch(()=>{});
    result=await build(i,key,id);
   }catch(e){
    let refunded=false;
    try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{}
    console.warn('[Nero Store] instalação incompleta',i.guild.id,id,e.code||e.name);
    const stage=e.installPartial?.byChannel?'Configuração dos módulos':e.installPartial?'Criação da estrutura':'Validação';
    const reason=({50013:'Permissões insuficientes.',30013:'Limite de canais.',30005:'Limite de cargos.',429:'Limite de requisições do Discord.'})[e.code]||'Confira as permissões, os limites e a conexão dos módulos.';
    admin.log(i,id,key,stage,refunded?'Estornado':'Pendente',e).catch(()=>{});
    const failure=panel('Instalação interrompida','**'+stage+'**  '+reason+'\n'+(refunded?'Reserva estornada.':'Estorno pendente de confirmação.')+'\nOs recursos criados foram preservados.\n-# Pedido '+id,
     [row(button('verify:review:'+key,'Verificar novamente'),button('report:'+id,'Relatório'),back())]);
    await i.editReply({...failure,flags:IsComponentsV2,attachments:[]});
    return true;
   }
   try{await pending.settle(api,i,'install_complete',id);}catch{
    await progress(i,'Estrutura criada • saldo em análise','Não repita a compra. Informe à equipe o código `'+id+'`.',true,0xffb648);
    return true;
   }
   const balance=await api(i,'balance').catch(()=>null);
   admin.log(i,id,key,'Entrega','Concluída').catch(()=>{});
   const link=new D.ButtonBuilder().setStyle(D.ButtonStyle.Link).setURL('https://nero.discloud.dev/').setLabel('Abrir site');
   const done=panel('🎉 Estrutura instalada',summary(key,i.guild)+'\n\n**100%**  ▰▰▰▰▰▰▰▰▰▰\n**Painéis e mensagens**  '+Object.keys(result.messages).length+
    '\n**Site**  '+(result.syncPending?'Sincronização pendente':'Gravação verificada')+'\n**Débito de teste**  '+money(pricing.price)+(balance?'\n**Saldo atual**  '+money(balance.balanceCents):'')+
    '\nAtribua os cargos e confira os módulos.\n-# Pedido '+id,[row(link,button('report:'+id,'Relatório')),row(back())]);
   await i.editReply({...done,flags:IsComponentsV2,attachments:[]});return true;
  }
  if(i.isChatInputCommand()||i.isButton()&&i.customId==='nstore:open'){
   return navigate(i,async()=>{const b=await api(i,'balance');return home(b.balanceCents,b.reservedCents);});
  }
  await i.reply({content:'Opção não reconhecida. Abra /nero-store novamente.',flags:Ephemeral});
 }catch(e){
  const message='⚠️ '+String(e.message||'Falha na loja.').slice(0,400);
  if(i.deferred&&i.isButton()&&i.message?.flags?.has(Ephemeral))await progress(i,'Operação interrompida',message,true,0xf05c65).catch(()=>{});else if(i.deferred||i.replied)await i.editReply({content:message}).catch(()=>{});else await i.reply({content:message,flags:Ephemeral}).catch(()=>{});
 }
 return true;
}
module.exports={configuration,diagnostic,modal,recharge,receipt,preview,confirmation,recover,command,handle,config,authorized,accessMessage,amount,uuidFrom,home,panel};
