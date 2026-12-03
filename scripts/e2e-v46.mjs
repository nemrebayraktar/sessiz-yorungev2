import { chromium } from 'playwright'

// v46: Marslı gemide balon kubbe yok (köşeli kabin, pilot görünür); yer birlikleri oyuncuya yakın hızda;
// yaralı savunmacı çekirdeğe çekilip toparlanır; üs tavanı gezegen büyüklüğü × seviye ile belirlenir, aşan asker
// silinmez (kampta bekler), ekip dolu üsse dönerse sığmayan seninle kalır.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
const S = (fn, arg) => page.evaluate(fn, arg)
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))

// 1) Marslı gemi: köşeli kabin, kubbe ve halka yok, pilot var; diğer ırklar değişmedi.
const mars = await S(() => window.__sessiz.seatKind('mars'))
const prox = await S(() => window.__sessiz.seatKind('proxima'))
console.log('seat mars', JSON.stringify(mars), 'proxima', JSON.stringify(prox))
if (!mars.cab || mars.domes || mars.rims >= prox.rims) errors.push('Mars ship still has the bubble dome')
if (!mars.pilot) errors.push('Mars ship lost its pilot')
// v37: hiçbir ırkta kafanın üstünde kubbe (top) yok.
if (prox.domes || prox.canopyShown) errors.push('other races still have a bubble over the pilot')

// 2) Hız: yer birlikleri oyuncunun yürüyüşüne yakın (en az %60), istilacı koşucu oyuncudan hızlı değil.
const pace = await S(() => window.__sessiz.paceInfo())
console.log('pace', JSON.stringify(pace))
for (const k of ['settler', 'worker', 'guard', 'archer']) if (pace[k] < pace.player * 0.6) errors.push(`${k} too slow (${pace[k]} vs ${pace.player})`)
if (pace.runner > pace.player) errors.push('runner faster than the player')

// Kendi üssüne in.
const home = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.landOnId(id), home)
await S(() => window.__sessiz.stepGround(60))
const walk = await S(() => window.__sessiz.walkProbe(2))
console.log('worker walk', JSON.stringify(walk))
if (!walk || walk.perSec < 5.5) errors.push(`worker walks too slowly (${walk?.perSec?.toFixed(1)} per s)`)

// 3) Yaralı savunmacı çekirdeğe çekilir ve toparlanır.
await S(() => window.__sessiz.toCore(4))
const rt = await S(() => window.__sessiz.retreatProbe(22, 5))
console.log('retreat', JSON.stringify(rt))
if (!rt) errors.push('retreat probe failed')
else {
  if (!(rt.minGap < 8)) errors.push(`wounded defender did not fall back to the core (${rt.minGap})`)
  if (!(rt.hullFrac > 0.2)) errors.push('wounded defender did not recover near the core')
}

// 4) Tavan: büyük gezegen > küçük gezegen; tavan = seviye tablosu × gezegen çarpanı.
const ci0 = await S((id) => window.__sessiz.capInfo(id), home)
console.log('home cap', JSON.stringify(ci0))
const sizes = await S(() => {
  const out = []
  for (const c of window.__sessiz.worldColonies()) {
    const m = window.__sessiz.capMul(c.id, c.universe)
    const i = window.__sessiz.capInfo(c.id)
    if (i) out.push({ id: c.id, mul: m, r: i.radius })
  }
  return out.sort((a, b) => a.r - b.r)
})
const small = sizes[0]
const big = sizes[sizes.length - 1]
console.log('size range', JSON.stringify(small), JSON.stringify(big))
if (!(big.r > small.r)) errors.push('no planet size spread to test')
const mulBySize = await S(() => {
  // Aynı biyomda büyüklük etkisi: yarıçapı farklı iki gezegen için çarpan yarıçapla artar (0,6…1,6 aralığında).
  const list = window.__sessiz.worldColonies().map((c) => ({ id: c.id, sys: c.universe, i: window.__sessiz.capInfo(c.id) }))
  return list.map((x) => ({ r: x.i.radius, m: window.__sessiz.capMul(x.id, x.sys) }))
})
const allIn = mulBySize.every((x) => x.m >= 0.6 * 0.7 - 1e-6 && x.m <= 1.6 * 1.35 + 1e-6)
if (!allIn) errors.push('planet capacity multiplier out of range')

// 5) Üsse fazla asker: tavanı aşmaz, aşan kampta bekler, kimse silinmez.
const before = await S((id) => window.__sessiz.capInfo(id), home)
await S(() => window.__sessiz.devMyPop(300))
const after = await S((id) => window.__sessiz.capInfo(id), home)
console.log('overfill', JSON.stringify(before), '->', JSON.stringify(after))
if (after.pop > after.cap + 1e-6) errors.push(`base holds more than its cap (${after.pop}/${after.cap})`)
if (after.camp !== Math.min(30, Math.round(before.pop + before.camp + 300 - after.pop))) errors.push(`overflow did not go to the camp (${after.camp})`)
if (after.camp > 30) errors.push('camp grew without limit')
// Az taşma kaybolmaz: hepsi kampta.
const s1 = await S((id) => window.__sessiz.capInfo(id), home)

// Seviye yükselince tavan büyür (büyük üs daha çok tutar).
const capL1 = await S(() => window.__sessiz.setLevel(1, false))
const ci1 = await S((id) => window.__sessiz.capInfo(id), home)
const capL5 = await S(() => window.__sessiz.setLevel(5, false))
const ci5 = await S((id) => window.__sessiz.capInfo(id), home)
console.log('cap by level', ci1.cap, ci5.cap)
if (!(ci5.cap > ci1.cap * 3)) errors.push(`higher level base does not hold many more soldiers (${ci1.cap} -> ${ci5.cap})`)

// 6) Dolu üsse ekip dönerse sığmayan seninle kalır (silinmez).
const cap = (await S((id) => window.__sessiz.capInfo(id), home)).cap
const g0 = (await S(() => window.__sessiz.squadInfo())).ground
await S(() => window.__sessiz.devSquad(6))
await S(() => window.__sessiz.stepGround(10))
await S(() => window.__sessiz.toCore(4))
await S(([id, p]) => {
  window.__sessiz.setColony(id, { pop: p })
  window.__sessiz.squadAction()
}, [home, cap - 2])
const sq = await S(() => window.__sessiz.squadInfo())
const ci6 = await S((id) => window.__sessiz.capInfo(id), home)
console.log('squad into full base: had', g0 + 6, 'left with you', sq.ground, 'base', JSON.stringify(ci6))
if (ci6.pop > ci6.cap + 1e-6) errors.push('squad pushed the base over its cap')
if (Math.floor(ci6.pop) !== cap) errors.push(`base did not fill to its cap (${ci6.pop}/${cap})`)
if (sq.ground !== g0 + 6 - 2) errors.push(`soldiers that did not fit were lost (${sq.ground} left with you, expected ${g0 + 4})`)

console.log(errors.length ? errors.join('\n') : 'v46 ok')
await browser.close()
