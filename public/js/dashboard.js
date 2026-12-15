import { $, api, drawThiChart, format, showLoadError, startClock, status, updateLiveStatus } from './common.js';

async function loadDashboard() {
  const barns = await api('/api/latest');
  updateLiveStatus(barns);

  if (!barns.length) {
    $('#t-barn').innerHTML = '<tr><td colspan="5">Belum ada pembacaan. Jalankan simulator sensor (npm run simulator).</td></tr>';
    return;
  }

  const average = key => barns.reduce((sum, barn) => sum + barn[key], 0) / barns.length;
  const [label, className] = status(average('thi'));
  $('#k-thi').textContent = format(average('thi'));
  $('#k-st').textContent = label;
  $('#k-st').className = `pill ${className}`;
  $('#k-temp').textContent = format(average('temperature'));
  $('#k-rh').textContent = Math.round(average('humidity'));
  $('#k-barn').textContent = barns.length;

  const atRisk = barns.filter(barn => barn.thi >= 72);
  $('#banner').hidden = !atRisk.length;
  if (atRisk.length) {
    $('#banner').textContent = `⚠ Waspada heat stress di ${atRisk.map(barn => barn.name).join(', ')} · Aktifkan kipas dan pastikan air minum tersedia.`;
  }

  $('#t-barn').innerHTML = barns.map(barn => {
    const [condition, className] = status(barn.thi);
    return `<tr><td><b>${barn.name}</b></td><td>${format(barn.temperature)}°C</td><td>${Math.round(barn.humidity)}%</td><td class="${className}"><b>${format(barn.thi)}</b></td><td><span class="pill ${className}">${condition}</span></td></tr>`;
  }).join('');

  drawThiChart('c-dash', await api('/api/thi?range=today'), 'today', true);
}

async function refresh() {
  try {
    await loadDashboard();
    $('#err').hidden = true;
  } catch (error) {
    showLoadError(error);
  }
}

startClock();
refresh();
setInterval(refresh, 30000);
