import {newspaper,offerLead} from './gazette.mjs';
import {query, urls, saved, compare, crossover, format, exportRows} from './model.mjs';
const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
const action=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
const svg=(tag,attrs)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;
};
let config,data,active,lines,indexed=false,inspect,cursor,dots,ceiling;
const form=$('compare'),keys=['first','second','lang','start','end','smooth'];
const defaultPair=()=>({first:config.groups[0][2],second:config.groups[0][3],lang:config.groups[0][0],start:1800,end:config.end,smooth:3});
const read=()=>query(Object.fromEntries(new FormData(form)),config);
const labels=['a','b'];
const terms=q=>[q.first,q.second];
const same=q=>q.first.split(' ').length===q.second.split(' ').length;
function fill(q){for(const k of keys)$(k).value=q[k];suggestions();hint()}
function suggestions(){
  const corpus=data?.corpora[$('lang').value]||{};
  $('vocab').replaceChildren(...Object.keys(corpus).sort().map(v=>new Option(v,v)));
}
function hint(){
  let local=false;
  try{local=saved(read(),data)}catch{}
  $('submit').textContent=local?'Compare words':'Load Google chart';
  $('privacy').textContent=local?'Exact spelling and case. This comparison stays on your device.':
    'Up to seven words per phrase. Load Google chart sends these terms, dates and settings to Google Books. Its viewer may use Google Analytics.';
  $('privacy').classList.toggle('notice',!local);
}
function preview(){
  $('error').textContent='';
  if(!active || $('result').hidden)return;
  try{
    if(keys.every(k=>String(active[k])===$(k).value))return;
  }catch{}
  $('frame').replaceChildren();
  $('result').hidden=true;
}
function prepare(){
  for(const [code,name] of Object.entries(config.languages))$('lang').add(new Option(name,code));
  const examples=$('examples');
  if(!data){$('library').hidden=true;return;}
  const groups=config.groups;
  for(const [lang,label,a,b,...rest] of groups){
    const selectPair=()=>show({...defaultPair(),first:a,second:b,lang},false);
    if([0,1,3,4,6,10].includes(groups.findIndex(g=>g[1]===label))){
      const btt=action(a+' / '+b,selectPair);
      btt.dataset.pair=a+'|'+b+'|'+lang;examples.append(btt);
    }
    const section=el('div'),pair=action(label,selectPair);pair.className='group';
    section.append(pair,el('span',config.languages[lang]));
    for(const word of [a,b,...rest]){
      section.append(action(word,()=>{
        $('lang').value=lang;
        const target=$('slot').value;
        $(target).value=word;
        $('slot').value=target==='first'?'second':'first';
        if(+$('start').value<data.start)$('start').value=data.start;
        suggestions();preview();hint();
        try{
          const q=read();
          if(saved(q,data))show(q,false);
        }catch{}
      }));
    }
    $('shelf').append(section);
  }
  $('catalogue').textContent='Browse '+Object.values(data.corpora).reduce((n,d)=>n+Object.keys(d).length,0)+' saved terms';
  const control=el('label','Replace '),slot=el('select');slot.id='slot';slot.add(new Option('first term','first'));slot.add(new Option('second term','second'));control.append(slot);$('shelf').before(control);
  for(const entry of data.sources){
    const li=el('li'),a=el('a',entry.label);a.href=entry.url;a.rel='noreferrer';a.target='_blank';
    li.append(a,' · saved '+entry.saved);$('credits').append(li);
  }
}
function link(){
  const params=new URLSearchParams(active);
  if(saved(active,data)){params.set('year',inspect);if(indexed)params.set('scale','peak')}
  $('share').href='#'+params.toString();
}
function view(y){
  inspect=Math.max(active.start,Math.min(active.end,Math.round(y)));
  const i=inspect-active.start, x=i/(active.end-active.start)*1000;
  $('scrubber').value=inspect;
  $('year').textContent=inspect;
  cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
  const cards=lines.map((line,j)=>{
    const v=line.values[i],dot=dots[j];
    dot.style.left=x/10+'%';dot.style.bottom=v/ceiling*100+'%';
    const card=el('div',null,labels[j]),title=el('strong',line.term);
    title.prepend(el('span',null,'swatch'));
    card.append(title,el('b',format(v)),el('small',line.peak?'Highest in '+line.peak+' · '+format(indexed?100:line.max):'No positive value in this period'));
    return card;
  });
  $('values').replaceChildren(...cards);
  link();
}
function draw(){
  const q=active;
  lines=compare(q,data,indexed);
  const top=Math.max(...lines.flatMap(s=>s.values));
  const p=10**Math.floor(Math.log10(top||1));
  ceiling=indexed?100:Math.max(p,Math.ceil(top/p*2)*p/2);
  $('units').textContent=(indexed?'Each peak = 100':'Per million same-length sequences')+' · '+(q.smooth?'±'+q.smooth+' years':'annual values');
  $('scale').setAttribute('aria-pressed',String(indexed));
  $('scale').textContent=indexed?'Show frequencies':'Align peaks';
  const graph=$('graph');graph.replaceChildren();
  $('ticks').replaceChildren(...[1,.75,.5,.25,0].map(v=>el('span',format(ceiling*v))));
  for(let y=0;y<=250;y+=62.5)graph.append(svg('line',{x1:0,y1:y,x2:1000,y2:y,class:'grid'}));
  for(const [i,s] of lines.entries()){
    const points=s.values.map((v,j)=>(1000*j/(s.values.length-1)).toFixed(2)+','+(250-v/ceiling*250).toFixed(3)).join(' ');
    graph.append(svg('polyline',{class:labels[i],points}));
  }
  cursor=svg('line',{y1:0,y2:250,class:'cursor'});graph.append(cursor);
  $('area').querySelectorAll('.dot').forEach(d=>d.remove());
  dots=labels.map(l=>el('i',null,l+' dot'));$('area').append(...dots);
  const nticks=Math.min(4,q.end-q.start);
  $('years').replaceChildren(...Array.from({length:nticks+1},(_,i)=>el('span',Math.round(q.start+(q.end-q.start)*i/nticks))));
  $('scrubber').min=q.start;$('scrubber').max=q.end;
  offerLead(q,lines,show);
  const cross=crossover(lines,q.start);
  $('discovery').textContent=!same(q)?
    'The phrases have different lengths, so their denominators differ. Align their peaks to compare timing.':
    cross?'First lasting switch in this range · '+lines[cross.leader].term+' moved ahead of '+lines[1-cross.leader].term+' in '+cross.year+'. Each term must lead for five consecutive years to count.':
      'No lasting switch in this range. Each term must lead for five consecutive years to count.';
  $('thead').replaceChildren();$('tbody').replaceChildren();
  if($('annual').open)annual();
  view(inspect);
}
function annual(){
  if(!lines||$('tbody').children.length)return;
  const head=el('tr');head.append(...['Year',...terms(active)].map(t=>el('th',t)));$('thead').append(head);
  for(let i=0;i<=active.end-active.start;i++){
    const row=el('tr');row.append(el('th',active.start+i),...lines.map(line=>el('td',format(line.raw[i]))));$('tbody').append(row);
  }
}
function show(q,allow,year,peaks=false){
  active=q;fill(q);$('error').textContent='';
  inspect=year>=q.start&&year<=q.end?+year:Math.round(q.start+(q.end-q.start)*.75);
  indexed=peaks;
  $('result').hidden=false;
  $('period').textContent=config.languages[q.lang]+' books · '+q.start+'–'+q.end;
  $('heading').textContent=q.first+'  /  '+q.second;
  const local=saved(q,data),address=urls(q);
  $('frame').replaceChildren();$('local').hidden=!local;$('external').hidden=local;
  $('viewer').href=$('fallback').href=address.graph;
  for(const b of $('examples').children)b.setAttribute('aria-pressed',String(b.dataset.pair===[q.first,q.second,q.lang].join('|')));
  if(local){
    $('note').textContent='Google Books Ngram Viewer · exact case · saved edition. Touch the chart or move the year slider to inspect both lines.';
    draw();
  }else{
    $('close').hidden=!allow;
    $('external-note').textContent=allow?'Google Books Ngram Viewer · exact case. If the chart is blank, open the viewer to check the spelling or try a more common term.':
      'Your search is ready. Choose Load Google chart above to send it to Google Books, or open the viewer directly.';
    if(allow){
      const frame=el('iframe');frame.name='ngram_chart';frame.title='Google Books Ngram Viewer for '+q.first+' and '+q.second;
      frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('credentialless','');frame.referrerPolicy='no-referrer';
      frame.src=address.embed;$('frame').append(frame);
    }
    $('note').textContent='Google displays percentages of sequences of the same length. For the local year slider, peaks and CSV, choose two saved terms in the same language from 1700 onward.';
    link();
  }
}
function restore(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(params.has('issue') && active)return;
  try{
    const q=params.has('first')?query(Object.fromEntries(params),config):defaultPair();
    show(q,false,Number(params.get('year')),params.get('scale')==='peak');
  }catch{
    show(defaultPair(),false);
    $('error').textContent='This link could not be restored. Showing the starting pair.';
  }
}
async function start(){
  async function get(url){const r=await fetch(url);if(!r.ok)throw Error('Data unavailable');return r.json()}
  [config,data]=await Promise.all([get('./edition.json'),get('./words.json').catch(()=>null)]);
  const openPaper=newspaper(config,data,show);
  prepare();restore();openPaper();
  if(!data)$('error').textContent='The saved edition could not load. Reload to try again or choose the Google Books option.';
  $('submit').disabled=false;
  form.oninput=e=>{if(e.target.id==="lang")suggestions();preview();hint()};
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      show(read(),true);
      if(matchMedia('(max-width:969px)').matches)$('result').scrollIntoView({block:'start'});
    }catch(err){$('error').textContent=err.message}
  };
  $('share').onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();history.pushState(null,'',$('share').href);
    $('share').textContent='Address bar updated';
    setTimeout(()=>{$('share').textContent='Link to comparison'},2200);
  };
  $('close').onclick=()=>show(active,false);
  $('scale').onclick=()=>{indexed=!indexed;draw()};
  $('annual').ontoggle=()=>{if($('annual').open)annual()};
  $('scrubber').oninput=e=>view(+e.target.value);
  function point(e){
    const r=$('graph').getBoundingClientRect();
    view(active.start+(e.clientX-r.left)/r.width*(active.end-active.start));
  }
  $('graph').onpointerdown=point;
  $('graph').onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)point(e)};
  $('download').onclick=()=>{
    const blob=new Blob([exportRows(active,lines)],{type:'text/csv;charset=utf-8'});
    const a=el('a');a.href=URL.createObjectURL(blob);a.download='word-timeline-'+active.start+'-'+active.end+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  window.onhashchange=()=>{restore();openPaper()};
}
start().catch(()=>{$('error').textContent='The comparison could not start. Please reload or use the direct Google Books link below.'});
