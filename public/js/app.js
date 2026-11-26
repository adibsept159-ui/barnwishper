const $ = s => document.querySelector(s);
const COLORS = ['#1f7a5a', '#7aa0b0', '#c4a95a'];
const status = v => v >= 80 ? ['Bahaya', 'bad'] : v >= 72 ? ['Waspada', 'warn'] : ['Nyaman', 'ok'];
const f = n => Number(n).toFixed(1).replace('.', ',');
const api = async u => (await fetch(u)).json();
const charts = {};
let range = 'today', latest = [];

const label = (t, r) => { const d = new Date(t);
  return r === 'today' ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':')
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };

function draw(id, rows, r, avgOnly) {
  const ts = [...new Set(rows.map(x => x.t))];
  const byBarn = b => ts.map(t => rows.find(x => x.t === t && x.barn_id === b)?.thi ?? null);
  const names = ['Kandang A', 'Kandang B', 'Kandang C'];
  const sets = avgOnly
    ? [{ label: 'Rata-rata THI', data: ts.map(t => { const v = rows.filter(x => x.t === t); return +(v.reduce((a, b) => a + b.thi, 0) / v.length).toFixed(1); }), borderColor: COLORS[0] }]
    : names.map((n, i) => ({ label: n, data: byBarn(i + 1), borderColor: COLORS[i] }));
  sets.forEach(s => Object.assign(s, { tension: .35, pointRadius: 0, borderWidth: 2 }));
  [72, 80].forEach(v => sets.push({ label: v === 72 ? 'Batas waspada (72)' : 'Batas bahaya (80)', data: ts.map(() => v), borderColor: v === 72 ? '#e0b45a' : '#d98a6c', borderDash: [6, 4], pointRadius: 0, borderWidth: 1 }));
  charts[id]?.destroy();
  charts[id] = new Chart($('#' + id), { type: 'line', data: { labels: ts.map(t => label(t, r)), datasets: sets },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { min: 64, max: 88 } }, plugins: { legend: { position: 'bottom' } } } });
}

async function loadDashboard() {
  latest = await api('/api/latest');
  const avg = k => latest.reduce((a, b) => a + b[k], 0) / latest.length;
  const [txt, cls] = status(avg('thi'));
  $('#k-thi').textContent = f(avg('thi')); $('#k-st').textContent = txt; $('#k-st').className = 'pill ' + cls;
  $('#k-temp').textContent = f(avg('temperature')); $('#k-rh').textContent = Math.round(avg('humidity')); $('#k-barn').textContent = latest.length;
  const risk = latest.filter(b => b.thi >= 72);
  $('#banner').hidden = !risk.length;
  if (risk.length) $('#banner').textContent = `⚠ Waspada heat stress di ${risk.map(b => b.name).join(', ')} · Aktifkan kipas dan pastikan air minum tersedia.`;
  $('#t-barn').innerHTML = latest.map(b => { const [t, c] = status(b.thi);
    return `<tr><td><b>${b.name}</b></td><td>${f(b.temperature)}°C</td><td>${Math.round(b.humidity)}%</td><td class="${c}"><b>${f(b.thi)}</b></td><td><span class="pill ${c}">${t}</span></td></tr>`; }).join('');
  $('#bars').innerHTML = latest.map(b => { const [t, c] = status(b.thi);
    return `<div class="bar"><div class="top"><span><b>${b.name}</b> <small>${f(b.temperature)}°C · ${Math.round(b.humidity)}% RH</small></span><span class="${c}"><b>${f(b.thi)}</b> <span class="pill ${c}">${t}</span></span></div>
    <div class="track"><div class="fill" style="width:${Math.min(100, (b.thi - 60) / 25 * 100)}%"></div></div></div>`; }).join('');
  draw('c-dash', await api('/api/thi?range=today'), 'today', true);
}

async function loadTracking() {
  const rows = await api('/api/thi?range=' + range);
  draw('c-track', rows, range, false);
  const ts = [...new Set(rows.map(x => x.t))];
  const series = ts.map(t => { const v = rows.filter(x => x.t === t); return v.reduce((a, b) => a + b.thi, 0) / v.length; });
  const mx = Math.max(...series), mn = Math.min(...series);
  $('#s-avg').textContent = f(series.reduce((a, b) => a + b, 0) / series.length);
  $('#s-max').textContent = f(mx); $('#s-maxt').textContent = 'Puncak ' + label(ts[series.indexOf(mx)], range);
  $('#s-min').textContent = f(mn); $('#s-mint').textContent = 'Terendah ' + label(ts[series.indexOf(mn)], range);
  const n = series.filter(v => v >= 72).length;
  $('#s-dur').textContent = range === 'today' ? `${n} jam` : `${n} hari`;
}

function route() {
  const v = location.hash === '#tracking' ? 'tracking' : 'dashboard';
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('show', e.id === v));
  document.querySelectorAll('.nav a[data-v]').forEach(a => a.classList.toggle('active', a.dataset.v === v));
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); range = b.dataset.r; loadTracking(); });
const tick = () => $('#clock').textContent = new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' WIB';

window.addEventListener('hashchange', route);
route(); tick(); setInterval(tick, 30000);
const refresh = () => Promise.all([loadDashboard(), loadTracking()]);
refresh(); setInterval(refresh, 30000);
