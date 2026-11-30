import { chromium } from 'playwright'

// v34: kendi üssünün taretleri (kara da) sen gemideyken peşindeki düşman gemilerine ateş eder.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
const S = (fn, arg) => page.evaluate(fn, arg)
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
const home = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.landOnId(id), home)
await page.waitForTimeout(300)
await S(() => window.__sessiz.giveEnergy(3000))
await S(() => window.__sessiz.toCore(6))
const tk = await S(() => window.__sessiz.forceTurret('kara'))
console.log('turrets', tk)
// Yalnız kara taretleriyle dene: hava taretlerini sustur.
await S(() => window.__sessiz.onlyTurret?.('kara'))
await S(() => window.__sessiz.board())
await S((id) => window.__sessiz.flyTo(id, 30), home)
await page.waitForTimeout(200)
const fid = await S(() => window.__sessiz.fleetNearMe('mars', 3, 25))
const c0 = (await S(() => window.__sessiz.fleetsInfo())).find((f) => f.id === fid)?.count ?? 0
let c1 = c0
for (let i = 0; i < 10; i++) {
  await S(() => window.__sessiz.stepWorld(300))
  await S((id) => window.__sessiz.flyTo(id, 30), home)
  c1 = (await S(() => window.__sessiz.fleetsInfo())).find((f) => f.id === fid)?.count ?? 0
  if (c1 < c0) break
}
console.log('mars fleet over my base (ship mode)', c0, '->', c1)
if (!(c1 < c0)) errors.push(`own turrets did not shoot hostile ships while you were in the ship (${c0} -> ${c1})`)

console.log(errors.length ? errors.join('\n') : 'v34 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
