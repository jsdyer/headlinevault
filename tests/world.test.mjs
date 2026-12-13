import test from 'node:test';
import assert from 'node:assert/strict';
import {topicSearch, compare, dayOf, label, percent} from '../web/world/model.mjs';

const tags = ['HEALTH','GENERAL_HEALTH','WB_18_MENTAL_HEALTH','COMMUNITY'];
const sample = {topics:tags, totals:[20, 100], places:{
  CA:{name:'Canada',daily:[10, 40],themes:{1:5, 2:1},also:{AS:3,UK:1}},
  UK:{name:'United Kingdom',daily:[2, 8],themes:{1:2},also:{CA:1}},
  AS:{name:'Australia',daily:[5, 0],themes:{2:2},also:{CA:3}}
}};

test('topic denominators use place totals, daily views use daily totals, shared documents count once', () => {
  const result = compare(sample,'CA','UK','GENERAL_HEALTH');
  assert.equal(result.overlap, 1);
  assert.deepEqual(result.rows.map(x=>x.share), [10,20]);
  assert.deepEqual(result.rows.map(x=>x.daily), [[50,40],[10,8]]);
  assert.deepEqual(result.other,[{code:'AS',name:'Australia',together:3}]);
  assert.equal(compare(sample,'AS','UK','HEALTH').overlap,0);
  assert.equal(compare(sample,'CA','AS','COMMUNITY').rows[0].share,0);
  assert.equal(percent(0,0),null);
  assert.throws(()=>compare(sample,'CA','CA','HEALTH'));
  assert.throws(()=>compare(sample,'CA','AS','UNKNOWN'));
});

test('tags accept plain words, codes and new terms, and dates roll over years in UTC', () => {
  assert.deepEqual(topicSearch(tags,'health'),tags.slice(0,3));
  assert.deepEqual(topicSearch(tags,'Health mental'),['WB_18_MENTAL_HEALTH']);
  assert.deepEqual(topicSearch(tags,'WB_18_MENTAL_HEALTH'),['WB_18_MENTAL_HEALTH']);
  assert.deepEqual(topicSearch(tags,'<script>'),[]);
  assert.equal(label('WB_18_MENTAL_HEALTH'),'Mental health');
  assert.equal(dayOf('2026-12-31',1).toISOString(), '2027-01-01T00:00:00.000Z');
});
