import test from 'node:test';
import assert from 'node:assert/strict';
import {weekEnds,topicQuery,storyCounts,fetchStories} from '../web/coverage/full.mjs';

const fixture=()=>({
  data:{collection:34412234,rows:Array.from({length:12},(_,i)=>[new Date(Date.UTC(2026,0,5+i*7)).toISOString().slice(0,10),i,100])},
  fetched_at:'2026-04-02T00:10:00Z'
});

test('latest Sunday allows three complete UTC indexing days',()=>{
  assert.equal(weekEnds(new Date('2026-04-01T23:59:59Z'))[0],'2026-03-22');
  const ends=weekEnds(new Date('2026-04-02T00:00:00Z'));
  assert.equal(ends[0],'2026-03-29');
  assert.equal(ends.length,104);
  assert.ok(ends.every(d=>new Date(d).getUTCDay()===0));
});

test('validate on this device before sending anything',()=>{
  assert.equal(topicQuery(" O'Connor  Côte-d’Ivoire U.S. "), "O'Connor Côte-d’Ivoire U.S.");
  for(const text of ['','*','one two three four five six seven eight nine','one - two','thing:yes','x'.repeat(81)]){
    assert.throws(()=>topicQuery(text));
  }
});

test('consistent denominators and dates, no invented percentages for empty weeks',()=>{
  const body=fixture();
  body.data.rows[0][2]=0;
  const {series,total,matches,through}=storyCounts(body);
  assert.equal(through,'2026-03-29');
  assert.equal(total,1100);
  assert.equal(matches,66);
  assert.equal(series[0][3],null);
  assert.equal(series[1][3],1);
  assert.throws(()=>storyCounts(body,'2026-03-22'));
  for(const row of [['2026-01-12',1,2],['2026-01-05',3,2],['2026-01-05',0,null]]){
    body.data.rows[0]=row;
    assert.throws(()=>storyCounts(body));
  }
  assert.throws(()=>storyCounts({data:{collection:123,rows:fixture().data.rows}}));
});

test('fixed URL, no credentials or referrer, explicit JSON body, no retries',async()=>{
  const input={query:'two terms',mode:'phrase',end:'2026-03-29'};
  const result=await fetchStories(input,async(url,init)=>{
    assert.equal(url,'https://coolcode-visitor-api.jeffdyer.workers.dev/api/headlinevault/counts');
    assert.equal(init.method,'POST');
    assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.redirect,'error');
    assert.deepEqual(JSON.parse(init.body),input);
    return Response.json(fixture());
  });
  assert.equal(result.matches,66);
  let attempts=0;
  await assert.rejects(fetchStories(input,async()=>{
    attempts++;
    return Response.json({}, {status:429,headers:{'Retry-After':32}});
  }),/32 seconds/);
  assert.equal(attempts,1);
  await assert.rejects(fetchStories(input,async()=>Response.json({error:{code:'not_configured'}},{status:503})),/not connected/);
  await assert.rejects(fetchStories(input,async()=>new Response('offline',{status:404})),/headline sample/);
});

import {sameEdition,compareWeeks} from '../web/coverage/full.mjs';

test('only identical collections of weeks and denominators can be compared',()=>{
  const a=storyCounts(fixture()).series;
  const b=a.map(([d,n,t])=>[d,5,t]);
  assert.deepEqual(compareWeeks(a,b),{higher:6,lower:5,equal:1});
  assert.equal(sameEdition(a,b.slice(1)),false);
  b[2][2]++;
  assert.equal(compareWeeks(a,b),null);
  b[2][2]--;
  b[0][0]='2026-01-06';
  assert.equal(sameEdition(a,b),false);
});
