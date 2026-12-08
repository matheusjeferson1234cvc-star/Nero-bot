'use strict';
const names=['painelstatus','manutencao'];
const commands=[
 {name:'painelstatus',description:'Publicar ou atualizar o painel oficial de status do Nero',default_member_permissions:'8',options:[{type:7,name:'canal',description:'Canal de texto do painel oficial',required:false,channel_types:[0]}]},
 {name:'manutencao',description:'Alterar o estado de manutenção do Nero',default_member_permissions:'8',options:[{type:3,name:'estado',description:'Ativar ou desativar manutenção',required:true,choices:[{name:'Ativar',value:'on'},{name:'Desativar',value:'off'}]}]}
];
function official(id,configured=process.env.NERO_OFFICIAL_GUILD_ID){
 const expected=String(configured||'').trim();
 return /^\\d{17,20}$/.test(expected)&&String(id||'')===expected;
}
function forGuild(id,definitions,configured=process.env.NERO_OFFICIAL_GUILD_ID){
 const normal=definitions.filter(c=>!names.includes(c.name));
 return official(id,configured)?[...normal,...commands]:normal;
}
function state({maintenance=false,discord,site,database='online'}){
 if(maintenance)return 'maintenance';
 if(discord==='offline')return 'offline';
 if([discord,site,database].some(x=>x==='offline'))return 'degraded';
 if([discord,site,database].some(x=>x!=='online'))return 'unknown';
 return 'online';
}
function dbStatus(body){
 if(!body||typeof body!=='object')return 'unknown';
 const value=body.database??body.supabase??body.db??body.services?.database??body.services?.supabase;
 const raw=typeof value==='object'&&value!==null?(value.status??value.ok??value.connected??value.ready):value;
 if(raw===true||['online','ok','healthy','operational','connected','up'].includes(String(raw).toLowerCase()))return 'online';
 if(raw===false||['offline','error','unhealthy','down','disconnected','failed'].includes(String(raw).toLowerCase()))return 'offline';
 return 'unknown';
}
module.exports={names,commands,official,forGuild,state,dbStatus};
