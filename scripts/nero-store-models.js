'use strict';
const sharp=require('sharp');
const path=require('node:path');
const dir=path.resolve(__dirname,'../assets/paineis');
const {templates}=require('../src/nero-store/catalog');
async function render(){
 const mark=await sharp(path.join(dir,'nero-pay.gif')).extract({left:0,top:0,width:215,height:240}).png().toBuffer();
 for(const [key,t] of Object.entries(templates)){
  const title=t.label.toUpperCase();
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240">
   <defs><linearGradient id="a" y2="1" x2="1"><stop stop-color="#0d0514"/><stop offset=".53" stop-color="#301651"/><stop offset="1" stop-color="#080414"/></linearGradient>
   <linearGradient id="b" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#f5eaff"/><stop offset="1" stop-color="#bc92ff"/></linearGradient></defs>
   <rect width="720" height="240" fill="url(#a)"/>
   <path d="M244 181H660" stroke="#9858ff"/>
   <g font-family="DejaVu Sans" font-weight="bold"><text x="244" y="77" fill="#d5bfff" font-size="22" letter-spacing="6">NERO STORE</text>
   <text x="240" y="151" fill="url(#b)" font-size="${Math.min(65,535/title.length)}">${title}</text></g></svg>`;
  await sharp(Buffer.from(svg)).composite([{input:mark,left:0,top:0}]).png({palette:true}).toFile(path.join(__dirname,'../src/nero-store/banners/store-'+key+'.png'));
 }
}
render().catch(e=>{console.error(e);process.exitCode=1});
