import {words,compareTitles,titleQuery} from './match.mjs';
import {weekEnds,fetchStories,sameEdition,compareWeeks} from './full.mjs';
const ns = 'http://www.w3.org/2000/svg';
const fmt = new Intl.NumberFormat('en', {maximumFractionDigits:2});
const $=id=>document.getElementById(id);
function element(tag,text=''){
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
}
function svg(tag,attrs,text='') {
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  n.textContent=text;return n;
}
function menu(parent,label,options) {
  const l=element('label',label);
  const select=element('select');
  for(const [value,name] of options) select.add(new Option(name,value));
  l.append(select);parent.append(l);return select;
}
const percent=n=>n==null?'share unavailable':n>0&&n<0.01?'<0.01%':fmt.format(n)+'%';

function draw(panel,{rows,headers,columns,title,source,comparison,overlap}){
  const series=[{title,rows,color:'#22595b'}];
  if(comparison)series.push({...comparison,color:'#ad4721'});
  const controls=panel.querySelector('.chart-controls');
  const measure=menu(controls,'Measure',columns.map(i=>[i,headers[i]]));
  const moment=menu(controls,headers[0],rows.map((row,i)=>[i,row[0]]));
  moment.selectedIndex=source==='headlines'?rows.reduce((best,r,i)=>r[1]>=rows[best][1]?i:best,0):rows.length-1;
  function render() {
    const col=Number(measure.value), index=Number(moment.value), row=rows[index];
    const values=series.flatMap(s=>s.rows.map(r=>r[col])).filter(Number.isFinite);
    if(!values.length) return;
    const format=n=>headers[col].includes('(%)')?percent(n):fmt.format(n);
    const max=Math.max(...values)||1;
    const w=Math.max(250,Math.min(820,panel.clientWidth-34)),h=190,left=55,right=w-15,top=18,bottom=156;
    const x=i=>rows.length===1?(left+right)/2:left+(right-left)*i/(rows.length-1);
    const y=n=>bottom-n*(bottom-top)/max;
    const label=series.map(s=>s.title).join(' vs ')+', '+headers[col];
    const image=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label});
    for(let tick=0;tick<=2;tick++){
      const n=max*tick/2;
      image.append(svg('line',{x1:left,x2:right,y1:y(n),y2:y(n),stroke:'#cad9d7'}),svg('text',{x:left-6,y:y(n)+4,'text-anchor':'end'},format(n)));
    }
    image.append(svg('line',{x1:x(index),x2:x(index),y1:top,y2:bottom,stroke:'#768b8c','stroke-dasharray':'3 4'}));
    series.forEach(({rows,color},line)=>{
      let path='',connected=false;
      rows.forEach((r,i)=>{
        if(!Number.isFinite(r[col])){connected=false;return;}
        path+=(connected?' L':' M')+x(i)+' '+y(r[col]);connected=true;
      });
      image.append(svg('path',{d:path,fill:'none',stroke:color,'stroke-width':2.7,'stroke-dasharray':line?'8 4':'none'}));
      const n=rows[index][col];
      if(Number.isFinite(n))image.append(svg('circle',{cx:x(index),cy:y(n),r:line?3.5:6,fill:color,stroke:'#fff','stroke-width':1.5}));
    });
    image.append(svg('text',{x:left,y:180},rows[0][0]));
    if(rows.length>1)image.append(svg('text',{x:right,y:180,'text-anchor':'end'},rows.at(-1)[0]));
    image.addEventListener('click',event=>{
      const box=image.getBoundingClientRect();
      moment.selectedIndex=Math.max(0,Math.min(rows.length-1,Math.round(((event.clientX-box.left)*w/box.width-left)/(right-left)*(rows.length-1))));
      render();
    });
    panel.querySelector('.chart-picture').replaceChildren(image);
    const unit=source==='headlines'?'sampled headlines':'indexed stories';
    const selected=series.map(s=>{
      const r=s.rows[index];
      return '“'+s.title+'” '+fmt.format(r[1])+' ('+percent(r[3])+')';
    });
    if(comparison&&overlap)selected.push('Both '+fmt.format(overlap[index]));
    panel.querySelector('.chart-reading').textContent='Week of '+row[0]+' · '+fmt.format(row[2])+' '+unit+' · '+selected.join(' · ');
    panel.querySelector('.chart-range').textContent=series.map(s=>{
      const valid=s.rows.filter(r=>Number.isFinite(r[col]));
      if(!valid.length)return '';
      const peak=valid.reduce((a,b)=>a[col]>=b[col]?a:b);
      const trough=valid.reduce((a,b)=>a[col]<=b[col]?a:b);
      const prefix=comparison?'“'+s.title+'” ':'';
      if(peak[col]===trough[col])return prefix+format(peak[col])+' each week.';
      const extreme=(name,row)=>{
        const count=valid.filter(r=>r[col]===row[col]).length;
        return name+' '+format(row[col])+(count===1?' on '+row[0]:' in '+count+' weeks');
      };
      return prefix+extreme('High',peak)+' · '+extreme('Low',trough)+'.';
    }).join(' ');
  }
  measure.onchange=moment.onchange=render;
  let width=0;const watch=new ResizeObserver(entries=>{const next=entries[0].contentRect.width;if(next!==width){width=next;render();}});watch.observe(panel);
  render();return watch;
}

for (const panel of document.querySelectorAll('#features .series-chart')) {
  draw(panel, JSON.parse(panel.querySelector('script').textContent));
}

const form=$('topic-form'), topic=$('topic'), second=$('topic-compare'), status=$('search-status'), plot=$('custom-chart');
const period=$('period'), rule=$('rule');
let index, revision=0, observer;
const liveTopic=$('live-topic'),liveRule=$('live-rule'),liveEnd=$('live-end');
const modes={custom:$('search-mode'),live:$('live-mode'),features:$('feature-mode')};
function switchMode(next){
  for(const [key,button] of Object.entries(modes)){
    $(key).hidden=key!==next;
    button.setAttribute('aria-pressed',String(key===next));
  }
}
modes.features.onclick=()=>switchMode('features');
modes.custom.onclick=()=>{switchMode('custom');topic.focus();};
modes.live.onclick=()=>{
  if(!liveTopic.value && topic.value.length<=80){
    liveTopic.value=topic.value;
    liveRule.value=rule.value;
  }
  switchMode('live');
  liveTopic.focus();
};
if(new URLSearchParams(location.search).get('view')==='full')switchMode('live');

function queryControl(terms){
  const box=element('div'), code=element('code',titleQuery(terms,rule.value));
  const copy=element('button','Copy query');
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(code.textContent);
      copy.textContent='Copied';
    }catch{
      const selection=window.getSelection();
      selection.selectAllChildren(code);
      copy.textContent='Selected for manual copy';
    }
  };
  box.append(code,copy);
  return box;
}

function table(rows,labels,overlap,prefix='custom'){
  const compare=rows.length===2 && overlap!=null;
  const headings=['Week starting',prefix==='live'?'Indexed stories':'Sample size',...labels];
  if(compare)headings.push('Both');
  $(prefix+'-head').replaceChildren(...headings.map(text=>{
    const th=element('th',text);th.scope='col';return th;
  }));
  $(prefix+'-rows').replaceChildren(...rows[0].map(([start,,size],i)=>{
    const tr=element('tr'), week=element('th',start);
    week.scope='row';
    tr.append(week,element('td',fmt.format(size)));
    for(const series of rows)tr.append(element('td',fmt.format(series[i][1])+' ('+percent(series[i][3])+')'));
    if(compare)tr.append(element('td',fmt.format(overlap[i])));
    return tr;
  }));
  $(prefix+'-counts').hidden=false;
}

function results(terms){
  const weeks=index.weeks.slice(-Number(period.value));
  const {rows,overlap}=compareTitles(weeks,terms[0],terms[1],rule.value);
  const labels=terms.map(group=>group.join(rule.value==='all'?' + ':' or '));
  const total=weeks.reduce((sum,w)=>sum+w.size,0);
  const through=new Date(weeks.at(-1).start+'T00:00:00Z');
  through.setUTCDate(through.getUTCDate()+6);
  const range=weeks[0].start+' to '+through.toISOString().slice(0,10);
  $('scope').textContent=fmt.format(total)+' sampled headlines · '+weeks.length+(weeks.length===1?' week':' weeks')+' · '+range;
  $('queries').replaceChildren(...terms.map(queryControl));
  $('more-news').hidden=false;
  const counts=rows.map(group=>group.reduce((sum,row)=>sum+row[1],0));
  if(!counts.some(Boolean)){
    status.textContent='No sampled headlines matched '+labels.map(tag=>'“'+tag+'”').join(' or ')+'. Try fewer words, a different spelling or a longer period.';
    return;
  }
  status.replaceChildren(...counts.map((n,i)=>{
    const key=element('span');
    key.className=i?'topic-key second':'topic-key';
    const p=element('p');
    p.append(key,'“'+labels[i]+'” · '+fmt.format(n)+' of '+fmt.format(total)+' sampled headlines ('+percent(100*n/total)+')');
    return p;
  }));
  if(rows.length===2){
    const shared=overlap.reduce((a,b)=>a+b,0);
    const note=element('p',fmt.format(shared)+' matched both topics and '+fmt.format(counts[0]+counts[1]-shared)+' matched at least one.');
    note.className='overlap';
    status.append(note);
  }
  plot.querySelector('.chart-controls').replaceChildren();
  plot.hidden=false;
  observer=draw(plot,{rows:rows[0],headers:['Week starting','Matching headlines','Sample size','Share (%)'],columns:[3,1],
    title:labels[0],source:'headlines',comparison:rows[1]&&{title:labels[1],rows:rows[1]},overlap});
  table(rows,labels,overlap);
}

async function search(){
  const current=++revision;
  const terms=[words(topic.value)];
  if(second.value.trim())terms.push(words(second.value));
  observer?.disconnect();
  plot.hidden=$('custom-counts').hidden=$('more-news').hidden=true;
  $('scope').textContent='';
  $('match-guide').textContent=(rule.value==='all'?'All words in a topic must appear together in a headline, in any order.':'A headline needs only one word from a topic to match.')+' We count each headline once per topic. “Fire” and “fires” differ. Sample searches stay on your device.';
  if(terms.some(group=>!group.length)){status.textContent='Enter at least one word or number per topic.';return;}
  if(terms.some(group=>group.some(t=>t.length>70))){status.textContent='Use words of 70 characters or fewer.';return;}
  if(terms[1]&&terms[0].length===terms[1].length&&terms[0].every(t=>terms[1].includes(t))){
    status.textContent='These topics use the same words. Try another comparison or clear the second field.';
    return;
  }
  status.textContent='Searching sampled headlines…';
  try{
    if(!index){
      const response=await fetch('captures/title-index.json');
      if(!response.ok)throw Error();
      const data=await response.json();
      if(current!==revision)return;
      index=data;
      for(const n of [8,4])if(index.weeks.length>n)period.add(new Option('Latest '+n+' weeks',n));
    }
    results(terms);
  }catch{
    if(current===revision)status.textContent='The headline sample could not load. Try again or open the two full collection examples.';
  }
}
form.onsubmit=e=>{e.preventDefault();search();};
period.onchange=rule.onchange=search;
for(const btn of document.querySelectorAll('[data-topic]'))btn.onclick=()=>{
  topic.value=btn.dataset.topic;
  second.value=btn.dataset.against||'';
  rule.value='all';
  search();
};
search();

const livePlot=$('live-chart'),liveStatus=$('live-status'),liveSubmit=$('live-submit');
const ends=weekEnds();
liveEnd.options[0].textContent='Latest · '+ends[0];
for(const end of ends)liveEnd.add(new Option(end,end));
let liveObserver,liveRevision=0;
function clearLive(){
  liveRevision++;
  liveObserver?.disconnect();
  livePlot.hidden=$('live-tools').hidden=$('comparison-summary').hidden=$('live-counts').hidden=true;
  liveStatus.textContent='';
}
let pinned=null;
const savedSeries=[...document.querySelectorAll('#features .series-chart script')].map(script=>{
  const {title,rows}=JSON.parse(script.textContent);
  return {query:title,label:'weekly search',series:rows.map(([start,n,size])=>[start,n,size,size?100*n/size:null])};
});
function showPinned(){
  $('kept').hidden=!pinned;
  liveEnd.disabled=!!pinned;
  if(!pinned){
    $('kept-label').textContent='';
    return;
  }
  $('kept-label').textContent='Keeping “'+pinned.query+'” ('+pinned.label+') in this tab for the 12 weeks ending '+pinned.through+'. Choose another topic for the same weeks. Allow about half a minute between checks.';
}
function editTopic(){
  liveTopic.value='';
  liveTopic.focus();
}
function present(item){
  const {query,mode,label,series,total,matches,through,checked}=item;
  const scope='“'+query+'” · '+label+' · '+series[0][0]+' to '+through;
  const summary=total?fmt.format(matches)+' of '+fmt.format(total)+' indexed stories ('+percent(100*matches/total)+').':'Media Cloud reported no indexed stories in this period.';
  const hint=matches?'':total?' Try fewer words, a different match rule or another period.':' Try another period.';
  liveStatus.replaceChildren(element('span',scope),element('br'),summary+hint,element('br'),
    element('small','Media Cloud U.S. national collection · Checked '+checked));
  if(!total)return;
  const choices=[];
  const overlay=$('overlay');
  overlay.replaceChildren(new Option('Just this topic',''));
  function addChoice(other){
    if(!sameEdition(series,other.series))return;
    choices.push(other);
    overlay.add(new Option(other.query+' · '+other.label,String(choices.length-1)));
  }
  if(pinned && pinned!==item){
    if(!sameEdition(series,pinned.series)){
      liveStatus.append(element('p','Media Cloud revised the number of indexed stories. The two charts have different totals so they are shown separately. Use Show again for the kept topic.'));
    }else if(query.toLowerCase()===pinned.query.toLowerCase() && mode===pinned.mode){
      liveStatus.append(element('p','This is the same topic and match rule. Try a different search to compare.'));
    }else addChoice(pinned);
  }
  for(const saved of savedSeries){
    if([pinned?.query,query].some(q=>q?.toLowerCase()===saved.query.toLowerCase())) continue;
    addChoice(saved);
  }
  $('live-tools').hidden=false;
  $('overlay-label').hidden=!choices.length;
  if(pinned && choices[0]===pinned)overlay.value='0';
  const keep=$('keep-topic');
  keep.textContent=pinned&&pinned!==item?'Keep this topic instead':'Keep this and compare another topic';
  keep.onclick=()=>{
    pinned=item;
    if(![...liveEnd.options].some(option=>option.value===through))liveEnd.add(new Option(through,through));
    liveEnd.value=through;
    clearLive();
    showPinned();
    editTopic();
  };
  function plotResult(){
    liveObserver?.disconnect();
    const other=overlay.value===''?null:choices[Number(overlay.value)];
    const detail=$('comparison-summary');
    detail.replaceChildren();detail.hidden=!other;
    if(other){
      const {higher,lower,equal}=compareWeeks(series,other.series);
      const first=element('b','“'+query+'” · '+label),second=element('b','“'+other.query+'” · '+other.label);
      const note=element('span','First topic had more stories in '+higher+' weeks, fewer in '+lower+' and the same count in '+equal+'. A story can match both topics. Weeks without indexed stories are skipped.');
      detail.append(first,second,note);
    }
    livePlot.querySelector('.chart-controls').replaceChildren();
    livePlot.hidden=false;
    liveObserver=draw(livePlot,{rows:series,headers:['Week starting','Matching stories','Indexed stories','Share (%)'],
      columns:[3,1],title:query,source:'stories',comparison:other?{title:other.query,rows:other.series}:null});
    const sameWords=other?.query.toLowerCase()===query.toLowerCase();
    table(other?[series,other.series]:[series],other?[query+(sameWords?' · '+label:''),other.query+(sameWords?' · '+other.label:'')]:[query],null,'live');
  }
  overlay.onchange=plotResult;
  plotResult();
  $('unkeep').onclick=()=>{
    pinned=null;showPinned();
    if(!livePlot.hidden)present(item);
  };
}
$('restore-kept').onclick=()=>{
  if(!pinned)return;
  clearLive();
  liveTopic.value=pinned.query;
  liveRule.value=pinned.mode;
  present(pinned);
};
$('live-form').oninput=clearLive;
$('live-form').onsubmit=async event=>{
  event.preventDefault();
  if(liveSubmit.disabled)return;
  clearLive();
  const current=liveRevision;
  const query=liveTopic.value.trim(),mode=liveRule.value;
  const label=liveRule.selectedOptions[0].textContent;
  liveSubmit.disabled=true;
  liveStatus.textContent='Checking 12 weeks of indexed stories…';
  try{
    const {series,total,matches,through,checked}=await fetchStories({query,mode,end:liveEnd.value});
    if(current!==liveRevision)return;
    present({query,mode,label,series,total,matches,through,checked});
  }catch(err){
    if(current===liveRevision)liveStatus.textContent=err.message;
  }finally{liveSubmit.disabled=false;}
};
$('use-sample').onclick=()=>{
  if(liveTopic.value.trim()){
    topic.value=liveTopic.value;
    second.value='';
    rule.value=liveRule.value==='any'?'any':'all';
    search();
  }
  switchMode('custom');
  topic.focus();
};
