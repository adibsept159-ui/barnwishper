require('dotenv').config();
const express = require('express');
const { Pool, types } = require('pg');
const crypto = require('crypto');
const path = require('path');

types.setTypeParser(20, Number); // BIGINT -> number JavaScript
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false, // true jika pakai External URL
});

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS barns (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS thi_readings (
    id BIGSERIAL PRIMARY KEY,
    barn_id INTEGER NOT NULL REFERENCES barns(id),
    ts BIGINT NOT NULL,
    temperature DOUBLE PRECISION NOT NULL CHECK (temperature BETWEEN 0 AND 60),
    humidity DOUBLE PRECISION NOT NULL CHECK (humidity BETWEEN 0 AND 100),
    thi DOUBLE PRECISION NOT NULL
  );

  CREATE INDEX IF NOT EXISTS thi_readings_barn_ts_idx
    ON thi_readings (barn_id, ts DESC);

  CREATE INDEX IF NOT EXISTS thi_readings_ts_idx
    ON thi_readings (ts DESC);

  CREATE TABLE IF NOT EXISTS fans (
    id TEXT PRIMARY KEY,
    barn_id INTEGER NOT NULL UNIQUE REFERENCES barns(id),
    mode TEXT NOT NULL DEFAULT 'otomatis' CHECK (mode IN ('otomatis', 'manual')),
    is_on BOOLEAN NOT NULL DEFAULT FALSE
  );
`;

const SEED_SQL = `
  INSERT INTO barns (id, name)
  VALUES (1, 'Kandang A'), (2, 'Kandang B'), (3, 'Kandang C')
  ON CONFLICT (id) DO NOTHING;

  SELECT setval(
    pg_get_serial_sequence('barns', 'id'),
    COALESCE((SELECT MAX(id) FROM barns), 1)
  );

  INSERT INTO fans (id, barn_id, mode, is_on)
  VALUES
    ('FAN-01', 1, 'otomatis', FALSE),
    ('FAN-02', 2, 'otomatis', FALSE),
    ('FAN-03', 3, 'otomatis', FALSE)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO thi_readings (barn_id, ts, temperature, humidity, thi)
  VALUES
    (1, (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, 25.5, 65, 74.1),
    (2, (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, 27.5, 70, 77.6),
    (3, (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, 30.5, 75, 82.9);
`;

// Rumus THI = (1.8T + 32) - (0.55 - 0.0055 RH) * (1.8T - 26)
const calcTHI = (t, rh) => +((1.8 * t + 32) - (0.55 - 0.0055 * rh) * (1.8 * t - 26)).toFixed(1);

async function initDB() {
  await pool.query(SCHEMA_SQL);
  const { rows } = await pool.query('SELECT 1 FROM thi_readings LIMIT 1');
  if (!rows.length) {
    await pool.query(SEED_SQL);
    console.log('Data simulasi dibuat.');
  }
}

const app = express();
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Kesalahan server' }); });
// Proteksi sederhana (HTTP Basic Auth). Aktif jika ADMIN_PASSWORD diisi di environment.
const sha = v => crypto.createHash('sha256').update(v).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
app.use((req, res, next) => {
  if (!process.env.ADMIN_PASSWORD) return next();
  const [u, ...p] = Buffer.from((req.headers.authorization || '').slice(6), 'base64').toString().split(':');
  if (same(u, process.env.ADMIN_USER || 'admin') && same(p.join(':'), process.env.ADMIN_PASSWORD)) return next();
  res.set('WWW-Authenticate', 'Basic realm="BarnWishper"').status(401).send('Login diperlukan');
});
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Pembacaan terbaru tiap kandang
app.get('/api/latest', wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT DISTINCT ON (b.id) b.id, b.name, t.ts, t.temperature, t.humidity, t.thi
    FROM barns b JOIN thi_readings t ON t.barn_id = b.id ORDER BY b.id, t.ts DESC`);
  res.json(rows);
}));

// Tren THI: ?range=today | 7 | 30
app.get('/api/thi', wrap(async (req, res) => {
  const days = { '7': 7, '30': 30 }[req.query.range];
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const since = days ? Date.now() - days * 86400000 : d.getTime();
  const bucket = days ? 86400000 : 300000;
  const { rows } = await pool.query(`SELECT barn_id, (ts / ${bucket}) * ${bucket} AS t, ROUND(AVG(thi)::numeric, 1)::float8 AS thi
    FROM thi_readings WHERE ts >= $1 GROUP BY barn_id, t ORDER BY t`, [since]);
  res.json(rows);
}));

// Semua pembacaan sensor hari ini, tanpa agregasi
app.get('/api/readings', wrap(async (req, res) => {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const { rows } = await pool.query(`SELECT t.ts, b.id AS barn_id, b.name, t.temperature, t.humidity, t.thi
    FROM thi_readings t JOIN barns b ON b.id = t.barn_id
    WHERE t.ts >= $1 ORDER BY t.ts DESC, b.id`, [d.getTime()]);
  res.json(rows);
}));

// Simpan pembacaan baru dari sensor: { barn_id, temperature, humidity }
app.post('/api/readings', wrap(async (req, res) => {
  const { barn_id, temperature, humidity } = req.body;
  if (![barn_id, temperature, humidity].every(Number.isFinite))
    return res.status(400).json({ error: 'barn_id, temperature, humidity wajib angka' });
  if (temperature < 0 || temperature > 60 || humidity < 0 || humidity > 100)
    return res.status(400).json({ error: 'suhu harus 0-60 C dan kelembapan 0-100 %' });
  if (!(await pool.query('SELECT 1 FROM barns WHERE id = $1', [barn_id])).rowCount)
    return res.status(400).json({ error: 'barn_id tidak dikenal' });
  const thi = calcTHI(temperature, humidity);
  await pool.query('INSERT INTO thi_readings (barn_id, ts, temperature, humidity, thi) VALUES ($1,$2,$3,$4,$5)',
    [barn_id, Date.now(), temperature, humidity, thi]);
  res.status(201).json({ thi });
}));

// Riwayat peringatan: pembacaan THI >= 72 dalam 24 jam terakhir
app.get('/api/alerts', wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT b.name, t.ts, t.thi FROM thi_readings t JOIN barns b ON b.id = t.barn_id
    WHERE t.thi >= 72 AND t.ts >= $1 ORDER BY t.ts DESC LIMIT 20`, [Date.now() - 86400000]);
  res.json(rows);
}));

// Daftar kipas. Mode otomatis: ON jika THI kandang >= 72
app.get('/api/fans', wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT f.id, f.mode, b.name AS barn, l.thi,
    (CASE WHEN f.mode = 'otomatis' THEN l.thi >= 72 ELSE f.is_on END) AS is_on
    FROM fans f JOIN barns b ON b.id = f.barn_id
    JOIN LATERAL (SELECT thi FROM thi_readings WHERE barn_id = f.barn_id ORDER BY ts DESC LIMIT 1) l ON true
    ORDER BY f.id`);
  res.json(rows);
}));

// Ubah mode / status kipas: { mode?, is_on? }
app.post('/api/fans/:id', wrap(async (req, res) => {
  const { mode, is_on } = req.body;
  if (mode && !['otomatis', 'manual'].includes(mode)) return res.status(400).json({ error: 'mode tidak valid' });
  await pool.query('UPDATE fans SET mode = COALESCE($1, mode), is_on = COALESCE($2, is_on) WHERE id = $3',
    [mode ?? null, is_on ?? null, req.params.id]);
  res.json({ ok: true });
}));

initDB().then(() => {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`BarnWishper jalan di http://localhost:${PORT}`));
}).catch(e => { console.error('Gagal terhubung ke PostgreSQL:', e.message); process.exit(1); });
