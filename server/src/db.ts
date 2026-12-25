import postgres from 'postgres';

let _sql: ReturnType<typeof postgres> | null = null;

// Lazy: koneksi dibuat saat pertama dipakai, bukan saat module load —
// supaya unit test domain/service yang murni tidak butuh DATABASE_URL.
export function getSql(): ReturnType<typeof postgres> {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL tidak diset');
    }
    _sql = postgres(url);
  }
  return _sql;
}
