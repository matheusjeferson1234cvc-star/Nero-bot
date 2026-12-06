'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ARTICLES,CATEGORIES,calculate}=require('../src/boletins-data');
test('catálogo possui 31 artigos únicos e categorias válidas',()=>{assert.equal(ARTICLES.length,31);assert.equal(new Set(ARTICLES.map(a=>a.id)).size,31);for(const a of ARTICLES)assert.ok(CATEGORIES.some(c=>c.id===a.category));});
test('cálculo automático soma artigos, multas unitárias e aplica limite',()=>{const r=calculate(['01','28'],'normal',{'28':4},45);assert.equal(r.rawMinutes,50);assert.equal(r.minutes,45);assert.equal(r.fine,3580);assert.equal(r.capApplied,true);});
test('artigo 04 mantém os valores cadastrados e é identificável',()=>{const a=ARTICLES.find(x=>x.id==='04');assert.ok(a);assert.equal(a.normal,20);});
test('artigo desconhecido não entra no cálculo',()=>{const r=calculate(['01','XX'],'normal');assert.equal(r.articles.length,1);assert.equal(r.minutes,40);});
