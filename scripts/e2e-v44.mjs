import { chromium } from 'playwright'

// v44: müttefik kendiliğinden bozulmaz. Ekip "Saldır"dayken müttefik üssünde kimseye dokunmaz, yörüngeden atış ve
// yumruk müttefike işlemez. Diplomasi → İttifaktan ayrıl: ilişki 0'a iner, ticaret biter; ondan sonra saldırı savaş açar.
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
await S(() => window.__sessiz.devRevealAll())

const base = await S(() => {
  const u = window.__sessiz.snap().universe
  return window.__sessiz.worldColonies().find((c) => !c.mine && c.owner && c.universe === u && !c.home) ?? window.__sessiz.worldColonies().find((c) => !c.mine && c.owner && c.universe === u)
})
if (!base) errors.push('no foreign base in this universe')
else {
  const f = base.owner
  await S((x) => window.__sessiz.devAlly(x), f)
  const rel = () => S((x) => window.__sessiz.devRaces().find((r) => r.id === x), f)

  // 1) Yörüngeden müttefik çekirdeğine atış işlemez, ittifak sürer.
  await S((id) => window.__sessiz.flyOverEnemy(id, 40), base.id)
  const rc = await S(() => window.__sessiz.rocketCore(30))
  const r1 = await rel()
  console.log('orbit shot at ally', JSON.stringify(rc), JSON.stringify(r1))
  if (rc && rc.after !== rc.before) errors.push('orbital shot damaged an ally base')
  if (!r1.ally) errors.push('orbital shot broke the alliance')

  // 2) Ekip "Saldır" emrinde, müttefik üssünün dibinde: kimseye saldırmaz, ittifak sürer.
  await S((id) => window.__sessiz.landOnId(id), base.id)
  await S(() => window.__sessiz.stepGround(30))
  await S(() => window.__sessiz.devSquad(10))
  await S(() => window.__sessiz.squadOrder('saldir'))
  await S(() => window.__sessiz.toCore(8))
  const before = await S(() => window.__sessiz.squadInfo())
  const hull0 = await S((id) => window.__sessiz.coreHull(id), base.id)
  await S(() => window.__sessiz.stepGround(60 * 8))
  const after = await S(() => window.__sessiz.squadInfo())
  const hull1 = await S((id) => window.__sessiz.coreHull(id), base.id)
  const r2 = await rel()
  console.log('squad on ally base', JSON.stringify(before.colony), '->', JSON.stringify(after.colony), 'core', hull0, '->', hull1, JSON.stringify(r2))
  if (!r2.ally) errors.push('squad on attack order broke the alliance')
  if (after.colony && before.colony && (after.colony.turrets < before.colony.turrets || after.colony.units < before.colony.units)) errors.push('squad attacked the ally base')
  if (hull1 < hull0) errors.push('ally core took damage')

  // 3) Doğrudan saldırı denemesi de ittifakı bozmaz.
  await S((x) => window.__sessiz.breakPeaceNow(x), f)
  const r3 = await rel()
  if (!r3.ally || r3.stance === 'savaş') errors.push('a direct attack broke the alliance without leaving it')

  // 4) İttifaktan ayrıl: ilişki 0, ticaret yok; sonra ekip saldırınca savaş başlar.
  // Ekip "Saldır"da kalırsa ayrılır ayrılmaz saldırır (bu doğru); önce ilişkinin sıfırlandığını görmek için Takip.
  await S(() => window.__sessiz.squadOrder('takip'))
  const r4 = await S((x) => {
    window.__sessiz.leaveAlliance(x)
    return window.__sessiz.devRaces().find((r) => r.id === x)
  }, f)
  console.log('left alliance', JSON.stringify(r4))
  if (r4.ally || r4.trade) errors.push('leaving the alliance did not end ally/trade')
  if (r4.rel !== 0) errors.push(`relation not reset to 0 (${r4.rel})`)
  await S(() => window.__sessiz.squadOrder('saldir'))
  await S(() => window.__sessiz.toCore(8))
  await S(() => window.__sessiz.stepGround(60 * 6))
  const r5 = await rel()
  console.log('after attack', JSON.stringify(r5))
  if (r5.stance !== 'savaş') errors.push(`attacking after leaving did not start a war (${r5.stance})`)
}

console.log(errors.length ? errors.join('\n') : 'v44 ok')
await browser.close()
