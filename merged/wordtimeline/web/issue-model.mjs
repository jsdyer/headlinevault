// A headline is earned only if the winner stays ahead to the end of the edition.
// Work in original, case-sensitive frequencies, regardless of chart settings.
export function lastPass(a,b,firstYear){
  if(!a || !b || a.length!==b.length || a.length<2)return null;
  let i=a.length-1;
  while(i>=0 && a[i]>b[i])i--;
  if(i<0 || i===a.length-1 || a[i]===b[i])return null;
  return firstYear+i+1;
}
export function editions(data,issues){
  if(!data)return [];
  return issues.flatMap(([id,section,lang,choices,...pairs])=>{
    const corpus=data.corpora[lang];
    if(!corpus || !pairs.length)return [];
    const years=pairs.map(([winner,loser])=>{
      if(winner.split(' ').length!==loser.split(' ').length)return null;
      return lastPass(corpus[winner],corpus[loser],data.start);
    });
    const year=years[0];
    if(!year || !years.every(y=>y===year) || !choices.includes(year) || new Set(choices).size!==3)return [];
    return [{id,section,lang,choices,pairs,year}];
  });
}
export function lookup(hash,issues){
  const p=new URLSearchParams(hash.slice(1)),id=p.get('issue');
  const i=issues.findIndex(q=>q.id===id);
  const valid=i>=0&&p.getAll('issue').length===1;
  return {index:valid?i:0,stale:id!==null&&!valid,solved:valid&&p.get('view')==='answer'};
}
export function chartOptions({lang,pairs,year},index,data){
  const [second,first]=pairs[index];
  return {first,second,lang,start:Math.max(data.start,year-11),end:data.end,smooth:0};
}
export function laterLead(series,start){
  // Unlike crossover(), report the beginning of the final run on the raw chart.
  if(!series || series.length!==2)return null;
  for(const leader of [0,1]){
    const year=lastPass(series[leader].raw,series[1-leader].raw,start);
    if(year)return {leader,year};
  }
  return null;
}
