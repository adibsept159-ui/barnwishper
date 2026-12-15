import { $, api, drawThiChart, format, showLoadError, startClock, status, timeLabel, updateLiveStatus } from './common.js';

let range = 'today';

async function loadTracking() {
  const [rows, barns] = await Promise.all([
    api(`/api/thi?range=${range}`),
    api('/api/latest'),
  ]);
  updateLiveStatus(barns);
  drawThiChart('c-track', rows, range);

  const timestamps = [...new Set(rows.map(row => row.t))];
  const averages = timestamps.map(timestamp => {
    const readings = rows.filter(row => row.t === timestamp);
    return readings.reduce((sum, row) => sum + row.thi, 0) / readings.length;
  });

  if (!averages.length) {
    ['#s-avg', '#s-max', '#s-min', '#s-dur'].forEach(selector => {
      $(selector).textContent = '-';
    });
    $('#s-maxt').textContent = $('#s-mint').textContent = 'Belum ada data';
    $('#bars').innerHTML = '<p class="sub">Belum ada data THI.</p>';
    return;
  }

  const maximum = Math.max(...averages);
  const minimum = Math.min(...averages);
  $('#s-avg').textContent = format(averages.reduce((sum, value) => sum + value, 0) / averages.length);
  $('#s-max').textContent = format(maximum);
  $('#s-maxt').textContent = `Puncak ${timeLabel(timestamps[averages.indexOf(maximum)], range)}`;
  $('#s-min').textContent = format(minimum);
  $('#s-mint').textContent = `Terendah ${timeLabel(timestamps[averages.indexOf(minimum)], range)}`;
  const highReadings = averages.filter(value => value >= 72).length;
  $('#s-dur').textContent = range === 'today' ? `${highReadings} jam` : `${highReadings} hari`;

  const latestByBarn = new Map();
  const barnNames = new Map(barns.map(barn => [barn.id, barn.name]));
  rows.forEach(row => {
    const current = latestByBarn.get(row.barn_id);
    if (!current || row.t > current.t) latestByBarn.set(row.barn_id, row);
  });
  $('#bars').innerHTML = [...latestByBarn.values()].map(row => {
    const [condition, className] = status(row.thi);
    const barnName = barnNames.get(row.barn_id) || `Kandang ${row.barn_id}`;
    const width = Math.min(100, (row.thi - 60) / 25 * 100);
    return `<div class="bar"><div class="top"><span><b>${barnName}</b></span><span class="${className}"><b>${format(row.thi)}</b> <span class="pill ${className}">${condition}</span></span></div><div class="track"><div class="fill" style="width:${width}%"></div></div></div>`;
  }).join('');
}

async function refresh() {
  try {
    await loadTracking();
    $('#err').hidden = true;
  } catch (error) {
    showLoadError(error);
  }
}

document.querySelectorAll('.tabs button').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(tab => {
      tab.classList.toggle('on', tab === button);
    });
    range = button.dataset.r;
    refresh();
  });
});

startClock();
refresh();
setInterval(refresh, 30000);
