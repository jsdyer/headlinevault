import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {query,compare,crossover,saved,average,urls,exportRows} from '../web/model.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../web/'+f+'.json',import.meta.url)));
const config=read('edition'),data=read('words');
const q={first:'Montreal',second:'Toronto',lang:'en',smooth:3,start:1800,end:2022};
test('every saved group has its stated coverage and a source',()=>{
 assert.equal(config.groups.length,data.sources.length);
 for(const [code,label,...words] of config.groups){
  const entry=data.sources.find(s=>s.label===label);
  assert.equal(new URL(entry.url).searchParams.get('content'),words.join(','));
  for(const w of words){
   const a=data.corpora[code][w];
   assert.equal(a.length,config.end-config.start+1);
   assert.ok(a.every(n=>n>=0&&Number.isFinite(n)));
  }
 }
});
test('a new phrase works outside the saved groups',()=>{
 const custom=query({...q,first:'  maple   tree ',second:'apple tree'},config);
 assert.equal(saved(custom,data),false);
 const path=new URL(urls(custom).embed);
 assert.equal(path.pathname,'/ngrams/interactive_chart');
 assert.equal(path.searchParams.get('content'),'maple tree,apple tree');
 assert.equal(new URL(urls(custom).graph).origin,'https://books.google.com');
 assert.equal(saved({...q,first:'constructor'},data),false);
});
test('validate date order, corpus, distinct terms and phrase length',()=>{
 for(const change of [{lang:'other'},{first:'Toronto'},{start:2022},{first:'a b c d e f g h'},{end:2099},{first:'=x'},{first:'a,b'}]){
   assert.throws(()=>query({...q,...change},config));
 }
 assert.equal(query({...q,first:'l’été'},config).first,'l’été');
});
test('averaging respects the selected range and zero is a value',()=>{
 assert.deepEqual(average([0,2,7],1),[1,3,4.5]);
 assert.deepEqual(average([0,1],5),[.5,.5]);
 const [a]=compare({...q,start:2021},data);
 assert.equal(a.smooth[0],(a.raw[0]+a.raw[1])/2);
});
test('historical comparison and export use the correct years',()=>{
 const lines=compare(q,data);
 assert.equal(lines[0].raw[0],data.corpora.en.Montreal[100]);
 assert.equal(lines[1].raw.at(-1),data.corpora.en.Toronto.at(-1));
 assert.equal(lines[0].peak,1928);
 assert.deepEqual(crossover(lines,1800),{year:1902,leader:1});
 assert.equal(exportRows(q,lines).split('\n').length,224);
 assert.equal(Math.max(...compare(q,data,true)[0].values),100);
});
test('a short-lived reversal is ignored',()=>{
 const s=[{smooth:[1,1,1,1,1,0,1,1,1,1,1]},{smooth:[0,0,0,0,0,1,0,0,0,0,0]}];
 assert.equal(crossover(s,1900),null);
});
