import test from 'node:test';
import assert from 'node:assert/strict';
import {words,countTitles,compareTitles,titleQuery} from '../web/coverage/match.mjs';
test('matches whole words in the same title once and recognizes a missing word',()=>{
  const weeks=[{start:'2026-11-23',size:5,words:{climate:[1,2,4],change:[1,3]}}];
  assert.deepEqual(countTitles(weeks,words('Change, CLIMATE climate!')),[['2026-11-23',1,5,20]]);
  assert.equal(countTitles(weeks,words('climate changes'))[0][1],0);
  assert.equal(countTitles(weeks,words('constructor'))[0][1],0);
});

const sample=[
  {start:'2026-01-05',size:5,words:{canada:[0,1],canadian:[1,2],election:[1,2,3]}},
  {start:'2026-01-12',size:4,words:{canadian:[0],election:[1,2]}},
];
test('topic shares use weekly denominators and shared headlines count once for each topic',()=>{
  const {rows,overlap}=compareTitles(sample,words('CANADA Canadian'),words('election'),'any');
  assert.deepEqual(rows[0],[['2026-01-05',3,5,60],['2026-01-12',1,4,25]]);
  assert.deepEqual(rows[1],[['2026-01-05',3,5,60],['2026-01-12',2,4,50]]);
  assert.deepEqual(overlap,[2,0]);
});
test('all words must match within each topic and zero matches remain comparable',()=>{
  const {rows,overlap}=compareTitles(sample,words('Election CANADA'),words('Canadian election'));
  assert.deepEqual(rows[0].map(r=>r[1]),[1,0]);
  assert.deepEqual(rows[1].map(r=>r[1]),[2,0]);
  assert.deepEqual(overlap,[1,0]);
});
test('external queries use only normalized title words and a fixed operator',()=>{
  assert.equal(titleQuery(words('Climate "change" change'),'all'),'article_title:"climate" AND article_title:"change"');
  assert.equal(titleQuery(words('Canada, Canadian'),'any'),'article_title:"canada" OR article_title:"canadian"');
});
