import { chromium } from 'playwright'

// v30: eşzamanlı dünya. Her ırk kendi saatinde ve karakterine göre ilerler: karakol kurar (Garibanlarla savaşarak),
// başka sistemlere yayılır, taret kurar, gemi yapar, asker basar, ittifak kurar/bozar; geçmişi katalogda görünür;
// üssü ve seferi kalmayan ırk yok olur.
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
await S(() => window.__sessiz.skipRender(true))
// Eğitim açık (gerçek oyun gibi): ırklar senin eğitiminden bağımsız ilerlemeli.
const s0 = await S(() => window.__sessiz.raceStats())
const p0 = await S(() => window.__sessiz.pacts())
// 20 dakikalık oyun zamanı (her ırk kendi saatinde).
for (let i = 0; i < 20; i++) await S(() => window.__sessiz.worldAdvance(60))
const s1 = await S(() => window.__sessiz.raceStats())
const p1 = await S(() => window.__sessiz.pacts())
const bots = Object.keys(s0).filter((k) => k !== 'earth')
for (const f of bots) console.log(f, JSON.stringify(s0[f]), '->', JSON.stringify(s1[f]))
console.log('pacts', p0, '->', p1)
const grew = bots.filter((f) => s1[f].colonies > s0[f].colonies)
const spread = bots.filter((f) => s1[f].systems > 1)
const turrets = bots.filter((f) => s1[f].turrets > s0[f].turrets)
const told = bots.filter((f) => s1[f].hist > 0)
console.log('grew', grew, 'spread', spread, 'turrets', turrets)
if (grew.length < 4) errors.push(`races did not expand on their own (${grew})`)
if (spread.length < 2) errors.push(`no race spread to other systems in 20 min (${spread})`)
if (turrets.length < 2) errors.push(`races did not build turrets (${turrets})`)
if (told.length < 5) errors.push(`race histories mostly empty (${told})`)
if (JSON.stringify(p0) === JSON.stringify(p1)) errors.push('bot diplomacy did not change in 20 minutes')
const hist = await S(() => window.__sessiz.raceHistoryOf('kepler452'))
console.log('kepler452 history', hist)
const cat = await S(() => window.__sessiz.catalogText('kepler452'))
if (!cat.includes('Karakter:')) errors.push('catalog lacks character line')
// Yok olma.
const gone = await S(() => window.__sessiz.wipeRace('k218'))
if (!gone) errors.push('race with no bases and no sorties should go extinct')
const after = await S(() => window.__sessiz.raceStats())
if (!after.k218.extinct) errors.push('extinct flag missing')
console.log(errors.length ? errors.join('\n') : 'v30 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
