export const $ = selector => document.querySelector(selector);

export const status = thi => {
  if (thi >= 80) return ['Bahaya', 'bad'];
  if (thi >= 72) return ['Waspada', 'warn'];
  return ['Nyaman', 'ok'];
};

export const format = value => Number(value).toFixed(1).replace('.', ',');

export async function api(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.json();
}

export function timeLabel(timestamp, range) {
  const date = new Date(timestamp);
  if (range === 'today') {
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).replace('.', ':');
  }
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function updateLiveStatus(barns) {
  const live = $('.live');
  if (!barns.length) {
    live.textContent = '● Belum ada data';
    live.classList.add('stale');
    return;
  }

  const latestTime = Math.max(...barns.map(barn => barn.ts));
  const isFresh = Date.now() - latestTime < 300000;
  live.textContent = isFresh ? '● Live' : `● Data terakhir ${timeLabel(latestTime, 'today')}`;
  live.classList.toggle('stale', !isFresh);
}

export function startClock() {
  const clock = $('#clock');
  const update = () => {
    clock.textContent = `${new Date().toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })} WIB`;
  };
  update();
  setInterval(update, 30000);
}

export function showLoadError(error) {
  console.error(error);
  $('#err').hidden = false;
}

export function drawThiChart(canvasId, rows, range, averageOnly = false) {
  const canvas = $('#' + canvasId);
  const timestamps = [...new Set(rows.map(row => row.t))];
  const barns = ['Kandang A', 'Kandang B', 'Kandang C'];
  const datasets = averageOnly
    ? [{
        label: 'Rata-rata THI',
        data: timestamps.map(timestamp => {
          const readings = rows.filter(row => row.t === timestamp);
          const average = readings.reduce((sum, row) => sum + row.thi, 0) / readings.length;
          return Number(average.toFixed(1));
        }),
        borderColor: '#1f7a5a',
      }]
    : barns.map((name, index) => ({
        label: name,
        data: timestamps.map(timestamp =>
          rows.find(row => row.t === timestamp && row.barn_id === index + 1)?.thi ?? null
        ),
        borderColor: ['#1f7a5a', '#7aa0b0', '#c4a95a'][index],
      }));

  datasets.forEach(dataset => Object.assign(dataset, {
    tension: 0.35,
    pointRadius: 0,
    borderWidth: 2,
  }));
  [72, 80].forEach(value => datasets.push({
    label: value === 72 ? 'Batas waspada (72)' : 'Batas bahaya (80)',
    data: timestamps.map(() => value),
    borderColor: value === 72 ? '#e0b45a' : '#d98a6c',
    borderDash: [6, 4],
    pointRadius: 0,
    borderWidth: 1,
  }));

  const values = datasets
    .slice(0, averageOnly ? 1 : barns.length)
    .flatMap(dataset => dataset.data)
    .filter(Number.isFinite);
  const minThi = Math.min(72, ...values);
  const maxThi = Math.max(80, ...values);
  const padding = Math.max((maxThi - minThi) * 0.08, 1);

  const previousChart = Chart.getChart(canvas);
  if (previousChart) previousChart.destroy();

  new Chart(canvas, {
    type: 'line',
    data: { labels: timestamps.map(timestamp => timeLabel(timestamp, range)), datasets },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 0 } },
        y: { min: Math.floor(minThi - padding), max: Math.ceil(maxThi + padding) },
      },
      plugins: { legend: { position: 'bottom' } },
    },
  });
}
