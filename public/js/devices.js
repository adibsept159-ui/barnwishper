import { $, api, format, showLoadError, startClock, updateLiveStatus } from './common.js';

async function loadDevices() {
  const [fans, barns] = await Promise.all([
    api('/api/fans'),
    api('/api/latest'),
  ]);
  updateLiveStatus(barns);
  $('#d-total').textContent = fans.length;
  $('#d-on').textContent = fans.filter(fan => fan.is_on).length;
  $('#d-off').textContent = fans.filter(fan => !fan.is_on).length;
  $('#d-auto').textContent = `${fans.filter(fan => fan.mode === 'otomatis').length} / ${fans.length}`;
  $('#d-body').innerHTML = fans.map(fan => {
    const automatic = fan.mode === 'otomatis';
    const nextMode = automatic ? 'manual' : 'otomatis';
    const modeLabel = automatic ? 'Otomatis' : 'Manual';
    const switchLabel = automatic ? 'Ke Manual' : 'Ke Otomatis';
    const powerLabel = fan.is_on ? 'Matikan' : 'Nyalakan';
    return `<tr><td><b>${fan.id}</b></td><td>${fan.barn}</td><td>${format(fan.thi)}</td><td><span class="pill ${fan.is_on ? 'ok' : 'off'}">${fan.is_on ? 'ON' : 'OFF'}</span></td><td>${modeLabel}</td><td><button class="btn" data-mode="${nextMode}" data-current="${fan.is_on}" data-id="${fan.id}">${switchLabel}</button> <button class="btn" data-power="${!fan.is_on}" data-id="${fan.id}" ${automatic ? 'disabled' : ''}>${powerLabel}</button></td></tr>`;
  }).join('');

  document.querySelectorAll('#d-body button').forEach(button => {
    button.addEventListener('click', async () => {
      try {
        const body = button.dataset.mode
          ? { mode: button.dataset.mode, is_on: button.dataset.current === 'true' }
          : { is_on: button.dataset.power === 'true' };
        await api(`/api/fans/${encodeURIComponent(button.dataset.id)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        await loadDevices();
        $('#err').hidden = true;
      } catch (error) {
        showLoadError(error);
      }
    });
  });
}

async function refresh() {
  try {
    await loadDevices();
    $('#err').hidden = true;
  } catch (error) {
    showLoadError(error);
  }
}

startClock();
refresh();
setInterval(refresh, 30000);
