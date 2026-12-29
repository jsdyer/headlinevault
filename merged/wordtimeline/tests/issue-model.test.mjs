import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lastPass,laterLead,editions,lookup,chartOptions} from '../web/issue-model.mjs';
import {compare} from '../web/model.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../web/'+name+'.json',import.meta.url)));
const data=read('words'),config=read('edition');
const papers=editions(data,config.issues);

test('every issue uses an actual unbroken annual lead from a strict reversal',()=>{
  assert.equal(papers.length,config.issues.length);
  assert.deepEqual(papers.slice(0,8).map(p=>p.year),[1901,1939,1966,1895,1946,2018,1987,1885]);
  for(const p of papers){
    assert.ok(p.choices.includes(p.year));
    for(const [i] of p.pairs.entries()){
      const q=chartOptions(p,i,data),s=compare(q,data);
      assert.equal(q.smooth,0);
      assert.deepEqual(laterLead(s,q.start),{leader:1,year:p.year});
      assert.ok(s[0].raw[10]>s[1].raw[10]);
      assert.ok(s[0].raw.slice(11).every((v,j)=>s[1].raw[j+11]>v));
    }
  }
});
test('the double issue uses exact case for the cities and lower case for the devices',()=>{
  const english=data.corpora.en, i=1901-data.start;
  for(const [term,previous,now] of [['Toronto',22.71,23.44],['Montreal',22.82,22.92],
     ['telephone',14.32,16.99],['telegraph',15.09,16.32]]){
    assert.equal(+english[term][i-1].toFixed(2),previous);
    assert.equal(+english[term][i].toFixed(2),now);
  }
});
test('last lead works both ways and requires a change without a tie',()=>{
  assert.equal(lastPass([2,9,1,5,8],[3,2,3,1,4],2000),2003);
  for(const a of [[3,3,3],[0,0,0],[2,1,3],[1],[4,1,1]])assert.equal(lastPass(a,[1,1,1],2010),null);
  assert.deepEqual(laterLead([{raw:[1,2]},{raw:[2,1]}],1877),{leader:0,year:1878});
  assert.equal(laterLead([{raw:[1,2]},{raw:[2,2]}],1877),null);
});
test('works with a new story and skips inconsistent or unavailable records',()=>{
  const story=['new','Extra','en',[1960,1996,2003],['Internet','telephone']];
  assert.deepEqual(editions(data,[...config.issues,story]).at(-1).year,1996);
  assert.deepEqual(editions(data,[[...story,['coffee','tea']],['x','y','en',[1,2,3],['test','missing']]]),[]);
  assert.deepEqual(editions(null,config.issues),[]);
});
test('copied answers open unscored, invalid or duplicate ids return to a question',()=>{
  assert.deepEqual(lookup('#issue=double&view=answer',papers),{index:0,stale:false,solved:true});
  assert.equal(lookup('#issue=bike&view=play',papers).index,6);
  for(const key of ['none','double&issue=train']){
    assert.deepEqual(lookup('#issue='+key+'&view=answer',papers),{index:0,stale:true,solved:false});
  }
});
