// Uçtan uca testleri sırayla çalıştırır (tarayıcılar asla aynı anda açılmaz).
// Kullanım: npm run test:e2e            → v7…v45 hepsi
//           npm run test:e2e -- hizli   → kısa set (son eklenen özellikler + temel akış)
//           npm run test:e2e -- 41 44   → yalnız bu sürümler
// Önce `npm run build` gerekir; derlenmiş oyun 4317 portunda sunulur. Yazılımsal GL'li tarayıcı uzun testlerde
// bellekten çökebilir: "Target crashed" görülürse test en çok 3 kez denenir. Günlükler test-results/ altında.
import { spawn, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const all = fs.readdirSync(path.join(root, 'scripts')).map((f) => /^e2e-v(\d+)\.mjs$/.exec(f)?.[1]).filter(Boolean).map(Number).filter((n) => n >= 7).sort((a, b) => a - b)
const QUICK = [7, 14, 24, 41, 42, 43, 44, 45]
const args = process.argv.slice(2)
const list = args[0] === 'hizli' ? QUICK : args.length ? args.map(Number) : all
const out = path.join(root, 'test-results')
fs.mkdirSync(out, { recursive: true })
if (!fs.existsSync(path.join(root, 'dist/index.html'))) {
  console.error('dist yok: önce npm run build')
  process.exit(1)
}

const server = spawn('npx', ['vite', 'preview', '--port', '4317', '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore', detached: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch('http://127.0.0.1:4317/')
    if (r.ok) break
  } catch {
    /* henüz açılmadı */
  }
  await wait(500)
}
const kill = () => {
  try {
    execSync('pkill -f chrome-headless-shell', { stdio: 'ignore' })
  } catch {
    /* yok */
  }
}
const run = (v) =>
  new Promise((res) => {
    const log = fs.createWriteStream(path.join(out, `v${v}.log`))
    const p = spawn('node', [path.join(root, `scripts/e2e-v${v}.mjs`)], { cwd: root, env: { ...process.env, SHOT_DIR: path.join(out, 'shots') } })
    let text = ''
    p.stdout.on('data', (d) => ((text += d), log.write(d)))
    p.stderr.on('data', (d) => ((text += d), log.write(d)))
    const t = setTimeout(() => p.kill('SIGKILL'), 25 * 60 * 1000)
    p.on('close', () => (clearTimeout(t), log.end(), res(text)))
  })

const results = []
const t0 = Date.now()
for (const v of list) {
  let ok = false
  let tries = 0
  let last = ''
  while (tries < 3 && !ok) {
    tries++
    last = await run(v)
    kill()
    ok = new RegExp(`v${v} ok`).test(last)
    if (!ok && !/Target crashed|has been closed/.test(last)) break
  }
  const why = ok ? '' : last.trim().split('\n').filter((l) => !/^\s+at /.test(l)).slice(-3).join(' | ')
  results.push({ v, ok, tries, why })
  console.log(`${ok ? '✓' : '✗'} v${v}${tries > 1 ? ` (${tries}. deneme)` : ''}${why ? ` — ${why.slice(0, 220)}` : ''}`)
}
try {
  process.kill(-server.pid)
} catch {
  /* kapandı */
}
const bad = results.filter((r) => !r.ok)
console.log(`\n${results.length - bad.length}/${results.length} geçti · ${Math.round((Date.now() - t0) / 60000)} dk`)
fs.writeFileSync(path.join(out, 'ozet.json'), JSON.stringify(results, null, 2))
process.exit(bad.length ? 1 : 0)
