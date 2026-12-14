-- Database BarnWishper (PostgreSQL)
CREATE TABLE IF NOT EXISTS barns (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS thi_readings (
  id          BIGSERIAL PRIMARY KEY,
  barn_id     INTEGER NOT NULL REFERENCES barns(id),
  ts          BIGINT NOT NULL,            -- waktu pembacaan (epoch milidetik)
  temperature DOUBLE PRECISION NOT NULL,  -- suhu (°C)
  humidity    DOUBLE PRECISION NOT NULL,  -- kelembapan (% RH)
  thi         DOUBLE PRECISION NOT NULL   -- hasil hitung THI
);

CREATE INDEX IF NOT EXISTS idx_thi_barn_ts ON thi_readings (barn_id, ts);

INSERT INTO barns (id, name) VALUES (1,'Kandang A'),(2,'Kandang B'),(3,'Kandang C')
ON CONFLICT (id) DO NOTHING;

-- Kipas / relay per kandang
CREATE TABLE IF NOT EXISTS fans (
  id      TEXT PRIMARY KEY,
  barn_id INTEGER NOT NULL REFERENCES barns(id),
  mode    TEXT NOT NULL DEFAULT 'otomatis',  -- 'otomatis' | 'manual'
  is_on   BOOLEAN NOT NULL DEFAULT FALSE     -- dipakai saat mode manual
);

INSERT INTO fans (id, barn_id) VALUES
  ('FAN-A-01',1),('FAN-A-02',1),('FAN-B-01',2),('FAN-B-02',2),('FAN-C-01',3),('FAN-C-02',3)
ON CONFLICT (id) DO NOTHING;

-- Keamanan (penting di Supabase): tabel di schema public otomatis terbuka lewat Data API Supabase.
-- RLS tanpa policy menutup akses itu. Server kita memakai role postgres sehingga tetap bisa membaca/menulis.
ALTER TABLE barns         ENABLE ROW LEVEL SECURITY;
ALTER TABLE thi_readings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE fans          ENABLE ROW LEVEL SECURITY;
