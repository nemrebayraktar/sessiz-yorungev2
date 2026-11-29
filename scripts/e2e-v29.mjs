import { chromium } from 'playwright'

// v29: ölüm (kendi üssünde inişte bir kez kurtarılma), düşman üssü düşünce patlar (B ile sen kurarsın),
// hava taretin tependeki tarayıcı gemiyi vurur, akıllı savunma (ana üs → tüm güç; uzak koloni → orantılı).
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

// 0) Oyun başında tek düşman (yurdu en yakın ırk); senin sisteminde onun küçük eğitim karakolu; görev hedefi o.
const rv = await S(() => window.__sessiz.rivalInfo())
console.log('rival', JSON.stringify(rv))
if (!rv.rival || rv.hostile.length !== 1 || rv.hostile[0] !== rv.rival) errors.push(`only the rival should be hostile at start ${JSON.stringify(rv)}`)
if (!rv.post.length || rv.post[0].uni !== 'gunes' || rv.post[0].owner !== rv.rival) errors.push('rival outpost missing in home system')
else if (!rv.post[0].turrets.includes('hava')) errors.push('rival outpost needs an air turret for the AA lesson')
await S(() => window.__sessiz.questGo('aa'))
const qt = await S(() => window.__sessiz.questTargetId())
console.log('aa target', qt)
if (qt !== rv.post[0]?.id) errors.push(`AA/capture lesson should target the small rival outpost (${qt})`)
await S(() => window.__sessiz.questGo('free'))

// 1) Akıllı savunma: ana üs saldırıda → komşu üslerden çok asker; uzak koloni → az (en çok %40, gerektiği kadar).
const world = await S(() => window.__sessiz.worldColonies())
const marsHome = world.find((c) => c.owner === 'mars' && c.home)
console.log('mars home', marsHome?.id, await S((id) => window.__sessiz.isHomeBase(id), marsHome?.id))
// Mars'ın yurt sisteminde ikinci bir karakol (yardım edecek).
const mpl = await S(() => window.__sessiz.planetsOf('marskol'))
const mfree = mpl.find((p) => p.landable && !p.colony && !p.home)
await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), marsHome.id)
if (mfree) {
  await S(([a, b]) => window.__sessiz.launch(a, 'found', b, 20, 5), [marsHome.id, mfree.id])
  for (let i = 0; i < 60 && !(await S((id) => window.__sessiz.colonyOf(id), mfree.id)); i++) await S(() => window.__sessiz.warAdvance(5))
  await S((id) => window.__sessiz.setColony(id, { pop: 20, ships: 4 }), mfree.id)
}
const home = await S((id) => window.__sessiz.callDefense(id, 10), marsHome.id)
console.log('home defense', JSON.stringify(home))
if (!home?.length) errors.push('home base under attack got no help')
if (mfree) {
  await S((id) => window.__sessiz.setColony(id, { pop: 4 }), mfree.id)
  await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), marsHome.id)
  const remote = await S((id) => window.__sessiz.callDefense(id, 20), mfree.id)
  console.log('remote defense', JSON.stringify(remote))
  const sum = (l) => (l ?? []).reduce((n, x) => n + x.troops, 0)
  // Ana üs: yardımcı üs askerinin ~%75'i (20 → 15); uzak koloni: en çok %40 (40 → ≤16).
  if (!(sum(home) >= 14)) errors.push(`home base help too small ${sum(home)}`)
  if (!(sum(remote) > 0 && sum(remote) <= 16)) errors.push(`remote help should be partial (≤40%) ${sum(remote)}`)
}

// 2) Ölüm: başka gezegende can bitince oyun biter (gemiye kendiliğinden binme yok).
await S(() => window.__sessiz.god(false))
const free = await S(() => window.__sessiz.freePlanet())
await S((id) => window.__sessiz.landOnId(id), free)
await page.waitForTimeout(400)
await S(() => window.__sessiz.footHurtNow(500))
await page.waitForFunction(() => window.__sessiz.mode === 'gameover', null, { timeout: 15000 }).catch(() => {})
const m1 = await S(() => ({ mode: window.__sessiz.mode, layer: window.__sessiz.snap().layer }))
console.log('death away from base', JSON.stringify(m1))
if (m1.mode !== 'gameover') errors.push(`falling away from base should end the run ${JSON.stringify(m1)}`)

// 3) Yeni oyun: düşman üssü düşünce patlar, senin olmaz; B ile kurarsın.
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
await S(() => window.__sessiz.jump('proxima'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'proxima' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
const bot = { id: 'proxima-ev' }
if (bot) {
  await S((id) => window.__sessiz.flyTo(id, 60), bot.id)
  await page.waitForTimeout(300)
  const hit = await S((id) => window.__sessiz.shootOutpost(id, 1e6), bot.id)
  console.log('core shot', JSON.stringify(hit))
  await S((id) => window.__sessiz.landOnId(id), bot.id)
  await page.waitForTimeout(300)
  for (let i = 0; i < 6; i++) await S(() => window.__sessiz.stepGround(30))
  const after = await S((id) => window.__sessiz.colonyOf(id), bot.id)
  console.log('enemy base after core destroyed', JSON.stringify(after))
  if (after) errors.push(`destroyed base should be gone, not captured ${JSON.stringify(after)}`)
  await S(() => window.__sessiz.giveEnergy(2000))
  const made = await S(() => window.__sessiz.foundBase())
  const mine = await S((id) => window.__sessiz.colonyOf(id), bot.id)
  console.log('found with B', made, JSON.stringify(mine))
  if (!mine || mine.owner !== 'earth') errors.push('could not found own base with B after the enemy base fell')
} else console.log('no bot base in gunes (skip collapse test)')

// 4) Hava taretin tependeki tarayıcı gemiyi vurur.
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.jump('gunes'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'gunes' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
const myHome = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.landOnId(id), myHome)
await page.waitForTimeout(300)
await S(() => window.__sessiz.giveEnergy(3000))
await S(() => window.__sessiz.toCore(6))
const tk = await S(() => window.__sessiz.forceTurret('hava'))
console.log('turrets', tk)
await S(() => window.__sessiz.pursuit(2, 'mars', 6))
const s0 = await S(() => window.__sessiz.strafeInfo())
console.log('aa debug', JSON.stringify(await S(() => window.__sessiz.aaDebug())))
let s1 = s0
for (let i = 0; i < 12 && s1; i++) {
  await S(() => window.__sessiz.stepGround(30))
  await S(() => window.__sessiz.stepAA(30))
  s1 = await S(() => window.__sessiz.strafeInfo())
}
console.log('strafe before/after AA', JSON.stringify(s0), JSON.stringify(s1))
if (s0 && s1 && s1.n >= s0.n) errors.push('own air turret did not shoot the strafing ship overhead')

console.log(errors.length ? errors.join('\n') : 'v29 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
