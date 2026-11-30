'use strict';
// Processo independente: usa apenas REST, não abre uma segunda conexão Gateway.
const interval=30000,grace=150000;
const idPattern=/^\d{17,20}$/;
function flatten(components){return (components||[]).flatMap(c=>[c,...flatten(c.components)]);}
function inspect(message,now=Date.now()){
 const nodes=flatten(message.components),header=nodes.find(n=>n.type===10&&n.content?.includes('| Nero Bot OFICIAL'));
 const footer=nodes.find(n=>n.type===10&&n.content?.includes('NERO BOT • Monitoramento automático'));
 const info=nodes.find(n=>n.type===10&&n.content?.includes('**Estado:**'));
 const stamp=Number(footer?.content.match(/Última verificação: <t:(\d+):R>/)?.[1])*1000;
 if(!header||!footer||!info||!Number.isFinite(stamp)||stamp>now+60000)return null;
 return {stamp,stale:now-stamp>=grace,offline:info.content.includes('**Estado:** '+String.fromCharCode(96)+'OFFLINE'+String.fromCharCode(96))};
}
function offlinePayload(message,site='NÃO VERIFICADO'){
 const components=JSON.parse(JSON.stringify(message.components));
 const root=components.find(c=>c.type===17);
 if(!root)throw Error('Container de status ausente.');
 root.accent_color=0xef4444;
 const nodes=flatten(components),status=nodes.find(n=>n.type===10&&n.content?.startsWith('## ')&&n.content.includes('\n> ')&&!n.content.includes('| Nero Bot OFICIAL'));
 const info=nodes.find(n=>n.type===10&&n.content?.includes('**Estado:**'));
 if(!status||!info)throw Error('Campos de status ausentes.');
 status.content='## 🔴 Sistema OFFLINE\n> O Nero não enviou uma nova verificação dentro do prazo. Aguarde o restabelecimento do serviço.';
 const q=String.fromCharCode(96);
 info.content='### 📡 INFORMAÇÕES DO SERVIÇO\n**Estado:** '+q+'OFFLINE'+q+'\n**Latência do Discord:** '+q+'Não disponível'+q+'\n**Site oficial:** '+q+site+q+'\n**Verificação:** automática a cada 60 segundos';
 // O timestamp do Nero fica intacto: editar o cartão não renova o heartbeat.
 return {components,flags:32768,allowed_mentions:{parse:[],users:[],roles:[]}};
}
async function siteStatus(url){
 if(!url)return 'NÃO VERIFICADO';
 try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return 'NÃO VERIFICADO';
 const res=await fetch(u,{signal:AbortSignal.timeout(5000),cache:'no-store'});
 const value=res.ok?'ONLINE':res.status>=500?'OFFLINE':'NÃO VERIFICADO';
 await res.body?.cancel().catch(()=>{});return value;
 }catch{return 'OFFLINE';}
}
function settings(env=process.env){
 const token=String(env.DISCORD_TOKEN||'').trim(),guild=String(env.NERO_OFFICIAL_GUILD_ID||'').trim(),channel=String(env.NERO_STATUS_CHANNEL_ID||'').trim(),message=String(env.NERO_STATUS_MESSAGE_ID||'').trim();
 if(!token||![guild,channel,message].every(x=>idPattern.test(x)))throw Error('Configure DISCORD_TOKEN, NERO_OFFICIAL_GUILD_ID, NERO_STATUS_CHANNEL_ID e NERO_STATUS_MESSAGE_ID no ambiente privado.');
 return {token,guild,channel,message,site:env.CENTRAL_API_URL};
}
function api(token){
 return async(path,method='GET',body)=>{
  const res=await fetch('https://discord.com/api/v10'+path,{method,headers:{Authorization:'Bot '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error('Discord REST HTTP '+res.status);
  return res.json();
 };
}
async function check(cfg,request,botId,now=()=>Date.now(),probeSite=siteStatus){
 const ch=await request('/channels/'+cfg.channel);
 if(ch.guild_id!==cfg.guild||ch.type!==0)throw Error('Canal não pertence ao servidor oficial.');
 const path='/channels/'+cfg.channel+'/messages/'+cfg.message;
 const first=await request(path);
 if(first.author?.id!==botId||first.channel_id!==cfg.channel)throw Error('Mensagem não pertence ao Nero.');
 const before=inspect(first,now());
 if(!before||!before.stale||before.offline)return false;
 const site=await probeSite(cfg.site);
 // Segunda leitura evita sobrescrever uma atualização recente do bot.
 const latest=await request(path),current=inspect(latest,now());
 if(latest.author?.id!==botId||latest.channel_id!==cfg.channel||!current||!current.stale||current.offline||current.stamp!==before.stamp)return false;
 await request(path,'PATCH',offlinePayload(latest,site));
 return true;
}
async function main(){
 const cfg=settings(),request=api(cfg.token),me=await request('/users/@me');
 if(!me.bot)throw Error('Use o token de bot do Nero.');
 console.log('[Nero Monitor] Verificação independente ativa.');
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{if(await check(cfg,request,me.id))console.log('[Nero Monitor] Painel marcado OFFLINE.');}catch(e){console.warn('[Nero Monitor] '+e.message);}finally{busy=false;}};
 await tick();setInterval(tick,interval);
}
if(require.main===module)main().catch(e=>{console.error('[Nero Monitor] '+e.message);process.exitCode=1;});
module.exports={inspect,offlinePayload,check,settings};
