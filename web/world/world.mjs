import { compare, sum, label, dayOf, percent, topicSearch } from './model.mjs';

const $ = id => document.getElementById(id);
const node = (tag, text = '', cls = '') => {
  const x = document.createElement(tag);
  x.className = cls;
  x.textContent = text;
  return x;
};
const format = n => n.toLocaleString('en-CA');
const pct = n => n === null ? '—' : n > 0 && n < 0.01 ? '<0.01%' : n.toFixed(2) + '%';
const dateLabel = d => d.toLocaleDateString('en-CA', {month:'short', day:'numeric', timeZone:'UTC'});
const request = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unavailable edition');
  return response.json();
};
function button(text, action) {
  const el = node('button', text);
  el.onclick = action;
  return el;
}
function track(n, index, scale = 100) {
  const el = node('div', '', 'track');
  el.setAttribute('aria-hidden', 'true');
  const part = node('span', '', index === 1 ? 'second' : 'first');
  part.style.width = (100 * n / scale) + '%';
  el.append(part);
  return el;
}

const first = $('first'), second = $('second'), week = $('week'), find = $('find');
let cfg, data, active, editionRequest = 0;

function choices(limit = 8) {
  const query = find.value.trim();
  const tags = query ? topicSearch(data.topics, query) : cfg.suggestions.filter(x => data.topics.includes(x));
  if (!query && !tags.includes(active)) tags.unshift(active);
  $('hint').textContent = query
    ? tags.length ? 'Matching tags · ' + format(tags.length) : 'No tag matches. Try a shorter word.'
    : 'Try a tag';
  const list = $('choices');
  list.replaceChildren();
  for (const code of tags.slice(0, limit)) {
    const b = button(label(code), () => {
      active = code;
      for (const item of list.querySelectorAll('[aria-pressed]')) item.setAttribute('aria-pressed', String(item === b));
      draw();
    });
    b.title = code;
    b.setAttribute('aria-pressed', String(code === active));
    list.append(b);
  }
  if (tags.length > limit) list.append(button('More tags', () => {
    choices(limit + 24);
    list.children[limit]?.focus();
  }));
}

function bars(rows) {
  $('topic').replaceChildren(label(active), node('small', 'GDELT tag · ' + active));
  $('shares').replaceChildren();
  const scale = [1, 2, 5, 10, 20, 25, 50, 75, 100].find(limit => rows.every(row => row.share <= limit));
  for (const [i, row] of rows.entries()) {
    const block = node('div'), line = node('div', '', 'measure');
    line.append(node('strong', row.name), node('span', format(row.tagged) + ' of ' + format(row.total) + ' articles · ' + pct(row.share)));
    block.append(line, track(row.share, i, scale));
    $('shares').append(block);
  }
  $('shares').append(node('small','Shared scale · 0% to ' + scale + '% of articles mentioning each place'));
  const [a,b] = rows, gap = Math.abs(a.share - b.share);
  const lead = a.share > b.share ? a : b;
  $('gap').textContent = !a.tagged && !b.tagged
    ? 'Neither place had a match for this tag in the sample.'
    : gap < 0.01 ? 'The two shares are within 0.01 percentage points.'
    : 'The tag’s share was ' + gap.toFixed(2) + ' percentage points higher in articles mentioning ' + lead.name + '.';
}

function connections({rows:[a,b], overlap, other}) {
  $('overlap').textContent = format(overlap) + (overlap === 1 ? ' article mentioned ' : ' articles mentioned ') +
    'both ' + a.name + ' and ' + b.name + ' across all topics. That’s ' +
    pct(percent(overlap, a.total)) + ' of the coverage mentioning ' + a.name + ' and ' +
    pct(percent(overlap, b.total)) + ' of the coverage mentioning ' + b.name + '.';
  $('connections').textContent = other.length
    ? 'Other places mentioned alongside ' + a.name + ', by article count. Pick one as the second place.'
    : 'No other places appeared alongside ' + a.name + ' in this sample.';
  $('related').replaceChildren();
  $('all').replaceChildren();
  $('all').parentElement.hidden = other.length <= 5;
  for (const [i, row] of other.entries()) {
    $(i < 5 ? 'related' : 'all').append(button(row.name + ' · ' + format(row.together), () => {
      second.value = row.code;
      $('all').parentElement.open = false;
      draw();
      second.focus();
    }));
  }
}

function timeline(rows) {
  const max = Math.max(...rows.flatMap(row => row.daily));
  const scale = Math.max(0.01, Math.ceil(max * 100) / 100);
  $('legend').replaceChildren(node('strong', rows[0].name), node('strong', rows[1].name, 'second'));
  $('days').replaceChildren();
  $('counts').replaceChildren();
  const head = node('tr');
  for (const name of ['Date', rows[0].name, rows[1].name, 'All articles']) head.append(node('th', name));
  $('columns').replaceChildren(head);
  data.totals.forEach((total, i) => {
    const day = dateLabel(dayOf(data.start, i)), block = node('div'), tr = node('tr');
    block.append(node('strong', day));
    block.setAttribute('aria-label', day + ' · ' + rows.map(x => x.name + ' ' + pct(x.daily[i])).join(', '));
    block.setAttribute('role','img');
    tr.append(node('th', day));
    rows.forEach((row, j) => {
      block.append(track(row.daily[i], j, scale), node('small', pct(row.daily[i])));
      tr.append(node('td', format(row.counts[i])));
    });
    tr.append(node('td', format(total)));
    $('days').append(block);
    $('counts').append(tr);
  });
  $('scale').textContent = 'Shared scale · 0% to ' + pct(scale) + ' of daily articles';
}

function draw() {
  const view = compare(data, first.value, second.value, active);
  bars(view.rows);
  connections(view);
  timeline(view.rows);
  $('share').href = '#' + new URLSearchParams({week: data.end, a: first.value, b: second.value, tag: active});
}

async function show(params) {
  const serial = ++editionRequest;
  const end = week.value;
  const path = './editions/' + end + '.json';
  $('status').hidden = false;
  $('status').textContent = 'Opening the weekly sample…';
  $('explorer').hidden = true;
  const next = data?.end === end ? data : await request(path);
  if (serial !== editionRequest) return;
  data = next;
  const codes = Object.keys(data.places).sort((a,b) => data.places[a].name.localeCompare(data.places[b].name));
  for (const select of [first,second]) select.replaceChildren(...codes.map(code => new Option(data.places[code].name, code)));
  first.value = [params.get('a'), cfg.first, ...codes].find(x => codes.includes(x));
  second.value = [params.get('b'), cfg.second, ...codes].find(x => codes.includes(x) && x !== first.value);
  active = [params.get('tag'),cfg.topic,...data.topics].find(x => data.topics.includes(x));
  const fallback = [['a',first.value],['b',second.value],['tag',active],['week',end]].some(([key,val]) => params.has(key) && params.get(key) !== val);
  $('scope').textContent = format(sum(data.totals)) + ' sampled articles · ' + format(codes.length) +
    ' places · ' + format(data.topics.length) + ' tags';
  $('sampling').textContent = 'For ' + data.start + ' to ' + data.end + ' we used the original and translated releases at ' +
    data.hours.map(h => String(h).padStart(2,'0') + ':00').join(', ') +
    ' UTC each day. These are snapshots of what GDELT indexed at those times. The sample omits other times, and language and source coverage vary. The archive updates on Thursdays.';
  if (data.malformed) $('sampling').textContent += ' We excluded ' + format(data.malformed) +
    (data.malformed === 1 ? ' malformed source line.' : ' malformed source lines.');
  $('edition').href = path;
  find.value = '';
  choices();
  draw();
  $('explorer').hidden = false;
  $('status').hidden = !fallback;
  $('status').textContent = fallback ? 'Some selections are unavailable in this sample. Check the places, week and tag below.' : '';
}

function error() {
  $('status').hidden = false;
  $('status').textContent = 'Couldn’t load the weekly counts. ';
  const retry = node('a', 'Try again');
  retry.href = location.pathname;
  $('status').append(retry);
}
function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (location.hash && !params.has('week')) return;
  week.value = [...week.options].find(x => x.value === params.get('week'))?.value || week.options[0].value;
  show(params).catch(error);
}
async function start() {
  const [settings, index] = await Promise.all([request('./settings.json'),request('./editions.json')]);
  cfg = settings;
  for (const end of index.weeks) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) continue;
    week.add(new Option(dateLabel(dayOf(end,-6)) + ' – ' + dateLabel(dayOf(end,0)) + ', ' + end.slice(0,4), end));
  }
  if (!week.length) throw new Error('No editions');
  week.onchange = () => show(new URLSearchParams({a:first.value,b:second.value,tag:active})).catch(error);
  window.addEventListener('hashchange',restore);
  const swap = () => {
    [first.value, second.value] = [second.value, first.value];
    draw();
  };
  $('swap').onclick = swap;
  for (const [select, other] of [[first, second],[second, first]]) select.onchange = () => {
    if (select.value === other.value) other.value = new URLSearchParams($('share').hash.slice(1)).get(select === first ? 'a' : 'b');
    draw();
  };
  find.oninput = () => choices();
  if (location.hash && !location.hash.includes('week=')) await show(new URLSearchParams());
  else restore();
}
start().catch(error);
