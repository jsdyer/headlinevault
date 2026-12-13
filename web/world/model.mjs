export const sum = xs => xs.reduce((a, b) => a + b, 0);
export const percent = (part, total) => total ? 100 * part / total : null;
export const dayOf = (start, n) => new Date(Date.parse(start + 'T00:00Z') + 86400000 * n);
export const label = code => {
  const name = code.replace(/^WB_\d+_/, '').toLowerCase().replaceAll('_', ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
};

export function topicSearch(tags, input) {
  const words = input.trim().toUpperCase().split(/[\s_-]+/).filter(Boolean);
  if (!words.length) return [];
  return tags.filter(tag => words.every(word => tag.includes(word)))
    .sort((a,b) => a.length - b.length || a.localeCompare(b));
}

export function compare(data, left, right, tag) {
  const topic = data.topics.indexOf(tag);
  if (topic < 0 || left === right || !data.places[left] || !data.places[right]) {
    throw new Error('Choose two distinct places and an available tag');
  }
  const rows = [left, right].map(code => {
    const place = data.places[code], total = sum(place.daily), tagged = place.themes[topic] || 0;
    const daily = place.daily.map((count,i) => percent(count, data.totals[i]));
    return { name: place.name, total, tagged, share: percent(tagged, total), daily, counts: place.daily };
  });
  const other = Object.entries(data.places).filter(([code]) => code !== left && code !== right)
    .map(([code, { name }]) => ({ code, name, together: data.places[left].also[code] || 0 }))
    .filter(x => x.together).sort((a,b) => b.together - a.together || a.name.localeCompare(b.name));
  return { rows, overlap: data.places[left].also[right] || 0, other };
}
