-- Data simulasi 30 hari (per jam) untuk 3 kandang. Dijalankan otomatis jika tabel kosong.
WITH g AS (
  SELECT b.id AS barn_id,
         (EXTRACT(EPOCH FROM now()) * 1000)::bigint - i::bigint * 3600000 AS ts,
         sin((EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Jakarta') - i * interval '1 hour')::float8 - 7) / 24 * 2 * pi()) AS s
  FROM barns b, generate_series(0, 720) AS i
), v AS (
  SELECT barn_id, ts,
         round((26 + 3.5 * s - (barn_id - 1) * 0.5 + (random() - 0.5) * 0.6)::numeric, 1)::float8 AS t,
         round((70 - 6 * s + (random() - 0.5) * 4)::numeric)::float8 AS rh
  FROM g
)
INSERT INTO thi_readings (barn_id, ts, temperature, humidity, thi)
SELECT barn_id, ts, t, rh,
       round(((1.8 * t + 32) - (0.55 - 0.0055 * rh) * (1.8 * t - 26))::numeric, 1)::float8
FROM v;
