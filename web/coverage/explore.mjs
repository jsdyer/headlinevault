import {words,countTitles} from './match.mjs';
const ns = 'http://www.w3.org/2000/svg';
const fmt = new Intl.NumberFormat('en', {maximumFractionDigits:2});
function svg(tag,attrs,text='') {
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  n.textContent=text;return n;
}
function menu(parent,label,options) {
  const l=document.createElement('label'); l.textContent=label;
  const select=document.createElement('select');
  for(const [value,name] of options) select.add(new Option(name,value));
  l.append(select);parent.append(l);return select;
}
function draw(panel,{rows,headers,columns,title,source}){
  const controls=panel.querySelector('.chart-controls');
  const measure=menu(controls,'Measure',columns.map(i=>[i,headers[i]]));
  const moment=menu(controls,headers[0],rows.map((row,i)=>[i,row[0]]));
  moment.selectedIndex=source==='headlines'?rows.reduce((best,r,i)=>r[1]>=rows[best][1]?i:best,0):rows.length-1;
  function render() {
    const col=Number(measure.value), index=Number(moment.value), row=rows[index];
    const valid=rows.map((r,i)=>[i,r[col]]).filter(([,n])=>Number.isFinite(n));
    if(!valid.length) return;
    const unit=headers[col].match(/\(([^)]+)\)/)?.[1]||'';
    const format=n=>fmt.format(n)+(unit==='%'?'%':unit?' '+unit:'');
    const low=valid.reduce((a,b)=>a[1]<=b[1]?a:b), high=valid.reduce((a,b)=>a[1]>=b[1]?a:b);
    let min=Math.min(0,low[1]),max=Math.max(0,high[1]);if(min===max)max=min+1;
    const w=Math.max(280,Math.min(820,panel.clientWidth-34)),h=190,left=63,right=w-22,top=18,bottom=156;
    const x=i=>left+(right-left)*i/Math.max(1,rows.length-1);
    const y=n=>bottom-(n-min)*(bottom-top)/(max-min);
    const image=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':title+', '+headers[col]});
    for(let tick=0;tick<=2;tick++){
      const n=min+(max-min)*tick/2;
      image.append(svg('line',{x1:left,x2:right,y1:y(n),y2:y(n),stroke:'#cad9d7'}),svg('text',{x:left-6,y:y(n)+4,'text-anchor':'end'},fmt.format(n)));
    }
    let path='',connected=false;
    rows.forEach((r,i)=>{if(Number.isFinite(r[col])){path+=(connected?' L':' M')+x(i)+' '+y(r[col]);connected=true;}else connected=false;});
    image.append(svg('path',{d:path,fill:'none',stroke:'currentColor','stroke-width':2.7}));
    const short=v=>String(v).replace(/^\d{4}-\d{2}-\d{2} (\d\d:\d\d)$/,'$1');
    image.append(svg('text',{x:left,y:180},short(rows[0][0])),svg('text',{x:right,y:180,'text-anchor':'end'},short(rows.at(-1)[0])));
    if(Number.isFinite(row[col]))image.append(svg('line',{x1:x(index),x2:x(index),y1:top,y2:bottom,stroke:'#768b8c','stroke-dasharray':'3 4'}),svg('circle',{cx:x(index),cy:y(row[col]),r:5,fill:'#ad4721',stroke:'#fff','stroke-width':1.5}));
    image.addEventListener('click',event=>{
      const box=image.getBoundingClientRect();
      moment.selectedIndex=Math.max(0,Math.min(rows.length-1,Math.round(((event.clientX-box.left)*w/box.width-left)/(right-left)*(rows.length-1))));
      render();
    });
    panel.querySelector('.chart-picture').replaceChildren(image);
    const unitName=source==='headlines'?'sampled headlines':'indexed stories';
    panel.querySelector('.chart-reading').textContent='Week of '+row[0]+' · '+fmt.format(row[1])+' of '+fmt.format(row[2])+' '+unitName+' matched “'+title.toLowerCase()+'” ('+(row[3]==null?'share unavailable':fmt.format(row[3])+'%')+').';
    panel.querySelector('.chart-range').textContent='Highest '+format(high[1])+' on '+rows[high[0]][0]+'. Lowest '+format(low[1])+' on '+rows[low[0]][0]+'.';
  }
  measure.onchange=moment.onchange=render;
  let width=0;const watch=new ResizeObserver(entries=>{const next=entries[0].contentRect.width;if(next!==width){width=next;render();}});watch.observe(panel);
  render();return watch;
}

for (const panel of document.querySelectorAll('#features .series-chart')) {
  draw(panel, JSON.parse(panel.querySelector('script').textContent));
}

const $=id=>document.getElementById(id);
const form=$('topic-form'), topic=$('topic'), status=$('search-status'), plot=$('custom-chart');
let index, revision=0, observer;
function switchMode(custom){
  $('custom').hidden=!custom;
  $('features').hidden=custom;
  $('search-mode').setAttribute('aria-pressed',String(custom));
  $('feature-mode').setAttribute('aria-pressed',String(!custom));
}
$('feature-mode').onclick=()=>switchMode(false);
$('search-mode').onclick=()=>{switchMode(true);topic.focus();};
async function search(){
  const current=++revision;
  const terms=words(topic.value), tag=terms.join(' ');
  if(observer)observer.disconnect();
  plot.hidden=true;
  $('custom-counts').hidden=true;
  if(!terms.length){status.textContent='Enter at least one word or number.';return;}
  status.textContent='Searching sampled headlines…';
  try{
    if(!index){
      const response=await fetch('captures/title-index.json');
      if(!response.ok)throw Error();
      index=await response.json();
    }
    if(current!==revision)return;
    const rows=countTitles(index.weeks,terms);
    const matched=rows.reduce((sum,r)=>sum+r[1],0), total=rows.reduce((sum,r)=>sum+r[2],0);
    const through=new Date(rows.at(-1)[0]+'T00:00:00Z');
    through.setUTCDate(through.getUTCDate()+6);
    const range=rows[0][0]+' to '+through.toISOString().slice(0,10);
    $('scope').textContent=fmt.format(total)+' sampled headlines · '+rows.length+' weeks · '+range;
    if(!matched){
      status.textContent='No sampled headlines matched “'+tag+'”. Stories outside this sample may still cover it. Try a shorter search or another spelling.';
      return;
    }
    status.textContent=fmt.format(matched)+' of '+fmt.format(total)+' sampled headlines matched “'+tag+'” ('+fmt.format(100*matched/total)+'%).';
    const headers=['Week starting','Matching headlines','Sample size','Share (%)'];
    plot.querySelector('.chart-controls').replaceChildren();
    plot.hidden=false;
    observer=draw(plot,{rows,headers,columns:[3,1],title:tag,source:'headlines'});
    $('custom-rows').replaceChildren(...rows.map(row=>{
      const tr=document.createElement('tr');
      row.forEach((n,i)=>{const td=document.createElement(i?'td':'th');if(!i)td.scope='row';
        td.textContent=i?fmt.format(n)+(i===3?'%':''):n;tr.append(td);});
      return tr;
    }));
    $('custom-counts').hidden=false;
  }catch{
    if(current===revision)status.textContent='The headline sample could not load. Try again or open the two full collection examples.';
  }
}
form.onsubmit=e=>{e.preventDefault();search();};
for(const btn of document.querySelectorAll('[data-topic]'))btn.onclick=()=>{topic.value=btn.dataset.topic;search();};
search();
