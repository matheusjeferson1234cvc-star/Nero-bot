'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {buildRoster,pages,directionAllowed,v2Pages}=require('../src/hierarchy-logic');
const m=(id,roles,bot=false)=>({id,displayName:id,user:{bot},roles:{cache:new Map(roles.map(r=>[r,true]))}});
test('highest configured role counts once and bots excluded',()=>{const roles=new Map([['a',{name:'Alto'}],['b',{name:'Base'}]]),members=new Map([['1',m('1',['a','b'])],['2',m('2',['b'])],['3',m('3',['a'],true)]]);const x=buildRoster(['a','b'],roles,members);assert.equal(x.total,2);assert.deepEqual(x.groups.map(g=>g.members),[['1'],['2']]);});
test('each mention is on a separate line and pages stay within limit',()=>{const x=pages({total:150,groups:[{name:'Membros',members:Array.from({length:150},(_,i)=>String(100000000000000000n+BigInt(i)))}]},{count:true});assert.ok(x.length>1);assert.ok(x.every(p=>p.length<=1650));assert.ok(x[0].includes('\n• <@'));});
test('movement follows configured order',()=>{assert.equal(directionAllowed(['a','b','c'],'b','a','promote'),true);assert.equal(directionAllowed(['a','b','c'],'b','a','demote'),false);});

test('V2 keeps rank headers, one mention per line and bounded component count',()=>{
 const ids=Array.from({length:300},(_,i)=>String(100000000000000000n+BigInt(i)));
 const data={total:300,groups:[{name:'🎖️ Sargento',members:ids},{name:'Cabo',members:[]}]};
 const result=v2Pages(data,{count:true});
 assert.ok(result.length>1);
 for(const page of result){assert.ok(page.length<=10);assert.ok(page.reduce((n,x)=>n+x.length,0)<=1700);for(const section of page)assert.ok(section.startsWith('### '));}
 assert.equal(result.flat().join('\n').match(/<@\d+>/g).length,300);
 assert.ok(result[1][0].includes('continuação'));
 assert.ok(result.flat().some(x=>x.includes('Nenhum integrante')));
 assert.ok(result[0][0].includes('🎖️ SARGENTO'));
});
test('V2 limits many ranks per message and handles empty roster',()=>{
 const x=v2Pages({total:0,groups:Array.from({length:25},(_,i)=>({name:'Cargo '+i,members:[]}))},{count:false});
 assert.equal(x.flat().length,25);assert.ok(x.every(p=>p.length<=10));
 assert.equal(v2Pages({total:0,groups:[]}).length,1);
});
