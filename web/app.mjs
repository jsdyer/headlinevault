import {showSavedSearch} from './saved-search.mjs';
import {searchNewspapers} from './newspaper-search.mjs?v=20261204-retry';
import {validateConfig,validateQuery,searchUrl,normalizeResponse,validateReceipt,csv,importSourceResponse,archiveFetchError,centuryDate,pageCitation,queryPermalink,paperDirectory} from './model.mjs?v=20261204-gallery';
const $=s=>document.querySelector(s);const fields=['query','operation','start','end','state','city','title','lccn','sort'];let config,bundle,current,mode='Saved capture',busy=false,lastRequest=0;const pins=new Map();
const node=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;};
function status(message,error=false){$('#status').textContent=message;$('#status').classList.toggle('error',error);}
function formQuery(){return Object.fromEntries(fields.map(key=>[key,$('#'+key).value]));}
function fill(q) {
  for (const k of fields) $('#'+k).value = q[k] || '';
  $('#browse-paper').value = q.lccn || '';
  $('#browse-town').value = q.city || '';
  $('.advanced').open = Boolean(q.state || q.city || q.lccn || q.title);
  updateSourceLink();
}
function updateSourceLink(query=formQuery(),page=1,pageSize=config.pageSize){try{const source=searchUrl(query,page,pageSize);$('#source-search').href=searchUrl(query,page,pageSize,false);$('#source-json').href=source;$('#source-json').removeAttribute('aria-disabled');$('#use-source-json').disabled=busy;}catch{$('#source-search').href='https://www.loc.gov/collections/chronicling-america/';$('#source-json').removeAttribute('href');$('#source-json').setAttribute('aria-disabled','true');$('#use-source-json').disabled=true;}}
function updateControls(){ $('#source-import').disabled=busy;$('#import').disabled=busy;$('#use-source-json').disabled=busy||!$('#source-json').hasAttribute('href');$('#search-button').disabled=busy;$('#search-button').textContent=busy?'Searching the archive…':'Search the archive';$('#load-capture').disabled=busy;$('#previous').disabled=busy||!current||current.page<=1;$('#next').disabled=busy||!current?.hasNext;$('#export-json').disabled=!current;$('#export-csv').disabled=!current; }
function link(label,href){const a=node('a','',label);a.href=href;a.target='_blank';a.rel='noopener';return a;}
// The reader and the result cards use the same record objects and pin collection.
let sheets = [], cursor = 0, edition, showingPins = false;
function togglePin(r) {
  if (pins.has(r.id)) pins.delete(r.id);
  else pins.set(r.id, {...r, researchQuery:current.query, retrievedAt:current.capturedAt, importedAt:current.importedAt||null});
  render();
}
function turnPage(index) {
  cursor = Math.max(0, Math.min(index, sheets.length - 1));
  const r = sheets[cursor];
  $('#reader').hidden = !r;
  $('#no-sheets').hidden = Boolean(r);
  if (!r) {
    $('#no-sheets').textContent = $('#pinned-only').checked
      ? 'No pins yet. Turn off the pinned filter to browse all pages.'
      : 'No pages in this search. Try a saved capture below.';
    return;
  }
  $('#earlier').disabled = cursor === 0;
  $('#later').disabled = cursor === sheets.length - 1;
  $('#folio').textContent = (cursor+1) + ' of ' + sheets.length + ($('#pinned-only').checked ? ' pinned' : ' loaded');
  const topic = showingPins ? r.researchQuery?.query : current.query.query;
  $('#sheet-context').textContent = (showingPins ? 'Pinned' : mode)
    + (typeof topic === 'string' && topic ? ' · “' + topic + '”' : '');
  $('#sheet-date').textContent = r.date || 'Undated';
  $('#sheet-title').textContent = r.title;
  $('#sheet-title').href = r.url;
  const pinned = pins.has(r.id);
  $('#preview-pin').textContent = pinned ? 'Unpin this page' : 'Pin this page';
  $('#preview-pin').setAttribute('aria-pressed',String(pinned));
}
$('#earlier').onclick = () => turnPage(cursor - 1);
$('#later').onclick = () => turnPage(cursor + 1);
$('#preview-pin').onclick = () => togglePin(sheets[cursor]);
$('#see-sheet').onclick = () => {
  const scan = $('#results').children[cursor]?.querySelector('.scan');
  scan?.focus({preventScroll:true});
  scan?.scrollIntoView({block:'center'});
};
$('#clear-fields').onclick = () => {
  fill({operation:'AND', sort:'relevance'});
  $('#query').focus();
  status('Search fields cleared. Loaded pages and pins are still available.');
};
function showDate(){
  try { $('#paper-day').textContent = centuryDate($('#reference-date').value); }
  catch { $('#paper-day').textContent = 'Choose a valid date'; }
}
$('#reference-date').addEventListener('input',showDate);
function render(){if(!current)return;$('#mode').textContent=mode.toUpperCase();$('#result-description').textContent=`${current.query.query?'“'+current.query.query+'”':'Date / newspaper browse'} · ${current.query.start||'Earliest available'} to ${current.query.end||'latest available'} · ${current.query.operation==='PHRASE'?'exact phrase':current.query.operation+' search'}`;
$('#page-count').textContent=current.records.length.toLocaleString();$('#match-count').textContent=current.total===null?'Unknown':current.total.toLocaleString();$('#pin-count').textContent=pins.size;$('#retrieved').textContent=(current.capturedAt||current.importedAt).slice(0,10);$('#date-kind').textContent=current.capturedAt?'capture date (UTC)':'import date (UTC)';$('#page-label').textContent=`Result page ${current.page||1}`;
const records=$('#pinned-only').checked?[...pins.values()]:current.records;
const changed = current !== edition || $('#pinned-only').checked !== showingPins;
edition = current;
showingPins = $('#pinned-only').checked;
sheets = records;
turnPage(changed ? 0 : cursor);
$('#results').replaceChildren();
for(const r of records){const article=node('article','record'+(pins.has(r.id)?' pinned':''));const scan=link('',r.url);scan.className='scan';scan.setAttribute('aria-label','Open original scan: '+r.title);if(r.image){const img=node('img');img.src=r.image;img.alt='Historic newspaper page';img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{img.remove();scan.textContent='View original page';},{once:true});scan.append(img);}else scan.textContent='View original page';article.append(scan);
const body=node('div','record-body');body.append(node('div','date',r.date||'Date not supplied'),node('h3','',r.title),node('p','place',[r.city,r.state].filter(Boolean).join(', ')||'Publication place not supplied'));
const links=node('div','links');links.append(link('Page & OCR',r.url));const pin=node('button','',pins.has(r.id)?'Unpin page':'Pin page');pin.type='button';pin.setAttribute('aria-pressed',String(pins.has(r.id)));pin.addEventListener('click',()=>togglePin(r));const citation=node('button','','Copy page citation');citation.type='button';citation.onclick=async()=>{const value=pageCitation(r);try{await navigator.clipboard.writeText(value);status('Source-linked page citation copied.');}catch{status(value);}};links.append(pin,citation);body.append(links);
const details=node('details');details.append(node('summary','','Page details & OCR excerpt'));details.append(node('p','',`${r.newspaper||'Newspaper title not supplied'} · LCCN ${r.lccn||'not supplied'} · Page ${r.page||'not supplied'}`));if(r.excerpt){details.append(node('p','small','Opening OCR excerpt — may not contain your search words; transcription can be wrong.'),node('p','excerpt',r.excerpt+'…'));}details.append(node('p','',r.contributor?'Digitized by '+r.contributor:'Provider: Library of Congress'));body.append(details);article.append(body);$('#results').append(article);}
if(!records.length)$('#results').append(node('p','empty',$('#pinned-only').checked?'No pinned pages yet. Uncheck this filter, then pin pages from the results.':'No pages returned. Try fewer words, a wider date range or a different spelling. This does not prove that no coverage exists.'));
updateControls();}
function starter(){return config.collections.find(x=>x.id===$('#collection').value);}
function loadCapture(){$('#saved-fallback').hidden=true;const item=starter();if(!item)return;fill({...config.defaults,...item});const saved=bundle.captures[item.id];if(saved){current=validateReceipt(saved);mode='Saved capture';render();status(`Loaded ${current.records.length} saved pages for “${current.query.query}”. Captured ${new Date(current.capturedAt).toLocaleString('en-CA',{timeZone:'UTC'})} UTC. Search the archive for fresh results.`);}else{showSavedSearch($('#saved-fallback'),Object.values(bundle.captures),formQuery(),false);status('This starting search has no complete saved search receipt. Open a saved scan below or search the archive.');}$('#capture-note').textContent=item.description||'';}
async function search(page=1,query=null,pageSize=config.pageSize){if(busy)return;let q;try{q=validateQuery(query||formQuery());}catch(e){status(e.message,true);return;}updateSourceLink(q,page,pageSize);const wait=config.minimumRequestIntervalMs-(Date.now()-lastRequest);if(wait>0){status(`Please wait ${Math.ceil(wait/1000)} seconds before another archive request.`,true);return;}busy=true;updateControls();status('Searching Library of Congress. Large archive searches can take up to 90 seconds; your existing results remain available.');const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),config.requestTimeoutMs);
showSavedSearch($('#saved-fallback'),Object.values(bundle.captures),q,false);
try{const result=await searchNewspapers(searchUrl(q,page,pageSize),controller.signal,{
  onStatus:status, onStart:()=>{lastRequest=Date.now();},
  minimumIntervalMs:config.minimumRequestIntervalMs, timeoutMs:config.requestTimeoutMs
});current=normalizeResponse(result.data,q,result.fetched_at,page,pageSize);mode='Live search';if(current.records.length)$('#saved-fallback').hidden=true;history.replaceState(null,'',queryPermalink(q,location.href));fill(q);updateSourceLink(q,page,pageSize);render();status(`Loaded ${current.records.length} pages from a live archive search${result.retried?" after one retry":""}. ${current.total===null?'':current.total.toLocaleString()+' source matches.'}${current.total>100000?' Narrow the dates, place or title before paging deeply.':''}`);}catch(e){showSavedSearch($('#saved-fallback'),Object.values(bundle.captures),q);status(archiveFetchError(e)+' Your previous results and pins are unchanged.',true);$('#recovery').open=true;}finally{clearTimeout(timeout);busy=false;updateControls();}}
function save(name,content,type){const u=URL.createObjectURL(new Blob([content],{type}));const a=node('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function exported(){return {...current,exportedAt:new Date().toISOString(),selection:pins.size?'Pinned pages; each record includes its own research query':'Current result page',hasNext:pins.size?false:current.hasNext,total:pins.size?null:current.total,records:pins.size?[...pins.values()]:current.records};}
$('#search-form').addEventListener('submit',e=>{e.preventDefault();search();});$('#search-form').addEventListener('input',()=>updateSourceLink());$('#load-capture').addEventListener('click',loadCapture);$('#collection').addEventListener('change',()=>{const item=starter();fill({...config.defaults,...item});$('#capture-note').textContent=item.description||'';status('Starting search changed. Load its saved capture or search the archive.');});$('#previous').addEventListener('click',()=>search(current.page-1,current.query,current.pageSize||config.pageSize));$('#next').addEventListener('click',()=>search((current.page||1)+1,current.query,current.pageSize||config.pageSize));$('#pinned-only').addEventListener('change',render);$('#export-json').addEventListener('click',()=>save('headlinevault-receipt.json',JSON.stringify(exported(),null,2),'application/json'));$('#export-csv').addEventListener('click',()=>save('headlinevault-pages.csv',csv(exported().records),'text/csv'));
$('#import').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;if(busy){e.target.value='';return;}busy=true;updateControls();try{if(f.size>10000000)throw new Error('Receipt is too large; use a file under 10 MB.');const receipt=validateReceipt(JSON.parse(await f.text()));current=receipt;mode='Imported receipt';fill(receipt.query);updateSourceLink(receipt.query,receipt.page||1,receipt.pageSize||config.pageSize);render();status(`Imported ${receipt.records.length} pages. The file was read locally; nothing was uploaded.`);}catch(err){status('Could not import receipt: '+err.message,true);}finally{e.target.value='';busy=false;updateControls();}});
$('#use-source-json').addEventListener('click',()=>{const url=$('#source-json').getAttribute('href');if(url)$('#source-json-url').value=url;});
$('#source-import').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(busy){e.target.value='';return;}busy=true;updateControls();try{if(file.size>10000000)throw new Error('Use a JSON file under 10 MB.');const receipt=importSourceResponse(JSON.parse(await file.text()),$('#source-json-url').value);current=receipt;mode='Imported source JSON';fill(receipt.query);updateSourceLink(receipt.query,receipt.page,receipt.pageSize);render();status(`Imported ${receipt.records.length} pages locally. The source URL supplies the query context. The displayed date is when you imported this file, not when the Library generated it. Your pins are preserved.`);}catch(error){status('Could not import source JSON: '+error.message+' Your previous results and pins are unchanged.',true);}finally{e.target.value='';busy=false;updateControls();}});
try{const [a,b]=await Promise.all([fetch('./config.json'),fetch('./data/captures.json')]);if(!a.ok||!b.ok)throw new Error('Could not load the published configuration or saved captures.');config=validateConfig(await a.json());bundle=await b.json();if(bundle.schemaVersion!==1||typeof bundle.captures!=='object')throw new Error('Invalid saved captures.');for(const item of config.collections){const option=node('option','',item.label);option.value=item.id;$('#collection').append(option);}fill(config.defaults);const preset=new URLSearchParams(location.search).get('capture');if(config.collections.some(c=>c.id===preset))$('#collection').value=preset;if(config.collections.length)loadCapture();const papers=paperDirectory(bundle.captures);for(const paper of papers){const o=node('option','',paper.title+' · '+[paper.city,paper.state].filter(Boolean).join(', '));o.value=paper.lccn;$('#browse-paper').append(o);}const towns=[...new Set(papers.map(p=>p.city).filter(Boolean))].sort();for(const town of towns){const o=node('option','',town);o.value=town;$('#browse-town').append(o);}const now=new Date();$('#reference-date').value=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');showDate();const params=new URLSearchParams(location.search);if(params.has('query')||params.has('start')||params.has('lccn')||params.has('city')){try{const shared=validateQuery(Object.fromEntries(fields.map(k=>[k,params.get(k)||''])));fill(shared);showSavedSearch($('#saved-fallback'),Object.values(bundle.captures),shared,false);status('Shared search loaded. Open a matching saved page below, or press Search the archive for live results.');}catch(e){status('Shared search could not be loaded: '+e.message,true);}}if(!config.collections.length) {status('Enter a topic to search the archive.');updateControls();}}catch(e){status(e.message,true);}

$('#century-search').onclick=()=>{try{const day=centuryDate($('#reference-date').value);const q={...formQuery(),query:'',start:day,end:day,operation:'AND',sort:'date'};fill(q);search(1,q);}catch(e){status(e.message,true);}};
$('#browse-paper').onchange=()=>{$('#browse-town').value='';const selected=$('#browse-paper').value;$('#lccn').value=selected;$('#title').value='';$('#city').value='';$('#state').value='';$('#query').value='';updateSourceLink();status('Newspaper selected. Add dates or OCR words, then search. Empty words browse its digitized pages.');};
$('#browse-town').onchange=()=>{$('#browse-paper').value='';$('#city').value=$('#browse-town').value;$('#lccn').value='';$('#title').value='';$('#query').value='';updateSourceLink();status('Publication town selected. Add dates or OCR words, then search.');};
$('#copy-search').onclick=async()=>{try{const url=queryPermalink(formQuery(),location.href);await navigator.clipboard.writeText(url);status('Search link copied. Opening it restores filters without sending a search automatically.');}catch(e){try{status(queryPermalink(formQuery(),location.href));}catch{status(e.message,true);}}};
