// Simulator sensor: mengirim pembacaan suhu & kelembapan ke API tiap beberapa detik,
// persis seperti sensor sungguhan (POST /api/readings). Jalankan: npm run simulator
require('dotenv').config();
const API = process.env.API_URL || `http://localhost:${process.env.PORT || 3000}`;
const EVERY = (+process.env.INTERVAL_SECONDS || 60) * 1000;
const headers = { 'Content-Type': 'application/json' };
if (process.env.ADMIN_PASSWORD)
  headers.Authorization = 'Basic ' + Buffer.from(`${process.env.ADMIN_USER || 'admin'}:${process.env.ADMIN_PASSWORD}`).toString('base64');

const drift = { 1: 0, 2: 0, 3: 0 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function kirim() {
  const d = new Date(), s = Math.sin(((d.getHours() + d.getMinutes() / 60 - 7) / 24) * 2 * Math.PI);
  for (const b of [1, 2, 3]) {
    drift[b] = clamp(drift[b] + (Math.random() - 0.5) * 0.3, -1, 1);
    const temperature = +(26 + 3.5 * s - (b - 1) * 0.5 + drift[b]).toFixed(1);
    const humidity = Math.round(clamp(70 - 6 * s + drift[b] * 2 + (Math.random() - 0.5) * 2, 30, 95));
    try {
      const r = await fetch(API + '/api/readings', { method: 'POST', headers, body: JSON.stringify({ barn_id: b, temperature, humidity }) });
      if (!r.ok) { console.log(`Kandang ${b}: ditolak server (HTTP ${r.status}). Cek ADMIN_USER/ADMIN_PASSWORD.`); continue; }
      console.log(`${d.toLocaleTimeString('id-ID')} Kandang ${b}: ${temperature}°C, ${humidity}% RH -> THI ${(await r.json()).thi}`);
    } catch (e) { console.log('Gagal mengirim (server belum jalan?):', e.message); }
  }
}

console.log(`Simulator sensor -> ${API} setiap ${EVERY / 1000} detik (Ctrl+C untuk berhenti)`);
kirim(); setInterval(kirim, EVERY);
