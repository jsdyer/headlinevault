export function query(q,config){
  const terms=[q.first,q.second].map(v=>(v||'').normalize('NFC').trim().replace(/\s+/gu,' '));
  if(terms.some(v=>!v || v.length>100 || !/^[\p{L}\p{M}\p{N}]+(?:[ ’'.‐-][\p{L}\p{M}\p{N}]+)*$/u.test(v)))
    throw Error("Fill in both boxes with words or phrases. Use letters, numbers, spaces, periods between letters, apostrophes or hyphens.");
  if(terms.some(v=>v.split(' ').length>7)) throw Error("Use up to seven words in each phrase.");
  if(terms[0]===terms[1]) throw Error("Choose two different terms.");
  const start=Number(q.start),end=Number(q.end),smooth=Number(q.smooth);
  if(![start,end].every(Number.isInteger)||start<1500||end>config.end||start>=end)
    throw Error("Choose a start year before the end year, between 1500 and "+config.end+".");
  if(![0,1,3,5,10].includes(smooth)||!Object.hasOwn(config.languages,q.lang)) throw Error("Check the language and smoothing.");
  return {first:terms[0],second:terms[1],start,end,smooth,lang:q.lang};
}
export function urls(q){
  const params=new URLSearchParams({content:[q.first,q.second].join(','),year_start:q.start,year_end:q.end,corpus:q.lang,smoothing:q.smooth});
  const base='https://books.google.com/ngrams/';
  return {embed:base+'interactive_chart?'+params,graph:base+'graph?'+params};
}
export function saved(q,data){
  const corpus=data?.corpora[q.lang];
  return !!corpus && q.start>=data.start && q.end<=data.end && [q.first,q.second].every(t=>Object.hasOwn(corpus,t));
}
export function average(values,radius){
  return values.map((_,i)=>{
    const a=values.slice(Math.max(0,i-radius),i+radius+1);
    return a.reduce((sum,v)=>sum+v,0)/a.length;
  });
}
export function compare(q,data,indexed=false){
  if(!saved(q,data))throw Error("These terms need a Google Books search.");
  return [q.first,q.second].map(term=>{
    const raw=data.corpora[q.lang][term].slice(q.start-data.start,q.end-data.start+1);
    const smooth=average(raw,q.smooth),max=Math.max(...smooth);
    const values=indexed?smooth.map(v=>max?100*v/max:0):smooth;
    return {term,raw,smooth,max,values,peak:max?q.start+smooth.indexOf(max):null};
  });
}
export function crossover(series,start,run=5){
  const [a,b]=series.map(t=>t.smooth);
  let leader=0;
  for(let i=0;i<=a.length-run;i++){
    const side=Math.sign(a[i]-b[i]);
    if(!side||!a.slice(i,i+run).every((v,j)=>Math.sign(v-b[i+j])===side))continue;
    if(leader && leader!==side)return {year:start+i,leader:side===1?0:1};
    leader=side;
  }
  return null;
}
export function format(n){
  if(!n)return '0';
  if(n<0.0001)return '<0.0001';
  return n.toLocaleString('en-CA',{maximumSignificantDigits:4});
}
export function exportRows(q,series){
  const head=['Year',...series.flatMap(s=>[s.term+' annual',s.term+' smoothed']), 'Corpus','Smoothing radius','Units','Source'];
  const rows=series[0].raw.map((_,i)=>[q.start+i,...series.flatMap(s=>[s.raw[i],s.smooth[i]]),q.lang,q.smooth,'per million same-length sequences','Google Books Ngram Viewer']);
  return [head,...rows].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
}
