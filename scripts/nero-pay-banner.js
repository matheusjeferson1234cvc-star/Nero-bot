// Reaproveita a animação do símbolo N dos painéis oficiais.
const sharp=require('sharp');
const path=require('node:path');
const dir=path.join(__dirname,'../assets/paineis');
async function render(){
 const src=sharp(path.join(dir,'boletins.gif'),{animated:true});
 const {delay}=await src.metadata();
 const pixels=await src.removeAlpha().raw().toBuffer();
 const frames=[];
 for(let i=0;i<delay.length;i++){
  const a=i*2*Math.PI/delay.length;
  const shine=210+490*(1-Math.cos(a))/2;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240">
  <defs>
   <linearGradient id="fade"><stop stop-color="#100204" stop-opacity="0"/><stop offset=".09" stop-color="#100204"/><stop offset="1" stop-color="#060406"/></linearGradient>
   <radialGradient id="red"><stop stop-color="#e9000c" stop-opacity=".38"/><stop offset="1" stop-color="#a00709" stop-opacity="0"/></radialGradient>
   <linearGradient id="silver" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".45" stop-color="#ffecec"/><stop offset=".51" stop-color="#ac8990"/><stop offset=".87" stop-color="#fff"/><stop offset="1" stop-color="#ef7676"/></linearGradient>
   <linearGradient id="light" gradientUnits="userSpaceOnUse" x1="${shine-50}" x2="${shine+50}"><stop stop-color="white" stop-opacity="0"/><stop offset=".5" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
   <text id="pay" font-family="DejaVu Sans" font-size="76" font-weight="bold" x="267" y="148" transform="skewX(-10)">NERO PAY</text>
  </defs>
  <rect x="208" width="512" height="240" fill="url(#fade)"/>
  <ellipse cx="452" cy="132" rx="255" ry="130" fill="url(#red)"/>
  <path d="M260 57H375 M534 57H650" stroke="#c91623"/>
  <text x="455" y="64" text-anchor="middle" fill="#ffe9e9" font-family="DejaVu Sans" letter-spacing="9" font-size="19" font-weight="bold">STORE</text>
  <g xmlns:xlink="http://www.w3.org/1999/xlink">
   <use xlink:href="#pay" fill="#72030b" y="5" stroke="#ce0913" stroke-width="2"/>
   <use xlink:href="#pay" fill="url(#silver)" stroke="#ffe3e3"/>
   <use xlink:href="#pay" fill="url(#light)"/>
   <use xlink:href="#pay" transform="translate(0 270) scale(1 -.68)" fill="#c31b22" opacity=".23"/>
  </g>
  <path d="M223 161H711" stroke="#fd111b" opacity=".37"/>
  ${Array.from({length:54},(_,n)=>'<circle cx="'+(236+n*137%480+10*Math.sin(a+n))+'" cy="'+(n*73%240+13*Math.cos(a+n))+'" r="'+(.3+n%4*.3)+'" fill="#fc3828" opacity="'+(.35+.3*Math.sin(n+a))+'"/>').join('')}
  </svg>`;
  const raw={width:720,height:240,channels:3};
  frames.push(await sharp(pixels.subarray(i*518400,(i+1)*518400),{raw}).composite([{input:Buffer.from(svg)}]).raw().toBuffer());
 }
 await sharp(Buffer.concat(frames),{raw:{width:720,height:240*delay.length,pageHeight:240,channels:4}})
  .gif({delay,loop:0,colours:192,dither:0,effort:4}).toFile(path.join(dir,'nero-pay.gif'));
}
render().catch(e=>{console.error(e);process.exitCode=1});
