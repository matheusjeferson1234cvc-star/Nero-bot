'use strict';
// Mesmo módulo nos dois serviços. Nenhum dado de membro é gravado em disco.
const colors = {green:'#087554', red:'#b4233c', amber:'#965706', blue:'#2459ad'};
const clean = value => String(value ?? '').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/g,' ').trim();
const date = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});

async function portrait(sharp,url,size) {
 if (!url) return null;
 try {
  const src = new URL(url);
  if (src.origin !== 'https://cdn.discordapp.com' || !/^\/(avatars|guilds|icons|embed\/avatars)\//.test(src.pathname)) return null;
  const response = await fetch(src,{signal:AbortSignal.timeout(1500),redirect:'error'});
  const limit = 1024*1024;
  if (!response.ok || !/^image\/(png|jpeg|webp|gif)\b/i.test(response.headers.get('content-type')) ||
      Number(response.headers.get('content-length')) > limit) {
   await response.body?.cancel();
   return null;
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of response.body) {
   length += chunk.length;
   if (length > limit) return null;
   chunks.push(chunk);
  }
  const mask = Buffer.from('<svg width="'+size+'" height="'+size+'"><circle cx="50%" cy="50%" r="50%"/></svg>');
  return await sharp(Buffer.concat(chunks),{limitInputPixels:1048576})
   .resize(size,size).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
 } catch { return null; }
}

// O servidor pode não ter fontes. Desenhar os glifos evita depender do Pango.
const fonts = new Map();
function fontFor(weight, subset) {
 const file = require.resolve('@fontsource/noto-sans/files/noto-sans-'+subset+'-'+weight+'-normal.woff');
 if (!fonts.has(file)) {
  const b = require('node:fs').readFileSync(file);
  fonts.set(file, require('opentype.js').parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
 }
 return fonts.get(file);
}

function lettering(text,width,size,weight,fill) {
 const latin = fontFor(weight,'latin');
 let x=0, y=size;
 const paths=[];
 for (const word of text.normalize('NFC').split(' ')) {
  const letters=Array.from(word,ch=>{
   if (/^[\uFE0E\uFE0F\u200D]$/u.test(ch)) return null;
   let font=latin;
   for (const subset of ['latin-ext','cyrillic','greek']) {
    if (font.charToGlyphIndex(ch)) break;
    font=fontFor(weight,subset);
   }
   if (!font.charToGlyphIndex(ch)) {
    if (/[\p{L}\p{N}]/u.test(ch)) throw Error('Usar mensagem original para este alfabeto');
    return null;
   }
   const glyph=font.charToGlyph(ch);
   return {glyph,advance:glyph.advanceWidth*size/font.unitsPerEm};
  }).filter(Boolean);
  if (!letters.length) continue;
  const space=x ? size*0.26 : 0;
  if (x && x+space+letters.reduce((w,l)=>w+l.advance,0)>width) {
   x=0; y+=size+7;
  } else x+=space;
  for (const {glyph,advance} of letters) {
   if (x+advance>width) { x=0; y+=size+7; }
   paths.push(glyph.getPath(x,y,size).toPathData(2));
   x+=advance;
  }
 }
 if (!paths.length) throw Error('Campo sem caracteres disponíveis na fonte');
 const height=Math.ceil(y+size*0.28);
 const input=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="${fill}" d="${paths.join(' ')}"/></svg>`);
 return {input,height};
}

async function draw({name,guild,avatar,icon,title,status,tone,fields}) {
 const sharp = require('sharp');
 const color = Object.hasOwn(colors,tone) ? colors[tone] : colors.blue;
 const layers = [];
 const svg = body => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="310">'+body+'</svg>');
 async function label(value,left,top,width,size,fill='#19283b',bold=true,maxHeight=Infinity) {
  const text = clean(value) || '—';
  if (text.length > 2400) throw Error('Texto extenso demais para o comprovante');
  const {input,height}=lettering(text,width,size,bold?700:400,fill);
  if (height > maxHeight && size>18) return label(value,left,top,width,size-3,fill,bold,maxHeight);
  if (height > maxHeight || top+height>3800) throw Error('Campo fora da área de impressão');
  layers.push({input,left,top});
  return top + height;
 }
 const [photo,logo] = await Promise.all([portrait(sharp,avatar,152),portrait(sharp,icon,48)]);
 const display = clean(name) || 'Membro';
 layers.push({input:svg('<circle cx="145" cy="144" r="76" fill="#203850"/>'),left:0,top:0});
 if (photo) layers.push({input:photo,left:69,top:68});
 else {
  const initials = display.match(/(?<!\S)[\p{L}\d]/gu)?.slice(0,2).join('').toUpperCase() || 'N';
  await label(initials,initials.length===1?126:109,124,100,48,'#ffffff');
 }
 if (logo) layers.push({input:logo,left:184,top:179});
 const short = (s,n) => Array.from(clean(s)).length>n ? Array.from(clean(s)).slice(0,n-1).join('')+'…' : clean(s);
 await label(short(display,22),258,68,575,34,'#19283b',true,46);
 await label(short(guild || 'Nero Bot',28),258,125,575,24,'#506279',false,34);
 const end = await label(clean(status).toUpperCase(),304,184,506,21,color,true,70);
 const borderH = end-184+34;
 layers.unshift({input:svg('<rect x="258" y="167" width="574" height="'+borderH+'" rx="25" fill="white" stroke="'+color+'" stroke-width="2"/><circle cx="282" cy="194" r="7" fill="'+color+'"/>'),left:0,top:0});
 let y = Math.max(260,end+54);
 const divider = y;
 y = await label(title,68,y+36,764,36) + 44;
 for (const [key,value] of fields) {
  if (!clean(value)) continue;
  y = await label(clean(key).toUpperCase(),68,y,764,21,'#53657b') + 13;
  y = await label(value,68,y,764,29,'#19283b',clean(value).length<70) + 36;
  if (y>3600) throw Error('Usar mensagem completa em texto');
 }
 const footer = y+8;
 await label('NERO  •  COMPROVANTE DIGITAL',68,footer+29,470,18,'#53657b');
 await label(date.format(new Date())+' BRT',578,footer+29,260,18,'#53657b',false);
 const height = footer+100;
 const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}">
 <rect width="900" height="${height}" fill="#f6f8fb"/><rect width="900" height="9" fill="${color}"/>
 <rect x="23" y="30" width="854" height="${height-53}" rx="30" stroke="#d4dce6" stroke-width="2" fill="none"/>
 <path d="M68 ${divider}H832 M68 ${footer}H832" stroke="#d4dce6" stroke-width="2"/></svg>`);
 return sharp(base).composite(layers).png().toBuffer();
}
// Limitar memória nativa em encerramentos simultâneos de ponto.
const waiting=[];
let active=0;
async function render(model) {
 if (active>=2) await new Promise(resolve=>waiting.push(resolve));
 else active++;
 try { return await draw(model); }
 finally {
  const next=waiting.shift();
  if (next) next();
  else active--;
 }
}
module.exports={render};
