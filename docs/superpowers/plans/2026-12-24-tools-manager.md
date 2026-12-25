# Tools Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi desktop Windows (.exe) "Tools Manager" untuk member kelas — satu jendela (sidebar + tab) berisi web app & launcher desktop app — dikunci lisensi 1 key = 1 device, plus panel admin web untuk generator lisensi.

**Architecture:** Monorepo dua paket. `server/` = Node + Fastify + TypeScript, API lisensi (Ed25519-signed) + panel admin React (Vite) yang diserve sebagai static. `desktop/` = Electron + React + TypeScript, WebContentsView dengan `partition` per sesi, launcher `.exe`, cek lisensi tiap 5 menit. Database Supabase (Postgres) diakses lewat `postgres.js`.

**Tech Stack:** Node 20 LTS, TypeScript 5, Fastify 5, `postgres.js`, `bcrypt`, `jose`, React 18, Vite 6, Electron (stable terbaru), electron-builder (NSIS). Test runner: `node --test` via `tsx --test`.

**Spec:** [2026-12-24-tools-manager-design.md](../specs/2026-12-24-tools-manager-design.md)

## Global Constraints

- Working dir project: `C:\Users\yatno\tools-manager` (bukan `System32`). Semua path di bawah relatif terhadap root ini.
- Copy UI bahasa Indonesia.
- Durasi lisensi valid hanya `1..30` hari. Masa aktif di luar itu ditolak.
- 1 key = 1 device (diikat `sha256(machineGuid + salt)`). Sisa masa aktif tidak pernah reset oleh reset-device/cabut-aktifkan.
- Cek lisensi: saat buka + tiap `5` menit. Offline tolerance `15` menit (jam monotonic, bukan jam dinding).
- Tidak ada rahasia di .exe: private key Ed25519 hanya di server; exe bawa public key (`kid → publicKey`).
- Respons server ditandatangani Ed25519; client verifikasi signature + `notAfter`.
- Password admin di-hash bcrypt; rate limit login & aktivasi.
- Commit message diakhiri `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- `.env` tidak pernah di-commit.

## Review Focus

1. **Device di-reset saat app jalan** → cek berkala harus balikin `device_mismatch` dan app terkunci. Test: `decideCheck` setelah `device_hash` beda → `device_mismatch`. (Task 4)
2. **Jam dimundurkan** → tidak menambah jendela offline. Test: `verifyStatus` dengan `now` monotonic tetap tolak signature yang `notAfter`-nya lewat. (Task 3)
3. **Dua device aktifkan key sama serentak** → tepat satu menang (transaksi/unique), yang lain `device_mismatch`. Test: `decideActivation` untuk key sudah-bound dengan device lain. (Task 4)
4. **Durasi di luar 1–30** → ditolak di generate & extend. Test: `isValidDuration(0)`, `isValidDuration(31)` → `false`. (Task 2)
5. **Key pakai huruf ambigu** → format base32 tanpa `0/O/1/l/I`. Test: `generateKey` charset & pola `TM-XXXXX-XXXXX-XXXXX`. (Task 2)

---

## File Structure

```
tools-manager/
├── .gitignore
├── README.md
├── server/
│   ├── package.json  tsconfig.json  .env.example
│   ├── scripts/generate-keys.mjs   # cetak keypair Ed25519
│   ├── scripts/migrate.mjs         # apply migrations/*.sql
│   ├── migrations/001_init.sql
│   ├── src/
│   │   ├── index.ts                # Fastify entry: routes + panel static
│   │   ├── config.ts               # baca env, validate
│   │   ├── db.ts                   # postgres.js client
│   │   ├── domain/license.ts       # pure: state machine, key, durasi, expiry
│   │   ├── lib/sign.ts             # Ed25519 sign/verify + generateKeyPair
│   │   ├── lib/ratelimit.ts        # in-memory sliding window
│   │   ├── services/activation.ts  # activate/check (pure decide + persist)
│   │   ├── services/licenses.ts    # admin CRUD + CSV
│   │   ├── auth/admin.ts           # bcrypt + JWT + seed admin
│   │   └── routes/{admin,activate,licenses}.ts
│   └── panel/                      # Vite React TS (dibuild → server/panel/dist)
│       ├── package.json  vite.config.ts  index.html
│       └── src/{main.tsx,App.tsx,api.ts}
│           ├── pages/{Login,Dashboard}.tsx
│           └── components/{LicenseTable,GenerateDialog,ConfirmDialog}.tsx
├── desktop/
│   ├── package.json  tsconfig.json  electron-builder.yml
│   ├── vite.config.ts  index.html
│   └── src/
│       ├── main/{index,deviceId,licenseClient,tabs,launcher,store}.ts
│       ├── preload/index.ts          # contextBridge
│       ├── shared/{config.ts,types.ts}
│       └── renderer/{main.tsx,App.tsx}
│           ├── screens/{LoginScreen,Workspace,LockOverlay}.tsx
│           └── components/{Sidebar,TabBar,ToolDialog}.tsx
└── docs/superpowers/{specs,plans}/
```

---

## API Contract (diproduksi Task 6, dikonsumsi panel & desktop)

Semua JSON. Admin pakai cookie `httpOnly` `admin_token`.

- `POST /api/admin/login` `{username,password}` → 200 `{ok:true}` / 401
- `POST /api/admin/logout` → 200
- `GET  /api/admin/me` → `{username}`
- `POST /api/admin/licenses` `{memberName?, count, durationDays}` → `{keys: string[]}`
- `GET  /api/admin/licenses?search=&status=&page=&pageSize=` → `{rows, total}`
- `POST /api/admin/licenses/:id/extend` `{days}` → 200
- `POST /api/admin/licenses/:id/reset-device` → 200
- `POST /api/admin/licenses/:id/revoke` → 200
- `POST /api/admin/licenses/:id/activate` → 200
- `DELETE /api/admin/licenses/:id` → 200
- `GET  /api/admin/licenses/export.csv` → text/csv
- `POST /api/activate` `{licenseKey, deviceHash}` → `SignedStatus`
- `POST /api/check` `{licenseKey, deviceHash}` → `SignedStatus`

`SignedStatus`:
```ts
{
  key: string;
  status: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch';
  deviceBound: boolean;
  expiresAt: string | null;   // ISO; null kalau tidak aktif
  issuedAt: string;           // ISO, waktu server
  notAfter: string;           // ISO = issuedAt + 15 menit
  signature: string;          // base64 Ed25519 atas canonical payload
  kid: string;                // 'default'
}
```

---

## Task 1: Monorepo scaffold + git init

**Files:**
- Create: `.gitignore`, `server/package.json`, `server/tsconfig.json`, `server/.env.example`, `server/migrations/001_init.sql`, `server/scripts/migrate.mjs`

**Interfaces:**
- Produces: repo git terinisialisasi; `npm run test`, `npm run dev`, `npm run migrate` di `server/`.

- [ ] **Step 1: Init git + .gitignore**

Run: `cd C:/Users/yatno/tools-manager && git init && git checkout -b main`
Create `.gitignore`: `node_modules/`, `dist/`, `.env`, `*.local`, `out/`, `release/`.

- [ ] **Step 2: Buat `server/package.json`**

Deps: `fastify`, `postgres`, `bcrypt`, `jose`, `@fastify/cookie`, `@fastify/static`, `dotenv`. DevDeps: `typescript`, `tsx`, `@types/node`, `@types/bcrypt`. Scripts: `"dev": "tsx watch src/index.ts"`, `"build": "tsc"`, `"start": "node dist/index.js"`, `"test": "tsx --test src/**/*.test.ts"`, `"migrate": "node scripts/migrate.mjs"`.

- [ ] **Step 3: Buat `server/tsconfig.json`**

`module: NodeNext`, `moduleResolution: NodeNext`, `target: ES2022`, `strict: true`, `outDir: dist`, `rootDir: src`.

- [ ] **Step 4: Tulis `server/migrations/001_init.sql`**

Skema persis dari spec:
```sql
create table if not exists admins (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists licenses (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  member_name text not null default '',
  duration_days int not null check (duration_days between 1 and 30),
  status text not null default 'unused' check (status in ('unused','active','expired','revoked')),
  device_hash text,
  activated_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists device_bindings (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references licenses(id) on delete cascade,
  device_hash text not null,
  bound_at timestamptz not null default now(),
  unbound_at timestamptz
);
```

- [ ] **Step 5: Tulis `server/scripts/migrate.mjs`** — baca `DATABASE_URL`, eksekusi file di `migrations/` berurutan dengan `postgres`.

- [ ] **Step 6: Tulis `server/.env.example`**

```env
DATABASE_URL=postgresql://...
PORT=3000
ADMIN_USERNAME=admin
ADMIN_PASSWORD=changeme
ED25519_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----
ED25519_KID=default
PUBLIC_ORIGIN=http://localhost:3000
```

- [ ] **Step 7: Install & smoke test**

Run: `cd server && npm install && npm run build` (harus lulus tanpa error setelah ada file src minimal placeholder).

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: scaffold monorepo + server + schema

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 2: Domain lisensi (pure)

**Files:**
- Create: `server/src/domain/license.ts`
- Test: `server/src/domain/license.test.ts`

**Interfaces:**
- Produces (dipakai Task 4, 6):
```ts
export type LicenseStatus = 'unused' | 'active' | 'expired' | 'revoked';
export function generateKey(): string;
export function isValidKey(key: string): boolean;
export function isValidDuration(days: number): boolean;
export function computeExpiry(activatedAt: Date, durationDays: number): Date;
export function effectiveStatus(status: LicenseStatus, expiresAt: Date | null, now: Date): LicenseStatus;
export function extendExpiry(expiresAt: Date | null, days: number, now: Date): Date;
```

- [ ] **Step 1: Tulis test gagal**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKey, isValidKey, isValidDuration, computeExpiry, effectiveStatus, extendExpiry } from './license.js';

test('generateKey: pola TM-XXXXX-XXXXX-XXXXX dan tanpa char ambigu', () => {
  const k = generateKey();
  assert.match(k, /^TM-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.ok(!/[01LOI]/.test(k));
});
test('isValidDuration: hanya 1..30', () => {
  assert.equal(isValidDuration(0), false);
  assert.equal(isValidDuration(1), true);
  assert.equal(isValidDuration(30), true);
  assert.equal(isValidDuration(31), false);
  assert.equal(isValidDuration(2.5), false);
});
test('computeExpiry: menambah hari penuh', () => {
  const start = new Date('2026-12-24T10:00:00Z');
  assert.equal(computeExpiry(start, 3).toISOString(), '2026-12-27T10:00:00.000Z');
});
test('effectiveStatus: active yang lewat waktu jadi expired', () => {
  const now = new Date('2026-12-30T00:00:00Z');
  assert.equal(effectiveStatus('active', new Date('2026-12-25T00:00:00Z'), now), 'expired');
  assert.equal(effectiveStatus('active', new Date('2027-01-01T00:00:00Z'), now), 'active');
});
test('extendExpiry: active stack di atas expires_at; expired mulai dari now', () => {
  const now = new Date('2026-12-24T00:00:00Z');
  assert.equal(extendExpiry(new Date('2026-12-30T00:00:00Z'), 5, now).toISOString(), '2027-01-04T00:00:00.000Z');
  assert.equal(extendExpiry(new Date('2026-12-20T00:00:00Z'), 5, now).toISOString(), '2026-12-29T00:00:00.000Z');
});
```

- [ ] **Step 2: Run test, pastikan gagal**

Run: `cd server && npm test` — Expected: FAIL (module tidak ada).

- [ ] **Step 3: Implement `license.ts`**

`generateKey`: `crypto.randomBytes(9)` → base32 (alphabet `A-Z2-9`, tanpa `0/1/O/L/I`) → 15 char → format 3×5. `extendExpiry`: kalau `expiresAt > now` → `expiresAt + days`, kalau tidak → `now + days`.

- [ ] **Step 4: Run test, pastikan lulus**

Run: `cd server && npm test` — Expected: PASS (5 test).

- [ ] **Step 5: Commit**

```bash
git add server/src/domain && git commit -m "feat: license domain (key gen, durasi, expiry)

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 3: Ed25519 sign/verify + keygen

**Files:**
- Create: `server/src/lib/sign.ts`, `server/scripts/generate-keys.mjs`
- Test: `server/src/lib/sign.test.ts`

**Interfaces:**
- Produces (dipakai Task 6; bentuk `SignedStatus` dipakai desktop):
```ts
export type SignedStatus = {
  key: string;
  status: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch';
  deviceBound: boolean;
  expiresAt: string | null;
  issuedAt: string;
  notAfter: string;
  signature: string;
  kid: string;
};
export function generateKeyPair(): { publicKeyPem: string; privateKeyPem: string };
export function signStatus(payload: Omit<SignedStatus, 'signature' | 'kid'>, privateKeyPem: string, kid: string): SignedStatus;
export function verifyStatus(s: SignedStatus, publicKeys: Record<string, string>, now: Date): boolean;
```

- [ ] **Step 1: Tulis test gagal**

```ts
import { generateKeyPair, signStatus, verifyStatus, SignedStatus } from './sign.js';

const { publicKeyPem, privateKeyPem } = generateKeyPair();
const base = { key: 'TM-AAAAA-AAAAA-AAAAA', status: 'ok', deviceBound: true, expiresAt: '2026-12-30T00:00:00.000Z', issuedAt: '2026-12-24T10:00:00.000Z', notAfter: '2026-12-24T10:15:00.000Z' } as const;

test('verifyStatus: signature valid + dalam jendela', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { default: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), true);
});
test('verifyStatus: tolak signature dipalsukan', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  const tampered = { ...s, status: 'ok', expiresAt: '2027-01-01T00:00:00.000Z' } as SignedStatus;
  assert.equal(verifyStatus(tampered, { default: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), false);
});
test('verifyStatus: tolak lewat notAfter', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { default: publicKeyPem }, new Date('2026-12-24T10:16:00.000Z')), false);
});
test('verifyStatus: tolak kid tidak dikenal', () => {
  const s = signStatus(base, privateKeyPem, 'default');
  assert.equal(verifyStatus(s, { other: publicKeyPem }, new Date('2026-12-24T10:10:00.000Z')), false);
});
```

- [ ] **Step 2: Run test, pastikan gagal**

Run: `cd server && npm test` — Expected: FAIL.

- [ ] **Step 3: Implement `sign.ts`**

`signStatus`: serialize canonical payload (urutan field tetap, `JSON.stringify` atas object dengan key terurut) → `crypto.sign(null, buf, privateKeyPem)` algorithm `ed25519` → base64. `verifyStatus`: `crypto.verify` dengan public key dari `publicKeys[kid]`, lalu cek `now <= notAfter`. `generateKeyPair`: `crypto.generateKeyPairSync('ed25519')` → PEM.

- [ ] **Step 4: Tulis `scripts/generate-keys.mjs`** — generate keypair, print `PUBLIC_KEY` (untuk exe) dan `PRIVATE_KEY` (untuk env), jelas mana yang backup.

- [ ] **Step 5: Run test, pastikan lulus**

Run: `cd server && npm test` — Expected: PASS (4 test tambahan).

- [ ] **Step 6: Commit**

```bash
git add server/src/lib server/scripts && git commit -m "feat: ed25519 sign/verify + keygen

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 4: Activation service (bind + check)

**Files:**
- Create: `server/src/services/activation.ts`
- Test: `server/src/services/activation.test.ts`

**Interfaces:**
- Consumes: `generateKey`, `effectiveStatus`, `computeExpiry` (Task 2); `signStatus` (Task 3).
- Produces (dipakai Task 6):
```ts
type ActivationDecision =
  | { outcome: 'bind'; activatedAt: Date; expiresAt: Date }
  | { outcome: 'ok' | 'expired' | 'revoked' | 'invalid' | 'device_mismatch' };
export function decideActivation(
  lic: { status: LicenseStatus; deviceHash: string | null; expiresAt: Date | null; durationDays: number },
  deviceHash: string, now: Date,
): ActivationDecision;
export function decideCheck(
  lic: { status: LicenseStatus; deviceHash: string | null; expiresAt: Date | null },
  deviceHash: string, now: Date,
): ActivationDecision;
export async function activate(input: { licenseKey: string; deviceHash: string }): Promise<SignedStatus>;
export async function check(input: { licenseKey: string; deviceHash: string }): Promise<SignedStatus>;
```

- [ ] **Step 1: Tulis test gagal (decide saja, tanpa DB)**

```ts
import { decideActivation, decideCheck } from './activation.js';

const now = new Date('2026-12-24T10:00:00Z');
test('decideActivation: unused → bind', () => {
  const d = decideActivation({ status: 'unused', deviceHash: null, expiresAt: null, durationDays: 7 }, 'h1', now);
  assert.equal(d.outcome, 'bind');
  if (d.outcome === 'bind') assert.equal(d.expiresAt.toISOString(), '2026-12-31T10:00:00.000Z');
});
test('decideActivation: active + device sama → ok', () => {
  const d = decideActivation({ status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 }, 'h1', now);
  assert.equal(d.outcome, 'ok');
});
test('decideActivation: active + device beda → device_mismatch', () => {
  const d = decideActivation({ status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 }, 'h2', now);
  assert.equal(d.outcome, 'device_mismatch');
});
test('decideActivation: active + device kosong (di-reset) → bind ulang, sisa waktu tetap', () => {
  const d = decideActivation({ status: 'active', deviceHash: null, expiresAt: new Date('2026-12-30T00:00:00Z'), durationDays: 7 }, 'h2', now);
  assert.equal(d.outcome, 'bind');
  if (d.outcome === 'bind') assert.equal(d.expiresAt.toISOString(), '2026-12-30T00:00:00.000Z');
});
test('decideActivation: revoked → revoked', () => {
  const d = decideActivation({ status: 'revoked', deviceHash: null, expiresAt: null, durationDays: 7 }, 'h1', now);
  assert.equal(d.outcome, 'revoked');
});
test('decideCheck: device beda setelah reset → device_mismatch', () => {
  const d = decideCheck({ status: 'active', deviceHash: 'h1', expiresAt: new Date('2026-12-30T00:00:00Z') }, 'h2', now);
  assert.equal(d.outcome, 'device_mismatch');
});
```

- [ ] **Step 2: Run test, pastikan gagal**

Run: `cd server && npm test` — Expected: FAIL.

- [ ] **Step 3: Implement `decideActivation`/`decideCheck`** (pure, sesuai state machine spec).

`activate`/`check`: baca license via `db.ts`, panggil `decide*`, bila `bind` → update `device_hash`, `status`, `activated_at`, `expires_at` + insert `device_bindings` dalam transaksi `postgres.js` (`sql.begin`). Lalu susun + `signStatus`.

- [ ] **Step 4: Run test, pastikan lulus**

Run: `cd server && npm test` — Expected: PASS (6 test tambahan).

- [ ] **Step 5: Commit**

```bash
git add server/src/services/activation.ts server/src/services/activation.test.ts && git commit -m "feat: activation + device binding logic

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 5: Admin auth + rate limit

**Files:**
- Create: `server/src/auth/admin.ts`, `server/src/lib/ratelimit.ts`
- Test: `server/src/lib/ratelimit.test.ts`

**Interfaces:**
- Produces (dipakai Task 6):
```ts
// auth/admin.ts
export function hashPassword(pw: string): Promise<string>;
export function verifyPassword(pw: string, hash: string): Promise<boolean>;
export function signAdminToken(id: string): Promise<string>;
export function verifyAdminToken(token: string): Promise<{ id: string } | null>;
export async function ensureSeedAdmin(): Promise<void>;
// lib/ratelimit.ts
export function createRateLimiter(limit: number, windowMs: number): (key: string) => boolean;
```

- [ ] **Step 1: Tulis test gagal (ratelimit)**

```ts
test('createRateLimiter: tolak setelah limit dalam window', () => {
  const lim = createRateLimiter(3, 60_000);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), true);
  assert.equal(lim('ip1'), false);
  assert.equal(lim('ip2'), true);
});
```

- [ ] **Step 2: Run test, pastikan gagal** — `cd server && npm test`.

- [ ] **Step 3: Implement `ratelimit.ts`** (Map + antrian timestamp sliding window) dan `auth/admin.ts`.

`ensureSeedAdmin`: kalau tabel `admins` kosong, insert `ADMIN_USERNAME` + `hashPassword(ADMIN_PASSWORD)`. JWT pakai `jose` HS256 dengan secret dari env `JWT_SECRET` (tambah ke `.env.example`).

- [ ] **Step 4: Run test, pastikan lulus** — Expected: PASS (ratelimit).

- [ ] **Step 5: Commit**

```bash
git add server/src/auth server/src/lib/ratelimit.ts server/src/lib/ratelimit.test.ts server/.env.example && git commit -m "feat: admin auth + rate limit

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 6: Fastify routes + server entry + CSV

**Files:**
- Create: `server/src/routes/admin.ts`, `server/src/routes/activate.ts`, `server/src/routes/licenses.ts`, `server/src/services/licenses.ts`, `server/src/config.ts`, `server/src/db.ts`, `server/src/index.ts`

**Interfaces:**
- Consumes: semua di atas.
- Produces: API contract di atas. `services/licenses.ts`:
```ts
export async function generateLicenses(p: { memberName?: string; count: number; durationDays: number }): Promise<{ key: string }[]>;
export async function listLicenses(q: { search?: string; status?: LicenseStatus; page: number; pageSize: number }): Promise<{ rows: any[]; total: number }>;
export async function extendLicense(id: string, days: number): Promise<void>;
export async function resetDevice(id: string): Promise<void>;
export async function revokeLicense(id: string): Promise<void>;
export async function activateLicense(id: string): Promise<void>;
export async function deleteLicense(id: string): Promise<void>;
export async function exportCsv(): Promise<string>;
```

- [ ] **Step 1: Implement `config.ts`** — baca + validasi env; `db.ts` — `postgres(DATABASE_URL)`.

- [ ] **Step 2: Implement `services/licenses.ts`** — CRUD di atas tabel `licenses`; `extendLicense` pakai `extendExpiry` + validasi `isValidDuration(days)` (tolak di luar 1–30); `resetDevice` set `device_hash = NULL` + `unbound_at` di `device_bindings`, `expires_at` tidak diubah.

- [ ] **Step 3: Implement `routes/admin.ts`** — login/logout/me dengan cookie + rate limiter login; guard middleware `verifyAdminToken`.

- [ ] **Step 4: Implement `routes/activate.ts`** — `POST /api/activate` & `/api/check` memanggil `activation.ts`, rate limiter aktivasi per key.

- [ ] **Step 5: Implement `routes/licenses.ts`** — generate/list/extend/reset/revoke/activate/delete/export.csv.

- [ ] **Step 6: Implement `index.ts`** — Fastify, daftarkan routes, serve `server/panel/dist` (static) di `/`, `ensureSeedAdmin()` saat start, listen `PORT`.

- [ ] **Step 7: Smoke test manual**

Run: `cd server && npm run migrate && npm run dev`, lalu `curl -X POST localhost:3000/api/activate -H 'content-type: application/json' -d '{"licenseKey":"TM-AAAAA-AAAAA-AAAAA","deviceHash":"test"}'` → 200 JSON `SignedStatus` dengan `status:"invalid"`.

- [ ] **Step 8: Commit**

```bash
git add server/src && git commit -m "feat: fastify api (admin, activate, licenses, csv)

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 7: Panel admin scaffold + login

**Files:**
- Create: `server/panel/package.json`, `server/panel/vite.config.ts`, `server/panel/index.html`, `server/panel/src/main.tsx`, `server/panel/src/App.tsx`, `server/panel/src/api.ts`, `server/panel/src/pages/Login.tsx`, `server/panel/src/pages/Dashboard.tsx`

**Interfaces:**
- Consumes: API contract (Task 6).
- Produces: `api.ts`:
```ts
export const api = {
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  me(): Promise<{ username: string }>;
  listLicenses(q: { search?: string; status?: string; page: number }): Promise<{ rows: LicenseRow[]; total: number }>;
  generate(p: { memberName?: string; count: number; durationDays: number }): Promise<{ keys: string[] }>;
  extend(id: string, days: number): Promise<void>;
  resetDevice(id: string): Promise<void>;
  revoke(id: string): Promise<void>;
  activate(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  exportCsv(): Promise<Blob>;
};
export interface LicenseRow { id: string; key: string; memberName: string; durationDays: number; status: string; deviceHash: string | null; activatedAt: string | null; expiresAt: string | null; remainingDays: number | null; }
```

- [ ] **Step 1: Scaffold Vite React TS** (React 18, Vite 6) di `server/panel`; `vite.config.ts` build ke `server/panel/dist`, dev proxy `/api` → `localhost:3000`.

- [ ] **Step 2: Implement `api.ts`** (fetch, `credentials: 'include'`).

- [ ] **Step 3: Implement `Login.tsx`** — form username/password, error saat 401, redirect ke Dashboard saat sukses. Copy bahasa Indonesia.

- [ ] **Step 4: Implement `App.tsx` + `Dashboard.tsx`** — cek `me()`; kalau 401 → Login, kalau tidak → Dashboard (placeholder tabel kosong).

- [ ] **Step 5: Smoke test manual** — `npm run dev` di `server/panel`, login gagal/sukses.

- [ ] **Step 6: Commit**

```bash
git add server/panel && git commit -m "feat: panel admin scaffold + login

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 8: Panel tabel + aksi

**Files:**
- Create: `server/panel/src/components/LicenseTable.tsx`, `server/panel/src/components/ConfirmDialog.tsx`

**Interfaces:**
- Consumes: `api` (Task 7).
- Produces: `LicenseTable` dengan props `{ rows, onRefresh }`.

- [ ] **Step 1: Implement `LicenseTable.tsx`** — kolom: key, nama member, status (badge warna: belum aktif/aktif/kedaluwarsa/dicabut), device (hash pendek), tanggal aktivasi, tanggal habis, sisa hari. Tombol aksi per baris: salin key, perpanjang, reset device, cabut/aktifkan (toggle), hapus.

- [ ] **Step 2: Implement `ConfirmDialog.tsx`** — dialog konfirmasi untuk reset device & hapus.

- [ ] **Step 3: Wire di `Dashboard.tsx`** — `listLicenses` + pencarian (search), filter status, pagination; panggil `api.extend/resetDevice/revoke/activate/remove` + refresh.

- [ ] **Step 4: Smoke test manual** — generate 1 key via curl dulu, verifikasi muncul di tabel + aksi jalan.

- [ ] **Step 5: Commit**

```bash
git add server/panel/src && git commit -m "feat: panel tabel lisensi + aksi

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 9: Panel generate (satuan/massal) + CSV + serve static

**Files:**
- Create: `server/panel/src/components/GenerateDialog.tsx`
- Modify: `server/panel/src/pages/Dashboard.tsx`

**Interfaces:**
- Consumes: `api` (Task 7).

- [ ] **Step 1: Implement `GenerateDialog.tsx`** — input nama member, jumlah (satuan/massal), durasi (1–30, default 7), tampilkan daftar key hasil + tombol salin semua.

- [ ] **Step 2: Wire generate + export CSV di `Dashboard.tsx`** (download `api.exportCsv()` sebagai `lisensi.csv`).

- [ ] **Step 3: Build panel & pastikan diserve server**

Run: `cd server/panel && npm run build && cd .. && npm run dev` — buka `localhost:3000/` → panel tampil.

- [ ] **Step 4: Commit**

```bash
git add server/panel && git commit -m "feat: panel generate massal + csv export

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 10: Desktop scaffold + window + preload

**Files:**
- Create: `desktop/package.json`, `desktop/tsconfig.json`, `desktop/vite.config.ts`, `desktop/index.html`, `desktop/src/main/index.ts`, `desktop/src/preload/index.ts`, `desktop/src/shared/config.ts`, `desktop/src/shared/types.ts`, `desktop/src/renderer/main.tsx`, `desktop/src/renderer/App.tsx`

**Interfaces:**
- Consumes: `SignedStatus` (bentuk dari Task 3).
- Produces (dipakai Task 11–15): `desktop/src/shared/config.ts`:
```ts
export const SERVER_URL = 'https://YOUR-SERVER';
export const PUBLIC_KEYS: Record<string, string> = { default: '-----BEGIN PUBLIC KEY-----...' };
export const SALT = 'tools-manager-v1';
export const CHECK_INTERVAL_MS = 5 * 60 * 1000;
export const OFFLINE_TOLERANCE_MS = 15 * 60 * 1000;
```

- [ ] **Step 1: Scaffold Electron + React + TS + Vite** (electron-vite atau manual main/renderer split). Deps: `electron`, `electron-store`, `react`, `react-dom`; devDeps: `vite`, `typescript`, `@vitejs/plugin-react`.

- [ ] **Step 2: Implement `main/index.ts`** — `BrowserWindow` utama; load renderer dev server / file build; `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.

- [ ] **Step 3: Implement `preload/index.ts`** — `contextBridge.exposeInMainWorld('api', {...})` kosong dulu (diisi task berikut).

- [ ] **Step 4: Smoke test** — `npm run dev` di `desktop/` → jendela Electron terbuka, renderer React tampil.

- [ ] **Step 5: Commit**

```bash
git add desktop && git commit -m "feat: desktop scaffold + window + preload

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 11: Device ID + license client (verify + monotonic)

**Files:**
- Create: `desktop/src/main/deviceId.ts`, `desktop/src/main/licenseClient.ts`
- Test: `desktop/src/main/licenseClient.test.ts`

**Interfaces:**
- Consumes: `SERVER_URL`, `PUBLIC_KEYS`, `OFFLINE_TOLERANCE_MS` (Task 10).
- Produces (dipakai Task 12):
```ts
export function getDeviceId(): string;   // sha256(machineGuid + SALT), lowercase hex
export async function activate(key: string, deviceId: string): Promise<SignedStatus>;
export async function check(key: string, deviceId: string): Promise<SignedStatus>;
export function isValidNow(s: SignedStatus, publicKeys: Record<string, string>, monotonicMs: number): boolean;
```

- [ ] **Step 1: Tulis test gagal (isValidNow pure)**

```ts
import { generateKeyPairSync, sign } from 'node:crypto';
import { isValidNow } from './licenseClient.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const pub = { default: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
const issued = new Date('2026-12-24T10:00:00Z').getTime();
const payload = { key: 'TM-AAAAA-AAAAA-AAAAA', status: 'ok', deviceBound: true, expiresAt: null, issuedAt: new Date(issued).toISOString(), notAfter: new Date(issued + 15*60_000).toISOString() };
const canonical = JSON.stringify(Object.fromEntries(Object.entries(payload).sort()));
const signature = sign(null, Buffer.from(canonical), privateKey).toString('base64');
const s = { ...payload, signature, kid: 'default' };

test('isValidNow: ok dalam 15 menit monotonic', () => {
  assert.equal(isValidNow(s, pub, issued + 10*60_000), true);
});
test('isValidNow: tolak walau jam dinding dimundurkan (monotonic tetap maju)', () => {
  assert.equal(isValidNow(s, pub, issued + 16*60_000), false); // > notAfter
});
test('isValidNow: tolak signature dipalsukan', () => {
  assert.equal(isValidNow({ ...s, expiresAt: '2027-01-01T00:00:00.000Z' }, pub, issued + 10*60_000), false);
});
```

- [ ] **Step 2: Run test, pastikan gagal** — `cd desktop && npm test`.

- [ ] **Step 3: Implement `deviceId.ts`** — baca `MachineGuid` via `reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid` (execSync), parse, `sha256(guid + SALT)`.

- [ ] **Step 4: Implement `licenseClient.ts`** — fetch `POST {SERVER_URL}/api/activate|check`; `isValidNow`: `crypto.verify` Ed25519 dengan `PUBLIC_KEYS[s.kid]`, lalu `monotonicMs <= parse(notAfter)` (bandingkan dengan nilai monotonic yang disimpan di main process, bukan `Date.now()`).

- [ ] **Step 5: Run test, pastikan lulus** — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add desktop/src/main/deviceId.ts desktop/src/main/licenseClient.ts desktop/src/main/licenseClient.test.ts && git commit -m "feat: device id + license client (verify + monotonic)

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 12: Login + license loop + lock overlay

**Files:**
- Create: `desktop/src/main/store.ts`, `desktop/src/renderer/screens/LoginScreen.tsx`, `desktop/src/renderer/screens/Workspace.tsx`, `desktop/src/renderer/screens/LockOverlay.tsx`

**Interfaces:**
- Consumes: `licenseClient` (Task 11); `api` di preload (Task 10).
- Produces: `store.ts`:
```ts
export function setLicenseKey(key: string): void;
export function getLicenseKey(): string | null;
export function clearLicenseKey(): void;
```
Preload `api` (window.api): `activateKey`, `startLicenseLoop`, `onLicenseState(cb)`, `getKey`, `saveKey`, `clearKey`.

- [ ] **Step 1: Implement `store.ts`** — electron-store: license key + tools list (tools di Task 13).

- [ ] **Step 2: Implement license loop di main** — saat key tersimpan: `check` sekali + `setInterval` tiap `5` menit; simpan monotonic start; `isValidNow` menentukan `ok`/`locked`; emit `license-state` ke renderer via IPC.

- [ ] **Step 3: Implement `LoginScreen.tsx`** — input key, panggil `activateKey`, simpan key bila valid; pesan error jelas per status (`invalid`/`expired`/`revoked`/`device_mismatch`).

- [ ] **Step 4: Implement `LockOverlay.tsx`** — full-screen overlay: alasan (kedaluwarsa/dicabut/offline/device di-reset) + tombol "Aktifkan ulang". Tab tetap hidup di bawah.

- [ ] **Step 5: Implement `Workspace.tsx`** — routing sederhana: belum ada key → Login; `license-state !== ok` → LockOverlay; ok → UI utama (placeholder).

- [ ] **Step 6: Smoke test manual** — key valid → masuk; ubah status di panel jadi revoked → dalam ≤5 menit overlay muncul.

- [ ] **Step 7: Commit**

```bash
git add desktop/src && git commit -m "feat: login + license loop + lock overlay

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 13: Tools CRUD lokal + sidebar

**Files:**
- Create: `desktop/src/renderer/components/Sidebar.tsx`, `desktop/src/renderer/components/ToolDialog.tsx`
- Modify: `desktop/src/main/store.ts`

**Interfaces:**
- Consumes: `store.ts` (Task 12).
- Produces: `store.ts` tambahan:
```ts
export interface AppEntry { id: string; name: string; kind: 'web' | 'desktop'; url?: string; exePath?: string; icon?: string; category?: string; }
export function listApps(): AppEntry[];
export function upsertApp(entry: AppEntry): void;
export function deleteApp(id: string): void;
```

- [ ] **Step 1: Extend `store.ts`** — simpan array `apps` di electron-store.

- [ ] **Step 2: Implement `ToolDialog.tsx`** — form tambah/edit tool: nama, jenis (web/desktop), URL/`exePath`, kategori, ikon.

- [ ] **Step 3: Implement `Sidebar.tsx`** — daftar tool, kelompokkan per kategori, pencarian, tombol tambah/edit/hapus; klik web → buka tab (Task 14), klik desktop → launch (Task 15).

- [ ] **Step 4: Smoke test manual** — tambah tool web + desktop, muncul di sidebar, tersimpan setelah restart.

- [ ] **Step 5: Commit**

```bash
git add desktop/src && git commit -m "feat: tools crud lokal + sidebar

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 14: WebContentsView tabs + partitions + popup/download

**Files:**
- Create: `desktop/src/main/tabs.ts`, `desktop/src/renderer/components/TabBar.tsx`

**Interfaces:**
- Consumes: `AppEntry` (Task 13).
- Produces (dipakai Task 15):
```ts
export function openWebTab(app: AppEntry, profileId?: string): string;
export function focusTab(tabId: string): void;
export function closeTab(tabId: string): void;
export function addProfile(appId: string): string;
```

- [ ] **Step 1: Implement `tabs.ts`** — kelola `WebContentsView` per tab; `partition: persist:app-<appId>-<profileId>` (profil default + profil tambahan = sesi terpisah, multi-akun).

- [ ] **Step 2: Config popup & download** — `setWindowOpenHandler` (popup → tab baru), `will-download` (dialog simpan), izinkan upload (dialog file) — verifikasi popup login/upload/download jalan.

- [ ] **Step 3: "Buka di browser"** — tombol yang `shell.openExternal(url)`.

- [ ] **Step 4: Implement `TabBar.tsx`** — tab strip + tombol "+ Tambah akun" per web app.

- [ ] **Step 5: Smoke test manual** — buka web app, login, buka profil kedua, login akun beda; dua sesi terpisah; pindah tab tidak reload.

- [ ] **Step 6: Commit**

```bash
git add desktop/src && git commit -m "feat: webcontentsview tabs + profiles + popup/download

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 15: Launcher desktop + tab sleep

**Files:**
- Create: `desktop/src/main/launcher.ts`
- Modify: `desktop/src/main/tabs.ts`

**Interfaces:**
- Consumes: `focusTab`, `closeTab` (Task 14).
- Produces:
```ts
export function launchDesktopApp(exePath: string): void;
export function sleepTab(tabId: string): void;  // discard renderer
export function wakeTab(tabId: string): void;   // recreate renderer (sesi persist)
```

- [ ] **Step 1: Implement `launcher.ts`** — `child_process.spawn(exePath, { detached: true })`.

- [ ] **Step 2: Implement sleep/wake di `tabs.ts`** — timer idle (mis. 10 menit) → `sleepTab` (buang renderer); `focusTab` → `wakeTab` (reload, cookies persist → tidak login ulang).

- [ ] **Step 3: Smoke test manual** — launch `.exe` terinstal; biarkan tab idle → RAM turun; fokus lagi → reload tanpa login ulang.

- [ ] **Step 4: Commit**

```bash
git add desktop/src && git commit -m "feat: launcher + tab sleep

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Task 16: Build .exe + docs

**Files:**
- Create: `desktop/electron-builder.yml`, `README.md`

- [ ] **Step 1: Tulis `desktop/electron-builder.yml`** — target NSIS, `appId`, icon, output `release/`, sertakan `extraResources` bila perlu; exclude `node_modules` dev.

- [ ] **Step 2: Tulis `README.md`** — panduan step-by-step: (1) setup Supabase + migrasi, (2) generate keypair + set env, (3) deploy server (Railway/Fly + keep-alive + backup private key), (4) set `SERVER_URL` + `PUBLIC_KEYS` di `desktop/src/shared/config.ts`, (5) `npm run build` → installer `.exe`, (6) alur lisensi (generate → aktivasi → reset/cabut).

- [ ] **Step 3: Build installer**

Run: `cd desktop && npm run build` (electron-builder) — Expected: `release/*.exe` terbentuk.

- [ ] **Step 4: Smoke test akhir (dari spec G)** — key aktif di PC A → coba PC B → ditolak; "Lepas Perangkat" → PC B bisa; expired/dicabut → terkunci; jam mundur → masa tidak bertambah; durasi 0/31 → ditolak.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: electron-builder + docs

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```
