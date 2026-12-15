import { $, api, format, showLoadError, startClock, status, updateLiveStatus } from './common.js';

async function loadAlerts() {
  const [barns, history] = await Promise.all([
    api('/api/latest'),
    api('/api/alerts'),
  ]);
  const active = barns.filter(barn => barn.thi >= 72);
  updateLiveStatus(barns);

  $('#a-act').textContent = active.length;
  $('#a-bad').textContent = barns.filter(barn => barn.thi >= 80).length;
  $('#a-24').textContent = history.length >= 20 ? '20+' : history.length;
  $('#a-list').innerHTML = active.length
    ? active.map(barn => {
        const [condition, className] = status(barn.thi);
        const action = barn.thi >= 80
          ? 'prioritaskan pendinginan dan periksa sapi.'
          : 'aktifkan kipas dan periksa air minum.';
        return `<div class="alert ${className}"><div><b>THI melewati batas nyaman · ${barn.name}</b><br><small>THI ${format(barn.thi)} · ambang 72 · ${format(barn.temperature)}°C</small><br>Tindakan: ${action}</div><span class="pill ${className}">${condition}</span></div>`;
      }).join('')
    : '<p class="sub">Tidak ada peringatan aktif. Semua kandang nyaman.</p>';

  $('#a-hist').innerHTML = history.map(item => {
    const [condition, className] = status(item.thi);
    const time = new Date(item.ts).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `<tr><td>${time}</td><td>${item.name}</td><td class="${className}"><b>${format(item.thi)}</b></td><td><span class="pill ${className}">${condition}</span></td></tr>`;
  }).join('');
}

async function refresh() {
  try {
    await loadAlerts();
    $('#err').hidden = true;
  } catch (error) {
    showLoadError(error);
  }
}

startClock();
refresh();
setInterval(refresh, 30000);
