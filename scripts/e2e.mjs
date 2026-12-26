import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pbBinary = process.env.POCKETBASE_BIN
if (!pbBinary) {
  console.error('POCKETBASE_BIN is required to run Cypress E2E tests.')
  process.exit(1)
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitForHttp = async (url, timeoutMs = 20000) => {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // not ready yet
    }
    await wait(150)
  }
  throw new Error(`Timed out waiting for ${url}`)
}

const dataDir = mkdtempSync(join(tmpdir(), 'tasks-e2e-pb-'))
const pbPort = 18000 + Math.floor(Math.random() * 1000)
const vitePort = 15000 + Math.floor(Math.random() * 1000)
const pbUrl = `http://127.0.0.1:${pbPort}`
const ownerEmail = 'owner@example.com'
const ownerPassword = 'e2e-user-pass'

const superuser = spawnSync(
  pbBinary,
  ['superuser', 'upsert', 'admin@example.com', 'e2e-admin-pass', '--dir', dataDir],
  { encoding: 'utf8' },
)
if (superuser.status !== 0) {
  console.error(superuser.stderr || superuser.stdout)
  rmSync(dataDir, { recursive: true, force: true })
  process.exit(1)
}

const pb = spawn(
  pbBinary,
  [
    'serve',
    `--http=127.0.0.1:${pbPort}`,
    `--dir=${dataDir}`,
    `--migrationsDir=${join(root, 'pb_migrations')}`,
    `--hooksDir=${join(root, 'pb_hooks')}`,
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
)
let pbLogs = ''
pb.stdout.on('data', (chunk) => (pbLogs += chunk))
pb.stderr.on('data', (chunk) => (pbLogs += chunk))

let vite = null
let xvfb = null
let cypress = null

const cleanup = () => {
  for (const child of [cypress, vite, pb, xvfb]) {
    if (child && !child.killed) child.kill('SIGTERM')
  }
  rmSync(dataDir, { recursive: true, force: true })
}

try {
  await waitForHttp(`${pbUrl}/api/health`)
  const adminAuth = await fetch(`${pbUrl}/api/collections/_superusers/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: 'admin@example.com', password: 'e2e-admin-pass' }),
  })
  if (!adminAuth.ok) throw new Error(`admin auth failed: ${await adminAuth.text()}`)
  const adminToken = (await adminAuth.json()).token
  const createUser = await fetch(`${pbUrl}/api/collections/users/records`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: adminToken },
    body: JSON.stringify({
      email: ownerEmail,
      password: ownerPassword,
      passwordConfirm: ownerPassword,
    }),
  })
  if (!createUser.ok) throw new Error(`user create failed: ${await createUser.text()}`)

  vite = spawn(
    process.execPath,
    [join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(vitePort)],
    {
      cwd: root,
      env: { ...process.env, TZ: 'Europe/Warsaw', VITE_POCKETBASE_URL: pbUrl, BROWSER: 'none' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let viteLogs = ''
  vite.stdout.on('data', (chunk) => (viteLogs += chunk))
  vite.stderr.on('data', (chunk) => (viteLogs += chunk))
  await waitForHttp(`http://127.0.0.1:${vitePort}`)

  let display = process.env.DISPLAY
  if (process.platform === 'linux' && !display) {
    display = `:${90 + (process.pid % 90)}`
    xvfb = spawn('Xvfb', [display, '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], {
      stdio: 'ignore',
    })
    await wait(600)
  }

  cypress = spawn(
    join(root, 'node_modules/.bin/cypress'),
    [
      'run',
      '--browser',
      'chrome',
      '--config',
      `baseUrl=http://127.0.0.1:${vitePort}`,
      '--env',
      `ownerEmail=${ownerEmail},ownerPassword=${ownerPassword}`,
    ],
    {
      cwd: root,
      env: { ...process.env, TZ: 'Europe/Warsaw', ...(display ? { DISPLAY: display } : {}) },
      stdio: 'inherit',
    },
  )
  const exitCode = await new Promise((resolve) => cypress.on('exit', (code) => resolve(code ?? 1)))
  cleanup()
  if (exitCode !== 0) {
    console.error('PB logs:\n' + pbLogs.slice(-4000))
    console.error('Vite logs:\n' + viteLogs.slice(-2000))
  }
  process.exit(exitCode)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  console.error('PB logs:\n' + pbLogs.slice(-4000))
  cleanup()
  process.exit(1)
}
