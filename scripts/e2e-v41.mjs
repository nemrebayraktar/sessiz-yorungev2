import { chromium } from 'playwright'

// v41: roket menzili gidilen yolla sınırlı (hızlı gemide de çok uzağa gitmez); Roket yuvası: menzil +, geniş başlık
// (patlama alanı, menzil sonunda da vurur), yanıcı başlık (gemi/üs/asker 2 sn hafifçe yanar); en üst seviye ≤ ~200.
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
const home = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.flyTo(id, 150), home)
const killAll = () => S(() => { window.__sessiz.killEnemies(99); window.__sessiz.stepWorld(2); for (const f of window.__sessiz.fleetsInfo()) window.__sessiz.killFleet(f.id) })
await killAll()

// 1) Taban menzil: durağanken ~130, hızlıyken de makul (eskiden ~700'e çıkıyordu).
const info0 = await S(() => window.__sessiz.rocketInfo())
const rest = await S(() => window.__sessiz.rocketFly(0))
const fast = await S(() => window.__sessiz.rocketFly(300))
console.log('base', JSON.stringify(info0), 'rest', JSON.stringify(rest), 'fast', JSON.stringify(fast))
if (info0.range > 140) errors.push(`base rocket range too long (${info0.range})`)
if (rest.world < 110 || rest.world > 150) errors.push(`rocket at rest flies ${rest.world}`)
if (fast.world > 320) errors.push(`rocket from a fast ship still flies too far (${fast.world})`)
if (fast.rel > 160) errors.push(`rocket from a fast ship reaches too far ahead of the ship (${fast.rel})`)

// 2) Savaş: taban patlama alanı 12 → 13 uzaktaki düşman vurulmaz, yanma yok.
await S(() => window.__sessiz.devWar('gliese'))
let fid = await S(() => window.__sessiz.fleetNearMe('gliese', 4, 60))
await S((id) => window.__sessiz.fleetTo(id, 60, 'hunt'), fid)
for (let i = 0; i < 10 && !(await S(() => window.__sessiz.fleeInfo())).alive; i++) await S(() => window.__sessiz.stepWorld(5))
const sp0 = await S(() => window.__sessiz.rocketSplash(13, 30))
console.log('splash base', JSON.stringify(sp0))
if (!sp0) errors.push('no fight for splash test')
else {
  if (!(sp0.a < 400)) errors.push('rocket did not hit the target')
  if (sp0.b < 400) errors.push('base rocket splash reached 13 units')
  if (sp0.burnA > 0) errors.push('plain rocket set the target on fire')
}

// 3) Geniş başlık (Roket II-a): menzil artar, alan genişler.
await S(() => window.__sessiz.setRes(9000, 900, 200))
const buyA = await S(() => window.__sessiz.buyPart('rocket', 0))
const info1 = await S(() => window.__sessiz.rocketInfo())
const sp1 = await S(() => window.__sessiz.rocketSplash(13, 30))
console.log('wide head', buyA, JSON.stringify(info1), 'splash', JSON.stringify(sp1))
if (!buyA) errors.push('could not buy rocket part')
if (!(info1.range > info0.range && info1.blast > 1)) errors.push('wide head did not add range and blast')
if (sp1 && !(sp1.b < 400)) errors.push('wide head splash did not reach 13 units')

// 4) Yanıcı başlık (Roket III-b): vurulan gemi 2 sn yanar, sonra söner.
await S(() => window.__sessiz.buyPart('rocket', 1))
const info2 = await S(() => window.__sessiz.rocketInfo())
const sp2 = await S(() => window.__sessiz.rocketSplash(13, 30))
await S(() => window.__sessiz.stepWorld(60))
const h1 = await S(() => window.__sessiz.enemyHulls())
await S(() => window.__sessiz.stepWorld(120))
const h2 = await S(() => window.__sessiz.enemyHulls())
await S(() => window.__sessiz.stepWorld(120))
const h3 = await S(() => window.__sessiz.enemyHulls())
console.log('burn head', JSON.stringify(info2), 'hit', JSON.stringify(sp2), 'after1s', JSON.stringify(h1), 'after3s', JSON.stringify(h2), 'after5s', JSON.stringify(h3))
if (!(info2.burn > 0)) errors.push('burn part did not enable burning')
if (sp2) {
  if (!(sp2.burnA > 1.5)) errors.push('burning rocket did not ignite the target')
  if (!(h1[0] && h1[0].hull < sp2.a)) errors.push('burning target took no damage over time')
  if (h2[0] && h3[0] && h3[0].hull !== h2[0].hull) errors.push('target kept burning after the burn ended')
  if (h2[0] && sp2.a - h2[0].hull > 30) errors.push(`burn too strong (${sp2.a - h2[0].hull})`)
}
await S(() => window.__sessiz.killEnemies(99))
await S(() => window.__sessiz.stepWorld(5))

// 5) En üst seviye bile çok uzak değil.
await S(() => { window.__sessiz.buyPart('rocket', 0); window.__sessiz.buyPart('rocket', 0) })
const infoMax = await S(() => window.__sessiz.rocketInfo())
await killAll()
await S((id) => window.__sessiz.flyTo(id, 150), home)
const restMax = await S(() => window.__sessiz.rocketFly(0))
const fastMax = await S(() => window.__sessiz.rocketFly(300))
console.log('max', JSON.stringify(infoMax), 'rest', JSON.stringify(restMax), 'fast', JSON.stringify(fastMax))
if (infoMax.up !== 5) errors.push(`rocket slot not maxed (${infoMax.up})`)
if (infoMax.blast > 2.2) errors.push(`max blast too wide (${infoMax.blast})`)
if (infoMax.range > 205) errors.push(`max rocket range too long (${infoMax.range})`)
if (restMax.world > 215) errors.push(`max rocket at rest flies ${restMax.world}`)
if (fastMax.world > 400) errors.push(`max rocket from a fast ship flies ${fastMax.world}`)

// 6) Yanıcı roket üssü yakar (yörünge tabanının altına inmez).
const enemyBase = await S(() => window.__sessiz.worldColonies().find((c) => !c.mine && c.owner === 'gliese' && c.universe === window.__sessiz.snap().universe) ?? window.__sessiz.worldColonies().find((c) => !c.mine && c.universe === window.__sessiz.snap().universe))
if (enemyBase) {
  await S((id) => window.__sessiz.flyOverEnemy(id, 40), enemyBase.id)
  const rc = await S(() => window.__sessiz.rocketCore(20))
  await S(() => window.__sessiz.stepWorld(160))
  const after = rc ? await S((id) => window.__sessiz.coreHull(id), rc.id) : null
  console.log('core', JSON.stringify(rc), 'after burn', after)
  if (rc && !(rc.burns > 0)) errors.push('burning rocket did not set the base on fire')
  if (rc && after !== null && !(after < rc.after)) errors.push('base did not take burn damage')
  // Yerdeki asker yanar.
  const g = await S(() => window.__sessiz.rocketGround(20))
  if (g) {
    await S(() => window.__sessiz.stepWorld(160))
    const hp = await S((i) => window.__sessiz.unitHp(i), g.idx)
    console.log('ground', JSON.stringify(g), 'after burn', hp)
    if (!(g.fires > 0)) errors.push('burning rocket left no burning fire on the ground')
    if (hp !== -1 && !(hp < g.h1)) errors.push('soldier in the fire did not burn')
  } else console.log('  (no hostile soldier visible from orbit; ground burn skipped)')
} else console.log('  (no enemy base in this universe; base burn skipped)')

console.log(errors.length ? errors.join('\n') : 'v41 ok')
await browser.close()
