'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ARTICLES,CATEGORIES,GENERAL_ARTICLES,TRAFFIC_ARTICLES,calculate}=require('../src/boletins-data');
test('catálogo possui 31 artigos únicos e categorias válidas',()=>{assert.equal(ARTICLES.length,31);assert.equal(new Set(ARTICLES.map(a=>a.id)).size,31);for(const a of ARTICLES)assert.ok(CATEGORIES.some(c=>c.id===a.category));});
test('cálculo automático soma artigos e multas unitárias sem teto fixo',()=>{const r=calculate(['01','28'],'normal',{'28':4},45);assert.equal(r.rawMinutes,50);assert.equal(r.minutes,50);assert.equal(r.fine,3580);assert.equal(r.capApplied,false);});
test('redução automática usa o valor reduzido de cada artigo sem ultrapassar a pena normal',()=>{const r=calculate(['01','02','04'],'reduced');assert.equal(r.minutes,76);assert.equal(r.articles.length,3);});
test('artigo 04 mantém os valores cadastrados e é identificável',()=>{const a=ARTICLES.find(x=>x.id==='04');assert.ok(a);assert.equal(a.normal,20);});
test('artigo desconhecido não entra no cálculo',()=>{const r=calculate(['01','XX'],'normal');assert.equal(r.articles.length,1);assert.equal(r.minutes,40);});

test('formulário separa crimes gerais e crimes de trânsito sem duplicar artigos',()=>{
 assert.equal(GENERAL_ARTICLES.length+TRAFFIC_ARTICLES.length,ARTICLES.length);
 assert.deepEqual(TRAFFIC_ARTICLES.map(a=>a.id),['15','16','22']);
 assert.ok(GENERAL_ARTICLES.every(a=>!['15','16','22'].includes(a.id)));
});
test('cálculo não duplica artigo selecionado e mantém fiança',()=>{
 const r=calculate(['21','21'],'normal');
 assert.equal(r.articles.length,1);
 assert.equal(r.bail,5000);
});
