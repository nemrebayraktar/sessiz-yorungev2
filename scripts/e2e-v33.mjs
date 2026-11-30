import { chromium } from 'playwright'

// v33: yerde bıraktığın ekip her yerde gerçek zamanlı kalır (gemiden görünür, uzaklaşıp dönünce aynı yerde, inince
// katılır); Takip emri eşlik gemilerini saldırıdan çeker; inince yerliler gezegenin öbür yüzünden de gelir.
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

// 1) Yerliler: inince oba gezegenin uzak yerinden de sana gelir.
await S(() => window.__sessiz.flyOverCamp('saturn', 20, 170))
await S(() => window.__sessiz.landHere())
await page.waitForTimeout(300)
const n0 = await S(() => window.__sessiz.localsNear())
let near = Math.min(...(n0?.d ?? [999]))
for (let i = 0; i < 12; i++) {
  await S(() => window.__sessiz.stepGround(60))
  const n = await S(() => window.__sessiz.localsNear())
  near = Math.min(near, ...(n?.d ?? [999]))
}
console.log('saturn natives', JSON.stringify(n0), '-> closest', near)
if (n0?.d?.length && !(near < Math.min(...n0.d) - 40)) errors.push(`natives did not come after landing (${Math.min(...n0.d)} -> ${near})`)

// 2) Boş gezegende ekibi bırak: gemiden görünür, uzaklaşıp dönünce aynı yerde, inince katılır.
await S(() => window.__sessiz.killLocals())
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.makeSquad(6))
await S(() => window.__sessiz.boardingOpen())
await page.waitForTimeout(300)
await page.click('#board-all')
await page.waitForTimeout(400)
await S(() => window.__sessiz.stepWorld(30))
const g1 = await S(() => window.__sessiz.assaultInfo())
console.log('left on saturn, seen from ship', JSON.stringify(g1))
if (!(g1.n >= 6)) errors.push(`crew left on the planet not visible from the ship ${JSON.stringify(g1)}`)
await S(() => window.__sessiz.flyOverCamp('saturn', 900))
await S(() => window.__sessiz.stepWorld(30))
const g2 = await S(() => window.__sessiz.assaultInfo())
const st = await S(() => window.__sessiz.strandedOn('saturn'))
console.log('far away', JSON.stringify(g2), 'stranded', st)
if (st < 6) errors.push(`crew lost when flying away (${st})`)
await S(() => window.__sessiz.flyOverCamp('saturn', 40))
await S(() => window.__sessiz.stepWorld(30))
const g3 = await S(() => window.__sessiz.assaultInfo())
console.log('back over saturn', JSON.stringify(g3))
if (!(g3.n >= 6)) errors.push('crew not visible again after coming back')
await S(() => window.__sessiz.landHere())
await page.waitForTimeout(400)
const sq = await S(() => window.__sessiz.squadInfo())
console.log('landed', sq.ground)
if (!(sq.ground >= 6)) errors.push(`crew did not rejoin on landing (${sq.ground})`)

// 3) Takip emri saldırıyı bırakır.
const rv = await S(() => window.__sessiz.rivalInfo())
const post = rv.post.find((p) => p.uni === 'gunes')
await S(() => window.__sessiz.board())
await S((id) => window.__sessiz.flyTo(id, 60), post.id)
await S(() => window.__sessiz.escortOrder('saldir'))
const a = await S((id) => window.__sessiz.escortSpotNow(id), post.id)
await S(() => window.__sessiz.escortOrder('takip'))
const b = await S((id) => window.__sessiz.escortSpotNow(id), post.id)
console.log('escort base target saldır/takip', a, b)
if (a == null) errors.push('saldır: escorts should dive at the base')
if (b != null) errors.push('takip: escorts should leave the base and follow you')

console.log(errors.length ? errors.join('\n') : 'v33 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
