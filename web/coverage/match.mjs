// Each list contains temporary row numbers for one week only.
export function words(query) {
  return [...new Set(query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])];
}

function matches(index, terms, rule) {
  const lists=terms.map(t=>Object.hasOwn(index,t)?index[t]:[]);
  if(rule==='any') return new Set(lists.flat());
  lists.sort((a,b)=>a.length-b.length);
  const remaining=lists.slice(1).map(list=>new Set(list));
  return new Set((lists[0]||[]).filter(id=>remaining.every(set=>set.has(id))));
}

// Count each group against exactly the same weeks and denominator. A headline
// that matches both groups belongs to each series and appears once in overlap.
export function compareTitles(weeks, first, second=[], rule='all') {
  const series=[first];
  if(second.length) series.push(second);
  const rows=series.map(()=>[]), overlap=[];
  for(const {start,size,words} of weeks) {
    const sets=series.map(terms=>matches(words,terms,rule));
    sets.forEach(({size:n},i)=>rows[i].push([start,n,size,Number((n*100/size).toFixed(2))]));
    if(second.length) overlap.push([...sets[0]].filter(id=>sets[1].has(id)).length);
  }
  return {rows,overlap};
}

export function countTitles(weeks, terms) {
  return compareTitles(weeks,terms).rows[0];
}

// Media Cloud's Advanced Search uses a separate article_title clause per word.
export function titleQuery(terms, rule) {
  return terms.map(term=>'article_title:"'+term+'"').join(rule==='any'?' OR ':' AND ');
}
