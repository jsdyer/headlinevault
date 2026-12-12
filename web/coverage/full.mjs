const endpoint='https://coolcode-visitor-api.jeffdyer.workers.dev/api/headlinevault/counts';
const day=86_400_000;
const iso=ms=>new Date(ms).toISOString().slice(0,10);

// Wait for three complete days of indexing after Sunday.
export function weekEnds(now=new Date()){
  const cutoff=Date.parse(iso(now)+'T00:00:00Z')-4*day;
  const latest=cutoff-new Date(cutoff).getUTCDay()*day;
  return Array.from({length:104},(_,i)=>iso(latest-i*7*day));
}

export function topicQuery(text){
  const query=text.trim().replace(/ +/g,' ');
  if(!query || query.length>80 || query.split(' ').length>8)
    throw Error('Enter a topic of up to 8 words and 80 characters.');
  if(/[^\p{L}\p{M}\p{N} .'’-]/u.test(query) || query.split(' ').some(word=>!/[\p{L}\p{N}]/u.test(word)))
    throw Error('Each word needs a letter or number. Spaces, periods, apostrophes and hyphens are allowed.');
  return query;
}

const unavailable='Full collection search is unavailable. Try the headline sample or search on Media Cloud.';
export function storyCounts(payload,end){
  const {collection,rows}=payload?.data??{};
  if(collection!==34412234 || !Array.isArray(rows) || rows.length!==12 || !Number.isFinite(Date.parse(payload.fetched_at)))
    throw Error(unavailable);
  let total=0, matches=0, previous;
  const series=rows.map(row=>{
    if(!Array.isArray(row))throw Error(unavailable);
    const [start,n,size]=row, ms=Date.parse(start+'T00:00:00Z');
    if(!Number.isFinite(ms) || iso(ms)!==start || new Date(ms).getUTCDay()!==1 ||
       (previous!==undefined && ms-previous!==7*day) ||
       !Number.isSafeInteger(n) || !Number.isSafeInteger(size) || n<0 || n>size)
      throw Error(unavailable);
    previous=ms;
    total+=size;
    matches+=n;
    return [start,n,size,size?100*n/size:null];
  });
  const through=iso(previous+6*day);
  if(end && through!==end)throw Error(unavailable);
  return {series,total,matches,through,checked:new Date(payload.fetched_at).toISOString().slice(0,16).replace('T',' ')+' UTC'};
}

export async function fetchStories({query,mode,end},request=fetch){
  const body={query:topicQuery(query),mode};
  if(end)body.end=end;
  let response;
  try{
    response=await request(endpoint,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(30_000)
    });
  }catch{throw Error(unavailable);}
  const payload=await response.json().catch(()=>null);
  if(response.status===429){
    const delay=Number(response.headers.get('Retry-After'));
    const wait=Number.isInteger(delay)&&delay>0?delay+' seconds':'a minute';
    throw Error('The shared search limit was reached. Wait '+wait+' before checking again, or use the sample now.');
  }
  if(response.status===503 && payload?.error?.code==='not_configured')
    throw Error('Full collection search is not connected yet. Try the headline sample or search on Media Cloud.');
  if(response.status===400)throw Error('Check your topic and choose an end date from the list.');
  if(!response.ok)throw Error(unavailable);
  return storyCounts(payload,end);
}

// A provider can revise historical indexing totals. Only draw a common
// denominator if BOTH the week and the indexed population match throughout.
export function sameEdition(a,b){
  return Array.isArray(a)&&Array.isArray(b)&&a.length===12&&b.length===12&&
    a.every(([date,,size],i)=>date===b[i]?.[0]&&size===b[i]?.[2]);
}

export function compareWeeks(a,b){
  if(!sameEdition(a,b))return null;
  let higher=0,lower=0,equal=0;
  for(const [i,[,n,total]] of a.entries()){
    if(!total)continue;
    if(n>b[i][1])higher++;
    else if(n<b[i][1])lower++;
    else equal++;
  }
  return {higher,lower,equal};
}
