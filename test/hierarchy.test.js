'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {buildRoster,pages,directionAllowed}=require('../src/hierarchy-logic');
const m=(id,roles,bot=false)=>({id,displayName:id,user:{bot},roles:{cache:new Map(roles.map(r=>[r,true]))}});
test('highest configured role counts once and bots excluded',()=>{const roles=new Map([['a',{name:'Alto'}],['b',{name:'Base'}]]),members=new Map([['1',m('1',['a','b'])],['2',m('2',['b'])],['3',m('3',['a'],true)]]);const x=buildRoster(['a','b'],roles,members);assert.equal(x.total,2);assert.deepEqual(x.groups.map(g=>g.members),[['1'],['2']]);});
test('each mention is on a separate line and pages stay within limit',()=>{const x=pages({total:150,groups:[{name:'Membros',members:Array.from({length:150},(_,i)=>String(100000000000000000n+BigInt(i)))}]},{count:true});assert.ok(x.length>1);assert.ok(x.every(p=>p.length<=1650));assert.ok(x[0].includes('\n• <@'));});
test('movement follows configured order',()=>{assert.equal(directionAllowed(['a','b','c'],'b','a','promote'),true);assert.equal(directionAllowed(['a','b','c'],'b','a','demote'),false);});
