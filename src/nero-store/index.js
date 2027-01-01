'use strict';
const D=require('discord.js');
const crypto=require('node:crypto');
const {templates,missing,install,layout,conflicts}=require('./templates');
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
 return response;
}
const back=()=>button('open','Voltar à loja');
const accent=0xe12b37;
function banner(view){
 const name='nero-pay.gif';
 view.files=[{attachment:require('node:path').join(__dirname,'../../assets/paineis',name),name}];
 const media=new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+name).setDescription('NERO PAY • NERO STORE'));
 view.components[0].spliceComponents(0,0,media);
 return view;
}
function home(balance){
 const icons=['🛡️','🏡','🚔','🔎','🎯','🛣️','🏥','💬'];
 const select=new D.StringSelectMenuBuilder().setCustomId('nstore:model').setPlaceholder('Ver modelos de servidor').addOptions(
  Object.entries(templates).map(([value,t],index)=>({label:t.label,value,emoji:icons[index],description:({pm:'Patrulha urbana • Escalas • Boletins',prf:'Rodovias • Blitz • Boletins'})[value]||t.extra.join('  •  ')})));
 const view=panel('Saldo de teste','## '+money(balance)+'\n-# Homologação • Sem cobrança real',[
  row(button('pix','Pix',D.ButtonStyle.Primary),button('overview','Extrato'),button('open','Atualizar'))
 ]);
 view.components[0].addSeparatorComponents(line()).addTextDisplayComponents(
  txt('**Modelos de servidor**  ·  R$ 2,50 por serviço\n-# Confira a estrutura antes de instalar ou reformular.')
 ).addActionRowComponents(row(select));
 return banner(view);
}
const safeName=name=>D.escapeMarkdown(name.replace(/[\r\n]/g,' '));
function summary(key,guild){
 const groups=layout(key),channels=groups.flatMap(g=>g.channels);
 const voice=channels.filter(c=>c.type===D.ChannelType.GuildVoice).length;
 return '**'+templates[key].label+'**  →  '+safeName(guild.name)+'\n-# '+groups.length+' categorias  •  '+(channels.length-voice)+' de texto  •  '+voice+' de voz  •  '+templates[key].roles.length+' cargos';
}
function price(balance){
 return '**Custo**  R$ 2,50 fictícios\n'+(balance>=250?'**Saldo após o serviço**  '+money(balance-250)+'\n-# Se falhar, a reserva é estornada.':'Saldo insuficiente. Recarga mínima de R$ 10,00.');
}
function preview(key,guild,user){
 const choices=[button('review:'+key,'Instalar',D.ButtonStyle.Primary)];
 if(guild.ownerId===user)choices.push(button('reform:'+key,'Reformular'));
 const details=layout(key).map(g=>g.name.replace(/━━/g,'').trim()+'  ·  '+g.channels.length).join('\n');
 return panel('Prévia do modelo',summary(key,guild)+'\n\n'+details+'\n\n**Instalar** mantém os canais e cargos atuais.'+
 (choices.length>1?'\n**Reformular** permite excluir a estrutura antiga.':'')+'\n-# Você ainda vai revisar a operação.',[row(...choices),row(button('details:'+key,'Ver canais'),back())]);
}
function confirmation(key,guild,balance,intent){
 const cancel=intent?button('reform-cancel:'+intent.id,'Cancelar'):button('open','Cancelar');
 const action=balance<250?button('pix','Recarregar via Pix',D.ButtonStyle.Primary):intent?
  button('reform-approve:'+intent.id,'Continuar',D.ButtonStyle.Primary):
  button('install:'+key+':'+crypto.randomUUID(),'Instalar por R$ 2,50',D.ButtonStyle.Success);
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
  '\n\nA nova estrutura será criada primeiro.\n**Custo**  R$ 2,50 fictícios\n-# Expira <t:'+Math.floor(intent.expiresAt/1000)+':R>',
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
 try{await progress(i,'Relatório da reformulação',message.replace(/^## /,'')+(sent?suffix:''),true);}catch{}
}
const pending=require('./recovery').ledger();
async function recover(){
 const c=config();
 if(c.enabled&&c.testMode&&c.secret)await pending.recover(api,c.owner);
}
function progress(i,title,body,done=false,color=accent){
 const view=panel(title,body,done?[row(back())]:[]);
 view.components[0].setAccentColor(color);
 return i.editReply({...view,flags:IsComponentsV2,attachments:[]});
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
  await progress(i,(options?.reform?'Reformulando • ':'Instalando • ')+templates[key].label,'**▰▰▰▰▱▱**   Estrutura criada\nPublicando painéis e vinculando módulos…').catch(()=>{});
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
   if(!p?.has(D.PermissionFlagsBits.ViewChannel)||!p.has(D.PermissionFlagsBits.SendMessages)||!p.has(D.PermissionFlagsBits.AttachFiles))throw Error('Faltam as permissões Ver canais, Enviar mensagens e Anexar arquivos para publicar a loja.');
   await i.deferReply({flags:Ephemeral});
   await i.channel.send(banner(panel('NERO Store','Escolha entre oito modelos e confira os canais e cargos antes de instalar.\n-# Homologação exclusiva do proprietário • R$ 2,50 fictícios por operação.',[row(button('open','Abrir loja',D.ButtonStyle.Primary))],false)));
   await i.editReply('Painel de teste publicado.');return true;
  }
  if(i.isButton()&&i.customId==='nstore:overview'){
   return navigate(i,async()=>{
    const {payments:p,jobs:j,balanceCents,history,errors}=await api(i,'overview');
    const labels={pix:'Recarga Pix',install:'Instalação ou reforma',refund:'Estorno'};
    const view=panel('Extrato e gestão','-# HOMOLOGAÇÃO  /  SALDO FICTÍCIO\n## '+money(balanceCents));
    const box=view.components[0];
    box.addSeparatorComponents(line()).addTextDisplayComponents(
     txt('**Pix**   '+money(p.total)+' recebidos em teste\n'+p.approved+' aprovados  ·  '+p.pending+' pendentes'),
     txt('**Instalações**\n'+j.completed+' concluídas  ·  '+j.running+' em andamento  ·  '+j.failed+' estornadas')
    ).addSeparatorComponents(line()).addTextDisplayComponents(txt('### Últimas movimentações\n'+
     (history?.map(t=>'<t:'+Math.floor(Date.parse(t.created_at)/1000)+':d>  ·  '+(labels[t.idempotency_key.split(':')[0]]||'Operação')+'   **'+(t.delta_cents>0?'+':'')+money(t.delta_cents)+'**').join('\n')||'Nenhuma movimentação até agora.')));
    if(errors?.length)box.addTextDisplayComponents(txt('### Falhas recentes\n'+errors.map(e=>templates[e.template].label+'  ·  Servidor '+e.guild_id+'\n-# Operação '+e.id).join('\n')));
    box.addActionRowComponents(row(back(),button('overview','Atualizar')));
    return view;
   });
  }
  if(i.isButton()&&i.customId==='nstore:pix'){await i.showModal(modal());return true;}
  if(i.isStringSelectMenu()&&i.customId==='nstore:model'){
   const key=i.values[0];if(!templates[key])throw Error('Modelo inválido.');
   const missingPerms=missing(i.guild);if(missingPerms.length)throw Error('Faltam permissões: '+missingPerms.join(', ')+'.');
   return navigate(i,()=>preview(key,i.guild,i.user.id));
  }
  if(i.isButton()&&/^nstore:(details|preview):/.test(i.customId)){
   const [,mode,key]=i.customId.split(':');
   if(!Object.hasOwn(templates,key))throw Error('Modelo inválido.');
   if(mode==='preview')return navigate(i,()=>preview(key,i.guild,i.user.id));
   const list=layout(key).map(g=>'**'+g.name.replace(/━━/g,'').trim()+'**\n'+g.channels.map(ch=>ch.id).join('  ·  ')).join('\n\n');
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
    const {balanceCents}=await api(i,'balance');
    const intent=mode==='reform'?reform.makeIntent(await reform.preview(i.guild,i.user.id),i.user.id,key):null;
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
   const refreshed=await reform.preview(i.guild,i.user.id);
   if(refreshed.digest!==intent.digest)throw Error('O servidor mudou depois da prévia. Gere uma nova confirmação; nada foi apagado.');
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:intent.key});
   if(!reserved.start){await progress(i,'Reformulação não iniciada',({busy:'já existe uma instalação em andamento neste servidor',running:'já está em andamento',completed:'já concluída',failed:'já encerrada',insufficient:'saldo insuficiente'}[reserved.status]||'operação indisponível')+'.',true);return true;}
   // O canal de origem poderá ser excluído. O relatório também fica no novo
   // canal privado de auditoria, sem depender da mensagem de interação antiga.
   await progress(i,'Reformulando o servidor','Criando a nova estrutura antes de excluir a antiga. O relatório ficará em **Auditoria Nero**.').catch(()=>{});
   let result;
   try{result=await reform.execute(i.guild,intent.key,intent.plan,i.user.id,{sourceChannelId:i.channelId,operationId:id,installFn:(_,k,opts)=>build(i,k,id,opts)});}
   catch(e){
    result=e.reformResult||{created:{roles:0,channels:0},deletedChannels:0,deletedRoles:0};
    let refunded=false;try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{}
    const message='⚠️ '+String(e.message||'Reformulação interrompida.').slice(0,300)+'\nCriados: '+result.created.channels+' canal(is)/categorias, '+result.created.roles+' cargos. Excluídos: '+result.deletedChannels+' canal(is)/categorias, '+result.deletedRoles+' cargos. '+(refunded?'Saldo fictício estornado.':'Estorno não confirmado; código: '+id+'.');
    await reportReform(i,result.created.reportChannelId,message);
    console.warn('[Nero Store] reforma incompleta',i.guild.id,id,result.deletedChannels,result.deletedRoles,e.cause?.code||e.name);
    return true;
   }
   let settled=false;try{settled=(await pending.settle(api,i,'install_complete',id)).status==='completed'}catch{}
   const message='## Reformulação concluída\n**Criados**   '+result.created.channels+' canais e categorias · '+result.created.roles+' cargos.\n**Removidos**   '+result.deletedChannels+' canais e categorias · '+result.deletedRoles+' cargos.\n**Preservados**   '+result.protectedChannels+' canais e categorias · '+result.protectedRoles+' cargos.\n'+(settled?'Custo fictício: R$ 2,50.':'Estrutura pronta, mas a carteira não confirmou a finalização; não repita a compra. Código: '+id+'.')+'\nConfira os painéis e atribua os novos cargos.';
   await reportReform(i,result.created.reportChannelId,message);
   return true;
  }
  if(i.isModalSubmit()&&i.customId==='nstore:pixmodal'){
   const cents=amount(i.fields.getTextInputValue('amount')),email=i.fields.getTextInputValue('email').trim();
   if(cents===null)throw Error('Valor inválido. Informe entre R$ 10,00 e R$ 10.000,00.');
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_create',{id:uuidFrom(i.id),amountCents:cents,email});
   const result=panel(p.status==='approved'?'Pix aprovado':'Pix pendente','## '+money(cents)+'\n-# HOMOLOGAÇÃO • Não use dinheiro real.',[row(button('status:'+p.id,'Consultar Pix',D.ButtonStyle.Primary),back())]);
   const actions=result.components[0].components.pop();
   if(p.qrCode)result.components[0].addTextDisplayComponents(txt('**Pix copia e cola**\n```\n'+p.qrCode.replace(/[`\r\n]/g,'')+'\n```'));
   if(p.qrImage&&/^[a-zA-Z0-9+/=]+$/.test(p.qrImage)){
    const b=Buffer.from(p.qrImage,'base64');if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
     result.files=[{attachment:b,name:'nero-pix-teste.png'}];result.components[0].addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-pix-teste.png')));
    }
   }
   result.components[0].addActionRowComponents(actions);
   if(!p.qrCode&&!result.files&&p.status!=='approved')throw Error('O Mercado Pago não retornou QR Code para este Pix de teste.');
   delete result.flags;result.flags=IsComponentsV2;await i.editReply(result);return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:status:')){
   await i.deferReply({flags:Ephemeral});
   const p=await api(i,'pix_status',{id:i.customId.split(':')[2]});
   const view=panel(p.status==='approved'?'Pix aprovado':'Aguardando aprovação','Saldo fictício   **'+money(p.balanceCents)+'**',[row(back())]);
   await i.editReply({...view,flags:IsComponentsV2});return true;
  }
  if(i.isButton()&&i.customId.startsWith('nstore:install:')){
   const [, ,key,id]=i.customId.split(':');if(!templates[key])throw Error('Modelo inválido.');
   const m=missing(i.guild);if(m.length)throw Error('Faltam permissões: '+m.join(', ')+'.');
   if(i.message?.flags?.has(Ephemeral))await i.deferUpdate();else await i.deferReply({flags:Ephemeral});
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:key});
   if(!reserved.start){
    await progress(i,'Instalação não iniciada',({busy:'Outra instalação está em andamento neste servidor.',running:'Esta instalação já está em andamento.',completed:'Esta instalação já foi concluída.',failed:'Esta operação já foi encerrada.',insufficient:'Saldo insuficiente. Recarregue sua carteira.'}[reserved.status]||'Operação indisponível.'),true);
    return true;
   }
   try{
    await progress(i,'Instalando '+templates[key].label,'**▰▰▱▱▱▱**   R$ 2,50 fictícios reservados\nCriando cargos e canais…').catch(()=>{});
    await build(i,key,id);
   }catch(e){
    let refunded=false;
    try{refunded=(await pending.settle(api,i,'install_fail',id)).status==='failed'}catch{}
    console.warn('[Nero Store] instalação incompleta',i.guild.id,id,e.code||e.name);
    await progress(i,'Instalação interrompida',(refunded?'**R$ 2,50 estornados** na carteira de teste.':'Estorno pendente de confirmação. Informe o código `'+id+'`.')+'\nOs itens já criados foram preservados. Confira as permissões e os limites do servidor.',true,0xf05c65);
    return true;
   }
   try{await pending.settle(api,i,'install_complete',id);}catch{
    await progress(i,'Estrutura criada • saldo em análise','Não repita a compra. Informe à equipe o código `'+id+'`.',true,0xffb648);
    return true;
   }
   await progress(i,'Instalação concluída',summary(key,i.guild)+'\n\n**R$ 2,50** debitados da carteira de teste.\nConfira os painéis e atribua os novos cargos.\n-# Operação '+id,true,0x41d4a7);
   return true;
  }
  if(i.isChatInputCommand()||i.isButton()&&i.customId==='nstore:open'){
   return navigate(i,async()=>home((await api(i,'balance')).balanceCents));
  }
  await i.reply({content:'Opção não reconhecida. Abra /nero-store novamente.',flags:Ephemeral});
 }catch(e){
  const message='⚠️ '+String(e.message||'Falha na loja.').slice(0,400);
  if(i.deferred&&i.isButton()&&i.message?.flags?.has(Ephemeral))await progress(i,'Operação interrompida',message,true,0xf05c65).catch(()=>{});else if(i.deferred||i.replied)await i.editReply({content:message}).catch(()=>{});else await i.reply({content:message,flags:Ephemeral}).catch(()=>{});
 }
 return true;
}
module.exports={preview,confirmation,recover,command,handle,config,authorized,accessMessage,amount,uuidFrom,home,panel};
