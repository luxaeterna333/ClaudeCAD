/**
 * ClaudeCAD License Server
 *
 * POST /api/activate   — activate key, return signed RSA token
 * POST /api/validate   — re-check an existing token (30-day heartbeat)
 * GET  /api/keys       — list keys (admin: X-Admin-Secret header)
 * POST /api/keys       — create key (admin)
 * DELETE /api/keys/:k  — revoke key (admin)
 *
 * Deploy: Railway, Fly.io, or any Node 20+ host.
 * Env vars: PORT, ADMIN_SECRET, DB_PATH
 *
 * First run: generates keys.json with RSA key pair.
 * Copy publicXml from keys.json into LicenseManager.cs → PublicKeyXml.
 */

import express from 'express'
import forge from 'node-forge'
import Database from 'better-sqlite3'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { createHmac } from 'crypto'

const PORT = process.env.PORT ?? 3456
const ADMIN_SECRET = process.env.ADMIN_SECRET ?? 'change-me-in-production'
const DB_PATH = process.env.DB_PATH ?? './licenses.db'

// ─── Database ────────────────────────────────────────────────
const db = new Database(DB_PATH)
db.exec(`
  CREATE TABLE IF NOT EXISTS license_keys (
    key TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'pro',
    expires_at TEXT NOT NULL,
    activated_at TEXT,
    machine_id TEXT,
    revoked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS activations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL,
    machine_id TEXT NOT NULL,
    ip TEXT,
    activated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`)

// ─── RSA keys ────────────────────────────────────────────────
let privateKey

function loadOrGenerateKeys() {
  if (existsSync('./keys.json')) {
    const keys = JSON.parse(readFileSync('./keys.json', 'utf8'))
    privateKey = forge.pki.privateKeyFromPem(keys.privatePem)
    console.log('[keys] Loaded from keys.json')
    console.log('[keys] Public XML for LicenseManager.cs:')
    console.log(keys.publicXml)
  } else {
    console.log('[keys] Generating RSA 2048 key pair...')
    const kp = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 })
    privateKey = kp.privateKey
    const mod = Buffer.from(
      forge.util.binary.raw.decode(forge.util.hexToBytes(kp.publicKey.n.toString(16)))
    ).toString('base64')
    const publicXml = `<RSAKeyValue><Modulus>${mod}</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>`
    writeFileSync('./keys.json', JSON.stringify({
      privatePem: forge.pki.privateKeyToPem(privateKey),
      publicXml
    }, null, 2))
    console.log('[keys] keys.json written.')
    console.log('[keys] COPY THIS into LicenseManager.cs PublicKeyXml:')
    console.log(publicXml)
  }
}
loadOrGenerateKeys()

// ─── Token helpers ───────────────────────────────────────────
function createToken(key, email, plan, expiresAt) {
  const payload = JSON.stringify({ key, email, plan, expiresAt: expiresAt.toISOString(), issuedAt: new Date().toISOString() })
  const payloadBytes = forge.util.encodeUtf8(payload)
  const md = forge.md.sha256.create()
  md.update(payloadBytes)
  const sig = privateKey.sign(md)
  return Buffer.from(payloadBytes, 'binary').toString('base64') + '.' + Buffer.from(sig, 'binary').toString('base64')
}

// ─── Key generator ────────────────────────────────────────────
function generateKey() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const seg = () => Array.from({ length: 4 }, () => A[Math.floor(Math.random() * 32)]).join('')
  const [s1, s2, s3] = [seg(), seg(), seg()]
  const hmac = createHmac('sha256', 'CCAD').update(s1 + s2 + s3).digest()
  const s4 = Array.from(hmac.slice(0, 4)).map(b => A[b % 32]).join('')
  return `CCAD-${s1}-${s2}-${s3}-${s4}`
}

// ─── Middleware ───────────────────────────────────────────────
function requireAdmin(req, res, next) {
  if (req.headers['x-admin-secret'] !== ADMIN_SECRET)
    return res.status(401).json({ error: 'Unauthorized' })
  next()
}

// ─── App ─────────────────────────────────────────────────────
const app = express()
app.use(express.json())

app.post('/api/activate', (req, res) => {
  const { key, machineId } = req.body
  if (!key || !machineId) return res.status(400).json({ error: 'key and machineId required' })

  const row = db.prepare('SELECT * FROM license_keys WHERE key=?').get(key)
  if (!row) return res.status(404).json({ error: 'License key not found' })
  if (row.revoked) return res.status(403).json({ error: 'License revoked' })

  const expiry = new Date(row.expires_at)
  if (expiry < new Date()) return res.status(402).json({ error: 'License expired' })

  if (row.machine_id && row.machine_id !== machineId)
    return res.status(409).json({ error: 'License already active on another machine. Contact support.' })

  if (!row.machine_id)
    db.prepare('UPDATE license_keys SET machine_id=?,activated_at=? WHERE key=?')
      .run(machineId, new Date().toISOString(), key)

  db.prepare('INSERT INTO activations(key,machine_id,ip) VALUES(?,?,?)').run(key, machineId, req.ip)
  const token = createToken(key, row.email, row.plan, expiry)
  res.json({ token, plan: row.plan, email: row.email, expiresAt: row.expires_at })
})

app.post('/api/validate', (req, res) => {
  const { token } = req.body
  if (!token) return res.status(400).json({ error: 'token required' })
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64').toString('utf8'))
    const row = db.prepare('SELECT revoked FROM license_keys WHERE key=?').get(payload.key)
    if (!row || row.revoked) return res.status(403).json({ error: 'Revoked' })
    res.json({ valid: true })
  } catch { res.status(400).json({ error: 'Invalid token' }) }
})

app.get('/api/keys', requireAdmin, (_req, res) => {
  res.json(db.prepare('SELECT key,email,plan,expires_at,activated_at,machine_id,revoked,created_at FROM license_keys ORDER BY created_at DESC').all())
})

app.post('/api/keys', requireAdmin, (req, res) => {
  const { email, plan = 'pro', daysValid = 365 } = req.body
  if (!email) return res.status(400).json({ error: 'email required' })
  const key = generateKey()
  const expiresAt = new Date(Date.now() + daysValid * 86400000).toISOString()
  db.prepare('INSERT INTO license_keys(key,email,plan,expires_at) VALUES(?,?,?,?)').run(key, email, plan, expiresAt)
  res.json({ key, email, plan, expiresAt })
})

app.delete('/api/keys/:key', requireAdmin, (req, res) => {
  db.prepare('UPDATE license_keys SET revoked=1 WHERE key=?').run(req.params.key)
  res.json({ revoked: true })
})

app.listen(PORT, () => console.log(`ClaudeCAD License Server on :${PORT}`))
