import { chromium } from 'playwright'

// v43: bütün ırkların gemilerinde ayrıntılı ırk pilotu (düşman/filo ve yancı gemiler); geliştirici portalı
// (?gelistirici) ayrı kayıtla açılır: sınırsız kaynak, bedava ve her yerde geliştirme, bütün silahlar, herkesle
// istenen ilişki; normal oyun etkilenmez.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
const S = (fn, arg) => page.evaluate(fn, arg)
const RACES = ['earth', 'mars', 'proxima', 'alpha', 'trappist', 'k218', 'kepler186', 'gliese', 'kepler452', 'tombis']

async function start(race, url = 'http://127.0.0.1:4317/') {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__sessiz)
  await S((r) => {
    window.__sessiz.skipIntro()
    window.__sessiz.pick(r)
    window.__sessiz.confirm()
  }, race)
  await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
  await S(() => window.__sessiz.tutorial(false, false))
  await S(() => window.__sessiz.questGo('free'))
}

// 1) Bütün ırk gemilerinde ayrıntılı pilot.
await start('earth')
const audit = await S(() => window.__sessiz.pilotAudit())
console.log('pilot audit', JSON.stringify(audit))
for (const r of RACES) {
  const a = audit[r]
  if (!a || a.meshes < 10) errors.push(`${r} ship pilot is not a detailed race character (${a?.meshes})`)
  if (a && a.levels < 3) errors.push(`${r} pilot has no distance levels`)
}

// 2) Yancı (eşlik) gemilerinde de her ırkın kendi pilotu.
for (const r of RACES) {
  if (r !== 'earth') await start(r)
  await S(() => window.__sessiz.devSquad(24))
  await S(() => window.__sessiz.rebuildEscorts())
  const ep = await S(() => window.__sessiz.escortPilots())
  console.log('escorts', r, JSON.stringify(ep))
  if (!ep.length) errors.push(`${r}: no escort ships built`)
  if (ep.some((n) => n < 10)) errors.push(`${r}: escort pilot is not detailed (${JSON.stringify(ep)})`)
}

// 3) Geliştirici portalı: ayrı kayıt, sınırsız kaynak, bedava geliştirme, bütün silahlar, herkesle durum.
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await S(() => localStorage.setItem('sessiz-yorunge-save2', '{"marker":"gercek"}'))
await start('gliese', 'http://127.0.0.1:4317/?gelistirici')
await page.waitForTimeout(1500)
const dev = await S(() => ({
  tag: Boolean(document.querySelector('.dev-tag')),
  btn: Boolean(document.querySelector('.dev-toggle')),
  parts: window.__sessiz.partsInfo(),
  known: window.__sessiz.devRaces().filter((r) => !r.extinct).every((r) => r.stance !== undefined),
  cost: window.__sessiz.partCost(5),
}))
console.log('dev portal', JSON.stringify({ tag: dev.tag, btn: dev.btn, energy: dev.parts.energy, ore: dev.parts.ore, cost: dev.cost }))
if (!dev.tag || !dev.btn) errors.push('developer portal UI missing')
if (!(dev.parts.energy > 100000)) errors.push('developer portal has no unlimited resources')
if (dev.cost.energy || dev.cost.ore || dev.cost.crystal) errors.push('ship parts not free in developer portal')
const upOpen = await S(() => window.__sessiz.devOpenUpgrade())
if (!upOpen) errors.push('upgrade screen does not open anywhere in developer portal')
await S(() => window.__sessiz.closeUpgrade?.())
await page.keyboard.press('Escape')
const maxed = await S(() => window.__sessiz.devMaxShip(1))
console.log('max ship', JSON.stringify(maxed))
if (Object.values(maxed).some((v) => v !== 5)) errors.push('max ship did not fill every slot')
const reset = await S(() => window.__sessiz.devResetShip())
if (Object.values(reset).some((v) => v !== 1)) errors.push('reset ship failed')
const weapons = await S(() => window.__sessiz.devAllWeapons())
if (!(weapons >= 5)) errors.push(`not all weapons unlocked (${weapons})`)
for (const k of ['savaş', 'müttefik', 'barış']) {
  await S((x) => window.__sessiz.devAllStance(x), k)
  const st = await S(() => window.__sessiz.devRaces().filter((r) => !r.extinct).map((r) => r.stance))
  console.log('all', k, JSON.stringify(st))
  if (!st.every((x) => x === k)) errors.push(`devAllStance ${k} did not apply to everyone`)
}
const keys = await S(() => ({ real: localStorage.getItem('sessiz-yorunge-save2'), dev: Boolean(localStorage.getItem('sessiz-yorunge-save2-gelistirici')) }))
console.log('saves', JSON.stringify(keys))
if (keys.real !== '{"marker":"gercek"}') errors.push('developer portal touched the real save')

// 4) Normal oyunda portal kapalı: kaynak ve parça fiyatı normal.
await start('gliese')
const norm = await S(() => ({ tag: Boolean(document.querySelector('.dev-tag')), cost: window.__sessiz.partCost(3), energy: window.__sessiz.partsInfo().energy }))
console.log('normal', JSON.stringify(norm))
if (norm.tag) errors.push('developer portal visible in the normal game')
if (!(norm.cost.energy > 0)) errors.push('parts are free in the normal game')
if (norm.energy > 100000) errors.push('normal game got unlimited resources')

console.log(errors.length ? errors.join('\n') : 'v43 ok')
await browser.close()
