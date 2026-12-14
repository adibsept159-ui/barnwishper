const $ = s => document.querySelector(s);
const COLORS = ['#1f7a5a', '#7aa0b0', '#c4a95a'];
const status = v => v >= 80 ? ['Bahaya', 'bad'] : v >= 72 ? ['Waspada', 'warn'] : ['Nyaman', 'ok'];
const f = n => Number(n).toFixed(1).replace('.', ',');
const api = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' -> ' + r.status); return r.json(); };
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
  const live = $('.live');
  if (!latest.length) {
    live.textContent = '● Belum ada data'; live.classList.add('stale');
    $('#t-barn').innerHTML = '<tr><td colspan="5">Belum ada pembacaan. Jalankan simulator sensor (npm run simulator).</td></tr>';
    return;
  }
  const last = Math.max(...latest.map(b => b.ts)), fresh = Date.now() - last < 300000;
  live.textContent = fresh ? '● Live' : '● Data terakhir ' + label(last, 'today');
  live.classList.toggle('stale', !fresh);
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
  if (!series.length) {
    ['#s-avg', '#s-max', '#s-min', '#s-dur'].forEach(x => $(x).textContent = '-');
    $('#s-maxt').textContent = $('#s-mint').textContent = 'Belum ada data';
    return;
  }
  const mx = Math.max(...series), mn = Math.min(...series);
  $('#s-avg').textContent = f(series.reduce((a, b) => a + b, 0) / series.length);
  $('#s-max').textContent = f(mx); $('#s-maxt').textContent = 'Puncak ' + label(ts[series.indexOf(mx)], range);
  $('#s-min').textContent = f(mn); $('#s-mint').textContent = 'Terendah ' + label(ts[series.indexOf(mn)], range);
  const n = series.filter(v => v >= 72).length;
  $('#s-dur').textContent = range === 'today' ? `${n} jam` : `${n} hari`;
}

function route() {
  const h = location.hash.slice(1), v = ['tracking', 'alerts', 'devices'].includes(h) ? h : 'dashboard';
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('show', e.id === v));
  document.querySelectorAll('.nav a[data-v]').forEach(a => a.classList.toggle('active', a.dataset.v === v));
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); range = b.dataset.r; loadTracking(); });
const tick = () => $('#clock').textContent = new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' WIB';

window.addEventListener('hashchange', route);
route(); tick(); setInterval(tick, 30000);
const refresh = () => Promise.all([loadDashboard(), loadTracking(), loadAlerts(), loadDevices()])
  .then(() => $('#err').hidden = true).catch(e => { console.error(e); $('#err').hidden = false; });
refresh(); setInterval(refresh, 30000);

async function loadAlerts() {
  const [lat, hist] = await Promise.all([api('/api/latest'), api('/api/alerts')]);
  const act = lat.filter(b => b.thi >= 72);
  $('#a-act').textContent = act.length;
  $('#a-bad').textContent = lat.filter(b => b.thi >= 80).length;
  $('#a-24').textContent = hist.length >= 20 ? '20+' : hist.length;
  $('#a-list').innerHTML = act.length ? act.map(b => { const [t, c] = status(b.thi);
    return `<div class="alert ${c}"><div><b>THI melewati batas nyaman · ${b.name}</b><br><small>THI ${f(b.thi)} · ambang 72 · ${f(b.temperature)}°C</small><br>Tindakan: ${b.thi >= 80 ? 'prioritaskan pendinginan dan periksa sapi.' : 'aktifkan kipas dan periksa air minum.'}</div><span class="pill ${c}">${t}</span></div>`; }).join('')
    : '<p class="sub">Tidak ada peringatan aktif. Semua kandang nyaman.</p>';
  $('#a-hist').innerHTML = hist.map(h => { const [t, c] = status(h.thi);
    const w = new Date(h.ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
    return `<tr><td>${w}</td><td>${h.name}</td><td class="${c}"><b>${f(h.thi)}</b></td><td><span class="pill ${c}">${t}</span></td></tr>`; }).join('');
}

async function loadDevices() {
  const fans = await api('/api/fans');
  $('#d-total').textContent = fans.length;
  $('#d-on').textContent = fans.filter(x => x.is_on).length;
  $('#d-off').textContent = fans.filter(x => !x.is_on).length;
  $('#d-auto').textContent = `${fans.filter(x => x.mode === 'otomatis').length} / ${fans.length}`;
  $('#d-body').innerHTML = fans.map(x => { const auto = x.mode === 'otomatis';
    return `<tr><td><b>${x.id}</b></td><td>${x.barn}</td><td>${f(x.thi)}</td><td><span class="pill ${x.is_on ? 'ok' : 'off'}">${x.is_on ? 'ON' : 'OFF'}</span></td><td>${auto ? 'Otomatis' : 'Manual'}</td>
    <td><button class="btn" onclick="setFan('${x.id}',{mode:'${auto ? 'manual' : 'otomatis'}',is_on:${x.is_on}})">${auto ? 'Ke Manual' : 'Ke Otomatis'}</button>
    <button class="btn" ${auto ? 'disabled' : ''} onclick="setFan('${x.id}',{is_on:${!x.is_on}})">${x.is_on ? 'Matikan' : 'Nyalakan'}</button></td></tr>`; }).join('');
}

async function setFan(id, body) {
  await fetch('/api/fans/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  loadDevices();
}
