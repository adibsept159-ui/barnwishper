import { $, api, drawThiChart, format, showLoadError, startClock, status, timeLabel, updateLiveStatus } from './common.js';

let range = 'today';

async function loadTracking() {
  const [rows, barns, readings] = await Promise.all([
    api(`/api/thi?range=${range}`),
    api('/api/latest'),
    api('/api/readings'),
  ]);
  updateLiveStatus(barns);
  drawThiChart('c-track', rows, range);
  renderReadings(readings);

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

function renderReadings(readings) {
  $('#reading-rows').innerHTML = readings.length
    ? readings.map(reading => {
        const [condition, className] = status(reading.thi);
        const time = new Date(reading.ts).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        });
        return `<tr><td>${time}</td><td>${reading.name}</td><td>${format(reading.temperature)}°C</td><td>${Math.round(reading.humidity)}%</td><td class="${className}"><b>${format(reading.thi)}</b></td><td><span class="pill ${className}">${condition}</span></td></tr>`;
      }).join('')
    : '<tr><td colspan="6">Belum ada pembacaan hari ini.</td></tr>';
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
