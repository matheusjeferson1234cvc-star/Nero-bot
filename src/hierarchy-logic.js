'use strict';
function buildRoster(roleIds, roles, members, showEmpty=false){
 const seen=new Set(), groups=[];
 for(const id of [...new Set(roleIds)]){
  const role=roles.get(id); if(!role)continue;
  const people=[];
  for(const member of members.values()){
   if(member.user.bot||seen.has(member.id)||!member.roles.cache.has(id))continue;
   seen.add(member.id);people.push(member);
  }
  people.sort((a,b)=>a.displayName.localeCompare(b.displayName,'pt-BR')||a.id.localeCompare(b.id));
  if(showEmpty||people.length)groups.push({id,name:role.name,members:people.map(m=>m.id)});
 }
 return {groups,total:seen.size};
}
const clean=s=>String(s).replace(/[@`*_~|<>#\\]/g,'').replace(/[\r\n]/g,' ').slice(0,100);
function pages(data,settings){
 const lines=['# 🏅 '+(settings.titleStyle==='normal'?'Estrutura hierárquica':'ESTRUTURA HIERÁRQUICA'),'**Efetivo geral: '+data.total+' membros**',''];
 for(const g of data.groups){
  lines.push('**'+clean(settings.titleStyle==='normal'?g.name:g.name.toLocaleUpperCase('pt-BR'))+(settings.count===false?'':' — '+g.members.length)+'**');
  if(g.members.length)for(const id of g.members)lines.push('• <@'+id+'>');
  else lines.push('_Nenhum membro._');
  lines.push('');
 }
 const out=[];let page='';
 for(const line of lines){if(page.length+line.length+1>1650){out.push(page.trim());page='';}page+=line+'\n';}
 if(page.trim())out.push(page.trim());
 return out.length?out:['Sem cargos cadastrados.'];
}
function directionAllowed(ids,oldId,newId,action){
 const a=ids.indexOf(oldId),b=ids.indexOf(newId);
 return a>=0&&b>=0&&(action==='promote'?b<a:b>a);
}
// Mantém cada patente identificada mesmo quando precisa continuar em outra mensagem.
function v2Pages(data,settings={}){
 const out=[];let sections=[],used=0;
 const flush=()=>{if(sections.length){out.push(sections);sections=[];used=0;}};
 for(const g of data.groups){
  const name=clean(settings.titleStyle==='normal'?g.name:g.name.toLocaleUpperCase('pt-BR'))||'Cargo';
  const hasEmoji=/\p{Extended_Pictographic}/u.test(name);
  const heading=(hasEmoji?'':'🎖️ ')+name+(settings.count===false?'':' · '+g.members.length+' '+(g.members.length===1?'membro':'membros'));
  const lines=g.members.length?g.members.map(id=>'• <@'+id+'>'):['_Nenhum integrante._'];
  let index=0;
  while(index<lines.length){
   const title='### '+heading+(index?' (continuação)':'');
   if(sections.length>=10||used+title.length+lines[index].length+2>1700)flush();
   let block=title;
   do{block+='\n'+lines[index++];}while(index<lines.length&&used+block.length+lines[index].length+1<=1700);
   sections.push(block);used+=block.length;
   if(index<lines.length)flush();
  }
 }
 flush();return out.length?out:[['_Nenhum integrante nos cargos cadastrados._']];
}
module.exports={buildRoster,pages,directionAllowed,v2Pages};
