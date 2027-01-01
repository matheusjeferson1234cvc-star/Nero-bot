'use strict';
const D=require('discord.js');
const crypto=require('node:crypto');
const {templates,missing,install,channelNames}=require('./templates');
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
 const select=new D.StringSelectMenuBuilder().setCustomId('nstore:model').setPlaceholder('Escolha um modelo de servidor').addOptions(Object.entries(templates).map(([value,t])=>({label:t.label,value,description:'R$ 2,50 • instalação de teste'})));
 return panel('NERO PAY','### Sua carteira de teste\n**Saldo fictício:** '+money(balance)+'\n**Instalação:** R$ 2,50 por servidor\n**Recarga mínima:** R$ 10,00\n-# Homologação exclusiva do proprietário. Nenhuma cobrança real.',[row(select),row(button('pix','Recarregar via Pix',D.ButtonStyle.Primary),button('open','Atualizar saldo'))]);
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
  if(i.isButton()&&i.customId==='nstore:pix'){await i.showModal(modal());return true;}
  if(i.isStringSelectMenu()&&i.customId==='nstore:model'){
   const key=i.values[0];if(!templates[key])throw Error('Modelo inválido.');
   const missingPerms=missing(i.guild);if(missingPerms.length)throw Error('Faltam permissões: '+missingPerms.join(', ')+'.');
   const operation=crypto.randomUUID();
   await i.reply(panel('Confirmar instalação','**Servidor:** '+i.guild.name+'\n**Modelo:** '+templates[key].label+'\n**Valor:** R$ 2,50 fictícios\n**Canais:** '+channelNames(key).join(' • ')+'\n**Cargos:** '+templates[key].roles.join(', ')+'\nA instalação adiciona uma categoria privada e cargos sem privilégios, preservando os canais antigos. A alteração no Discord será real, mas a cobrança é de teste.',[row(button('confirm:'+key+':'+operation,'Confirmar instalação',D.ButtonStyle.Success),button('open','Voltar'))]));return true;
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
  if(i.isButton()&&i.customId.startsWith('nstore:confirm:')){
   const [, ,key,id]=i.customId.split(':');if(!templates[key])throw Error('Modelo inválido.');
   const m=missing(i.guild);if(m.length)throw Error('Faltam permissões: '+m.join(', ')+'.');
   await i.deferReply({flags:Ephemeral});
   const reserved=await api(i,'install_begin',{id,guildId:i.guild.id,template:key});
   if(!reserved.start){await i.editReply('Instalação não iniciada: '+({busy:'já existe uma instalação em andamento neste servidor',running:'já está em andamento',completed:'já concluída',failed:'já encerrada',insufficient:'saldo insuficiente'}[reserved.status]||'operação indisponível')+'.');return true;}
   let counts;
   try{counts=await install(i.guild,key);}
   catch(e){let refunded=false;try{refunded=(await api(i,'install_fail',{id})).status==='failed'}catch{};console.warn('[Nero Store] instalação incompleta',i.guild.id,id,e.code||e.name);await i.editReply('Instalação incompleta. '+(refunded?'O saldo fictício foi estornado.':'Não foi possível confirmar o estorno; informe o código '+id+'.')+' Os itens já criados foram preservados. Confira as permissões e os limites do servidor.');return true;}
   try{await api(i,'install_complete',{id});}catch(e){await i.editReply('Estrutura criada, mas não foi possível confirmar a finalização da carteira. Informe o código '+id+' e não repita a compra.');return true;}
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
module.exports={command,handle,config,authorized,accessMessage,amount,uuidFrom,home,panel};
