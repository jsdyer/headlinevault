// Each list contains temporary row numbers for one week only.
export function words(query) {
  return [...new Set(query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])];
}
export function countTitles(weeks, terms) {
  return weeks.map(({start,size,words})=>{
    const lists=terms.map(t=>Object.hasOwn(words,t)?words[t]:[]).sort((a,b)=>a.length-b.length);
    const remaining=lists.slice(1).map(list=>new Set(list));
    const n=(lists[0]||[]).filter(id=>remaining.every(set=>set.has(id))).length;
    return [start,n,size,Number((n*100/size).toFixed(2))];
  });
}
