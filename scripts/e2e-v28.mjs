import { chromium } from 'playwright'

// v28: Tombişler (Altınların koca kafalı, bebek yüzlü kuzenleri) ayrı, oynanabilir ırk: seçim ekranında,
// Soluk Derin'de yurtları, kendi gemisi ve Ninni yeteneği; botken gerçek savaş sistemine katılır, Altınlarla
// müttefik başlar, kuzen köyüyle savaşmadan birleşir.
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
const shots = process.env.SHOTS || ''

// 1) Seçim ekranında 10 ırk, Tombiş aralarında.
const origins = await S(() => window.__sessiz.origins())
console.log('origins', origins)
if (!origins.includes('tombis') || origins.length !== 10) errors.push(`tombis not selectable ${origins}`)
await S(() => window.__sessiz.skipIntro())
await page.waitForTimeout(400)
const names = await S(() => [...document.querySelectorAll('#origin-row button, .origin-row button')].map((b) => b.textContent))
console.log('select buttons', names)

// 2) Bot olarak: Soluk Derin'de ana üs, Altınlarla müttefik.
await S(() => {
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
const world = await S(() => window.__sessiz.worldColonies())
const home = world.find((c) => c.owner === 'tombis')
console.log('tombis home', JSON.stringify(home))
if (!home || home.universe !== 'soluk' || !home.home) errors.push('tombis home colony missing in Soluk Derin')
const pacted = await S(() => window.__sessiz.pactedPub('kepler452', 'tombis'))
if (!pacted) errors.push('tombis not allied with kepler452 at start')

// 3) Kuzen köyüne (öteki Tombiş gezegeni) sefer: savaşmadan birleşir.
const pl = await S(() => window.__sessiz.planetsOf('soluk'))
const kin = await S((list) => list.map((p) => ({ id: p.id, look: window.__sessiz.nativeLookId(p.id) })), pl)
const kinPlanet = kin.find((k) => k.look === 'tombis' && k.id !== home?.id)
console.log('kin', JSON.stringify(kinPlanet))
if (home && kinPlanet) {
  await S((id) => window.__sessiz.setColony(id, { pop: 30, ships: 4 }), home.id)
  const n0 = await S((id) => window.__sessiz.natives(id), kinPlanet.id)
  const sid = await S(([a, b]) => window.__sessiz.launch(a, 'found', b, 8, 3), [home.id, kinPlanet.id])
  let fought = false
  for (let i = 0; i < 60; i++) {
    await S(() => window.__sessiz.warAdvance(5))
    const w = await S(() => window.__sessiz.warInfo())
    if (w.brawls.some((b) => b.planet === kinPlanet.id)) fought = true
    if (!w.sorties.some((x) => x.id === sid)) break
  }
  const kc = await S((id) => window.__sessiz.colonyOf(id), kinPlanet.id)
  console.log('kin join', JSON.stringify(n0), '->', JSON.stringify(kc), 'fought', fought)
  if (fought) errors.push('tombis fought its own kin')
  if (!kc || kc.owner !== 'tombis' || !(kc.pop >= 8 + n0.left)) errors.push(`kin village did not join ${JSON.stringify(kc)}`)
}

// 4) Oynanabilir: Tombiş seç, Soluk Derin'de başla, yerde Ninni.
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('tombis')
})
await page.waitForTimeout(800)
if (shots) await page.screenshot({ path: `${shots}/tombis-select.png` })
await S(() => window.__sessiz.confirm())
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
const snap = await S(() => window.__sessiz.snap())
console.log('tombis start', snap.universe, snap.origin ?? '')
if (snap.universe !== 'soluk') errors.push(`tombis should start in soluk (${snap.universe})`)
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
if (shots) {
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${shots}/tombis-ship.png` })
}
const myHome = await S(() => window.__sessiz.worldColonies().find((c) => c.mine)?.id)
await S((id) => window.__sessiz.landOnId(id), myHome)
await page.waitForTimeout(600)
const sk = await S(() => window.__sessiz.skillInfo?.() ?? null)
console.log('skill', JSON.stringify(sk))
if (sk && sk.id !== 'lullaby') errors.push(`tombis skill should be lullaby (${sk.id})`)
await S(() => window.__sessiz.useSkillNow?.())
await page.waitForTimeout(500)
if (shots) await page.screenshot({ path: `${shots}/tombis-foot.png` })

console.log(errors.length ? errors.join('\n') : 'v28 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
