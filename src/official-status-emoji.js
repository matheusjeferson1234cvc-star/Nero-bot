'use strict';
// Tiny looping GIF: native Discord custom emoji, not an animated banner.
const themes={online:[34,197,94],offline:[239,68,68],degraded:[234,179,8],maintenance:[59,130,246]};
const aliases={unknown:'degraded'};
const fallback={online:'🟢',offline:'🔴',degraded:'🟡',maintenance:'🔵'};
function key(mode){return Object.hasOwn(themes,mode)?mode:aliases[mode]||'degraded';}
function pulseGif(mode){
 const rgb=themes[key(mode)],size=32,frames=8;
 const bytes=[],put=(...v)=>bytes.push(...v),word=v=>put(v&255,v>>8&255),ascii=s=>put(...Buffer.from(s,'ascii'));
 ascii('GIF89a');word(size);word(size);put(0xF2,0,0);
 // Global palette: transparent, outer halo, inner halo, solid dot, highlight.
 put(0,0,0,...rgb.map(v=>Math.round(v*.35)),...rgb.map(v=>Math.round(v*.65)),...rgb,...rgb.map(v=>Math.round(v*.5+127)),0,0,0,0,0,0,0,0,0);
 put(0x21,0xff,11);ascii('NETSCAPE2.0');put(3,1,0,0,0);
 for(let f=0;f<frames;f++){
  put(0x21,0xf9,4,9);word(10);put(0,0);
  put(0x2c);word(0);word(0);word(size);word(size);put(0,3);
  const data=[],radius=10+3*Math.sin(f*Math.PI/4),core=6.5;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const r=Math.hypot(x-15.5,y-15.5);
   const pix=r<=core?(Math.hypot(x-13,y-13)<2?4:3):r<=radius-2?2:r<=radius?1:0;
   // LZW clear + pixel, four bits each, no dictionary growth.
   data.push(8|(pix<<4));
  }
  data.push(9);
  for(let p=0;p<data.length;p+=255){const block=data.slice(p,p+255);put(block.length,...block);}
  put(0);
 }
 put(0x3b);
 return Buffer.from(bytes);
}
const cooldown=new Map(),inflight=new Map();
async function statusEmoji(g,mode){
 const k=key(mode),name='nero_status_'+k,cacheKey=g.id+':'+name;
 const find=()=>[...g.emojis.cache.values()].find(e=>e.name===name&&e.animated&&e.available!==false&&!e.roles?.cache?.size);
 const format=e=>'<a:'+e.name+':'+e.id+'>';
 let e=find();if(e)return format(e);
 if(inflight.has(cacheKey))return inflight.get(cacheKey);
 if(Date.now()<(cooldown.get(cacheKey)||0))return fallback[k];
 const work=(async()=>{
  try{
   await g.emojis.fetch();e=find();
   if(!e)e=await g.emojis.create({attachment:pulseGif(k),name,reason:'Nero Status: indicador animado oficial'});
   if(!e.animated)throw Error('Emoji não animado');
   return format(e);
  }catch{
   cooldown.set(cacheKey,Date.now()+30*60000);
   return fallback[k];
  }
 })();
 inflight.set(cacheKey,work);
 try{return await work;}finally{inflight.delete(cacheKey);}
}
async function brandEmoji(g){
 const name='nero_status_logo',cacheKey=g.id+':'+name;
 const find=()=>[...g.emojis.cache.values()].find(e=>e.name===name&&e.available!==false&&!e.roles?.cache?.size);
 const format=e=>'<'+(e.animated?'a':'')+':'+e.name+':'+e.id+'>';
 let e=find();if(e)return format(e);
 if(inflight.has(cacheKey))return inflight.get(cacheKey);
 if(Date.now()<(cooldown.get(cacheKey)||0))return '🐦‍⬛';
 const work=(async()=>{
  try{
   await g.emojis.fetch();e=find();
   if(!e)e=await g.emojis.create({attachment:g.client.user.displayAvatarURL({extension:'png',size:128,forceStatic:true}),name,reason:'Nero Status: ícone oficial'});
   return format(e);
  }catch{cooldown.set(cacheKey,Date.now()+30*60000);return '🐦‍⬛';}
 })();
 inflight.set(cacheKey,work);
 try{return await work;}finally{inflight.delete(cacheKey);}
}
module.exports={pulseGif,statusEmoji,brandEmoji};
