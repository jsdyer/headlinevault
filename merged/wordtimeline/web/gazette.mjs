import {editions,lookup,chartOptions,laterLead} from './issue-model.mjs';
import {format} from './model.mjs';

const $=id=>document.getElementById(id);
function element(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function focusAt(id,within=id){
  $(id).focus({preventScroll:true});
  $(within).scrollIntoView({block:'nearest'});
}

// Offer the same calculation for a visitor's own saved chart, even if it
// has a different range, smoothing setting or scale.
export function offerLead(q,series,show){
  const box=$('lead');
  box.replaceChildren();
  const hit=q.first.split(' ').length===q.second.split(' ').length && laterLead(series,q.start);
  box.hidden=!hit;
  if(!hit)return;
  const {leader,year}=hit;
  const open=element('button','See '+year+' without smoothing');
  open.onclick=()=>{
    show({...q,smooth:0},false,year);
    focusAt('scrubber','result');
  };
  box.append('Using annual figures, “'+series[leader].term+'” moved ahead in '+year+
    (year===q.end?', the final year shown. ':' and stayed ahead through '+q.end+'. '),open);
}

export function newspaper(config,data,show){
  const papers=editions(data,config.issues || []);
  if(!papers.length)return ()=>{};
  const plays=new Map(),picker=$('issues');
  let index=0,answer=false;
  function link(){
    return '#issue='+papers[index].id+'&view='+(answer?'answer':'play');
  }
  function change(i){
    index=i;
    answer=plays.has(i);
    render(true);
  }
  function results(issue){
    const {lang,pairs,year}=issue;
    const table=element('table','');
    table.setAttribute('aria-label','Annual frequency before and after the change');
    const head=table.createTHead().insertRow();
    for(const v of ['Term',year-1,year])head.append(element('th',v));
    const corpus=data.corpora[lang],links=$('chart-links');
    links.replaceChildren();
    for(const [i,pair] of pairs.entries()){
      const rows=table.createTBody();
      for(const [j,term] of pair.entries()){
        const row=rows.insertRow();
        const th=element('th',term);
        th.scope='row';
        row.append(th);
        for(const offset of [-1,0]){
          const cell=row.insertCell();
          cell.textContent=format(corpus[term][year-data.start+offset]);
          if(j===-offset){
            cell.className='wins';
            cell.setAttribute('aria-label',cell.textContent+', higher frequency');
          }
        }
      }
      const q=chartOptions(issue,i,data);
      const btn=element('button',pairs.length===1?'Explore the chart ↓':'Chart “'+pair[0]+'” ↓');
      btn.onclick=()=>{
        show(q,false,year);
        history.pushState(null,'',$('share').href);
        focusAt('scrubber','result');
      };
      links.append(btn);
    }
    $('readings').replaceChildren(table);
    $('legend').textContent='Bold marks the leader in each pair. Mentions per million '+
      (pairs[0][0].includes(' ')?'two-word phrases.':'words.');
  }
  function render(write=false,stale=false){
    const paper=papers[index],{id,pairs,lang,year,choices}=paper;
    const guess=plays.get(index);
    const total=[...plays].filter(([i,v])=>papers[i].year===v).length;
    $('gazette').hidden=false;
    $('invalid').hidden=!stale;
    picker.value=String(index);
    $('record').textContent=plays.size?total+' / '+plays.size+' right':answer?'Answer':'Your turn';
    $('number').textContent='№ '+String(index+1).padStart(2,'0')+' of '+papers.length;
    $('stamp').textContent=answer?year:'????';
    $('language').textContent=config.languages[lang]+' books';
    $('engraving').setAttribute('href','./gazette.svg#'+id);
    $('headlines').replaceChildren(...pairs.map(([a,b])=>element('p','“'+a+'” passes “'+b+'”')));
    $('caption').textContent='Google Books · Annual figures · '+data.start+'–'+data.end;
    $('address').hidden=true;
    $('copy-note').textContent='';
    $('question').hidden=answer;
    $('answers').hidden=!answer;
    $('restart').hidden=!plays.size;
    const done=plays.size===papers.length;
    $('next-paper').hidden=papers.length===1&&!done;
    $('next-paper').textContent=done?'Play again ↻':answer?'Next story →':'Skip →';
    if(answer){
      $('ask').textContent=guess==null?'The missing year was '+year:
        guess===year?'Exactly right! '+year:'You picked '+guess+'. It was '+year+'.';
      results(paper);
    }else{
      $('ask').textContent='What’s the missing year?';
      $('explain').textContent=(pairs.length>1?'Both words on the left became more common than the ones on the right in the same year. Each':
        'When did “'+pairs[0][0]+'” become more common than “'+pairs[0][1]+'” in '+config.languages[lang]+' books and')+
        (pairs.length>1?' stayed ahead through '+data.end+'.':' stay ahead through '+data.end+'?');
      $('years-box').replaceChildren(...choices.map(y=>{
        const button=element('button',y);
        button.onclick=()=>{
          plays.set(index,y);
          answer=true;
          render(true);
          focusAt('ask','gazette');
        };
        return button;
      }));
    }
    if(write)history.replaceState(null,'',link());
  }
  picker.replaceChildren(...papers.map((p,i)=>new Option((i+1)+' · '+p.section,i)));
  picker.onchange=()=>change(+picker.value);
  function restart(){
    plays.clear();
    change(0);
    focusAt('ask','gazette');
  }
  $('restart').onclick=restart;
  $('next-paper').onclick=()=>{
    if(plays.size===papers.length)return restart();
    if(papers.length===1)return;
    let i=(index+1)%papers.length;
    while(plays.has(i))i=(i+1)%papers.length;
    change(i);
    focusAt('ask','gazette');
  };
  $('share-paper').onclick=async()=>{
    const url=new URL(link(),location.href).href;
    try{
      await navigator.clipboard.writeText(url);
      $('copy-note').textContent='Copied without your score.';
    }catch{
      $('address').hidden=false;
      $('address').value=url;
      $('address').select();
    }
  };
  $('to-search').onclick=()=>focusAt('first','desk');
  $('to-game').onclick=()=>{
    history.pushState(null,'',link());
    render();
    focusAt('ask','gazette');
  };
  $('to-game').parentNode.hidden=false;
  return ()=>{
    const params=new URLSearchParams(location.hash.slice(1));
    if(!location.hash || params.has('issue')){
      const state=lookup(location.hash,papers);
      index=state.index;
      answer=state.solved;
      if(!answer && plays.has(index))plays.delete(index);
      render(false,state.stale);
    }else if(params.has('first'))$('gazette').hidden=true;
  };
}
