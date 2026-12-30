// Regerar com Montserrat instalada e sharp 0.34.5.
const sharp = require('sharp');
const path = require('node:path');
const panels = {
  registro:'REGISTRO', metas:'METAS', recrutamento:'RECRUTAMENTO',
  ponto:'BATE-PONTO', justificativas:'JUSTIFICATIVAS', atendimento:'ATENDIMENTO',
  reunioes:'REUNIÕES', boletins:'BOLETINS', hierarquia:'HIERARQUIA',
  competicoes:'COMPETIÇÕES', provas:'PROVAS', efetivo:'EFETIVO GERAL'
};
const width=960, height=240, count=32;
async function render(key,title) {
  const frames=[];
  for(let i=0;i<count;i++){
    const angle=i*360/count;
    const x=255+610*(1-Math.cos(angle*Math.PI/180))/2;
    const svg=`<svg width="960" height="240" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x2="1" y2="0.35"><stop stop-color="#630e24"/><stop offset=".34" stop-color="#1d0f19"/><stop offset="1" stop-color="#0a0b12"/></linearGradient>
      <linearGradient id="red" x2="0.2" y2="1"><stop stop-color="#ff5660"/><stop offset="1" stop-color="#ca0039"/></linearGradient>
    </defs>
    <rect width="960" height="240" fill="url(#bg)"/>
    <path d="M0 170L73 0H103L0 240M960 0L856 240H886L960 70M960 95L898 240H960" fill="#e72143" opacity=".12"/>
    <circle cx="133" cy="120" r="85" stroke="#873048" stroke-width="2" fill="#130e17"/>
    <circle cx="133" cy="120" r="85" stroke="#ff3956" stroke-width="4" fill="none" stroke-dasharray="64 203.035" transform="rotate(${angle} 133 120)"/>
    <g transform="translate(133 120) skewX(-12)">
    <path d="M-47 44V-44H-20L20 10V-44H47V44H20L-20 -10V44Z" fill="url(#red)"/>
    <path d="M-47 -44H-20L47 44H20Z" fill="white"/></g>
    <g font-family="Montserrat" font-weight="900">
    <text x="264" y="76" font-size="24" letter-spacing="7" fill="#ff4962">NERO</text>
    <text x="262" y="153" font-size="63" fill="#fff">${title}</text></g>
    <path d="M266 184H892" stroke="#542131" stroke-width="3"/>
    <path d="M${x+11} 184h16" stroke="#ff4255" stroke-linecap="round" stroke-width="5"/>
    </svg>`;
    frames.push(await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer());
  }
  await sharp(Buffer.concat(frames),{raw:{width,height:height*count,channels:3,pageHeight:height}})
    .gif({loop:0,delay:Array(count).fill(90),colours:96,dither:0,effort:4})
    .toFile(path.join(__dirname,'../assets/paineis',key+'.gif'));
}
(async()=>{for(const [key,title] of Object.entries(panels))await render(key,title)})();
