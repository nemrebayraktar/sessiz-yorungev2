import { chromium } from 'playwright'

// v32: savaş seferi. Savaştığı ırka üstün olan ırk önce yan kolonilerine saldırır; çok üstünse ya da yan koloni
// kalmadıysa ana üssü hedefler ve bütün kolonilerini bitirmeye çalışır.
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

const A = 'gliese'
const B = 'alpha'
const world = await S(() => window.__sessiz.worldColonies())
const aHome = world.find((c) => c.owner === A && c.home)
const bHome = world.find((c) => c.owner === B && c.home)
console.log('homes', aHome?.id, bHome?.id)
// B'ye yurdunda bir yan koloni kur.
const bpl = await S((u) => window.__sessiz.planetsOf(u), bHome.universe)
const bfree = bpl.find((p) => p.landable && !p.colony && !p.home)
await S((id) => window.__sessiz.setColony(id, { pop: 30, ships: 5 }), bHome.id)
await S(([a, b]) => window.__sessiz.launch(a, 'found', b, 10, 3), [bHome.id, bfree.id])
for (let i = 0; i < 60 && !(await S((id) => window.__sessiz.colonyOf(id), bfree.id)); i++) await S(() => window.__sessiz.warAdvance(5))
const side = await S((id) => window.__sessiz.colonyOf(id), bfree.id)
console.log('B side colony', bfree.id, JSON.stringify(side))
if (!side) errors.push('setup: side colony not founded')

// Savaş yoksa sefer yok.
await S(([id]) => window.__sessiz.setColony(id, { pop: 40, ships: 8 }), [aHome.id])
const c0 = await S((f) => window.__sessiz.campaignOf(f), A)
if (c0) errors.push(`campaign without war ${JSON.stringify(c0)}`)

// Savaşta ve üstün: önce yan koloni.
await S(([id]) => window.__sessiz.setColony(id, { pop: 14, ships: 2 }), [bHome.id])
// B'nin müttefikleri yardıma gelmesin (sefer mantığını yalın sına): B'nin ittifaklarını kaldır.
await S((b) => { for (const o of window.__sessiz.origins()) if (o !== b) window.__sessiz.setPact(b, o, false) }, B)
await S(([a, b]) => window.__sessiz.botWarNow(a, b), [A, B])
const pw = await S(([a, b]) => [window.__sessiz.powerOf(a), window.__sessiz.powerOf(b)], [A, B])
const c1 = await S((f) => window.__sessiz.campaignOf(f), A)
console.log('power', pw, 'campaign', JSON.stringify(c1))
if (!c1 || c1.foe !== B) errors.push(`no campaign against the weaker foe ${JSON.stringify(c1)}`)
else if (side && c1.home) errors.push('campaign should hit the side colony first')

// Düşman çok zayıf: doğrudan ana üs.
await S(([id]) => window.__sessiz.setColony(id, { pop: 2, ships: 0 }), [bHome.id])
if (side) await S(([id]) => window.__sessiz.setColony(id, { pop: 1, ships: 0 }), [bfree.id])
const c2 = await S((f) => window.__sessiz.campaignOf(f), A)
console.log('crush campaign', JSON.stringify(c2))
if (!c2 || !c2.home) errors.push(`very weak foe: campaign should go for the home base ${JSON.stringify(c2)}`)

// Dünya akar: A, B'nin kolonilerine gerçek sefer çıkar (hedef B'nin üssü), B kolonilerini kaybeder.
const bIds = new Set((await S(() => window.__sessiz.worldColonies())).filter((c) => c.owner === B).map((c) => c.id))
const n0 = bIds.size
let sent = 0
for (let i = 0; i < 40; i++) {
  await S(([id, id2]) => { window.__sessiz.setColony(id, { pop: 2, ships: 0 }); if (id2) window.__sessiz.setColony(id2, { pop: 1, ships: 0 }) }, [bHome.id, side ? bfree.id : null])
  await S(() => window.__sessiz.worldAdvance(15))
  const w = await S(() => window.__sessiz.warInfo())
  if (w.sorties.some((x) => x.by === A && x.kind === 'raid' && bIds.has(x.target))) sent++
  if (!(await S(() => window.__sessiz.worldColonies())).some((c) => c.owner === B)) break
}
const n1 = (await S(() => window.__sessiz.worldColonies())).filter((c) => c.owner === B).length
const hist = await S((f) => window.__sessiz.raceHistoryOf(f), A)
console.log('B colonies', n0, '->', n1, 'raids seen', sent, 'A history', JSON.stringify(hist).slice(0, 500))
if (!sent) errors.push('no campaign raid launched against the weak foe')
if (!(n1 < n0)) errors.push(`campaign took no colonies (${n0} -> ${n1})`)
if (!JSON.stringify(hist).includes('yok etme seferi')) errors.push('campaign not in race history')

// Altınlar (kadim, saldırgan): savaştıkları ırka karşı hemen sefer.
await S(() => window.__sessiz.botWarNow('kepler452', 'k218'))
const gold = await S(() => window.__sessiz.campaignOf('kepler452'))
console.log('altın campaign', JSON.stringify(gold), await S(() => [window.__sessiz.powerOf('kepler452'), window.__sessiz.powerOf('k218')]))
if (!gold || gold.foe !== 'k218') errors.push(`Altınlar should campaign against their war foe ${JSON.stringify(gold)}`)

console.log(errors.length ? errors.join('\n') : 'v32 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
