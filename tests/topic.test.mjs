import test from 'node:test';
import assert from 'node:assert/strict';
import {words,countTitles} from '../web/coverage/match.mjs';
test('matches whole words in the same title once and recognizes a missing word',()=>{
  const weeks=[{start:'2026-11-23',size:5,words:{climate:[1,2,4],change:[1,3]}}];
  assert.deepEqual(countTitles(weeks,words('Change, CLIMATE climate!')),[['2026-11-23',1,5,20]]);
  assert.equal(countTitles(weeks,words('climate changes'))[0][1],0);
  assert.equal(countTitles(weeks,words('constructor'))[0][1],0);
});
