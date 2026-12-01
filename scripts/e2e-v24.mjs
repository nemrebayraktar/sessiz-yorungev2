import { chromium } from 'playwright'

// v24: sade başlangıç (gemi ve HUD sırası gelince), okurken dünya durur, gemi izleri söner,
// ırk köyleri karanlık ormana dek Garibanların, yörüngede Ağa yüzeyde durup taş atar,
// iki aşamalı hava savunma eğitimi, ilk karşılaşmada ırk kataloğu, düşman üssünün savunma kanadı,
// "Herkes kalsın" düğmesi tek başına kaldırır.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--js-flags=--expose-gc'],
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
await page.waitForTimeout(800)

// 1) Sade başlangıç: gemi yok, hız/radar/harita gizli; can ve saat görünür. Gemiye binilemez.
const vis = (sel) => S((q) => {
  const el = document.querySelector(q)
  return Boolean(el && el.offsetParent !== null)
}, sel)
const s0 = await S(() => window.__sessiz.snap())
console.log('start', s0.layer, s0.footId, 'ready', s0.shipReady)
if (s0.layer !== 'foot' || s0.shipReady) errors.push('ship should not be ready at the start')
if (await vis('#speed')) errors.push('speed is shown at the start')
if (await vis('.radar-wrap')) errors.push('radar is shown at the start')
if (await vis('#btn-map')) errors.push('map button is shown at the start')
if (!(await vis('#hull-num'))) errors.push('hull is hidden at the start')
if (!(await vis('#clk-local'))) errors.push('clock is hidden at the start')
const b0 = await S(() => window.__sessiz.board())
if (b0) errors.push('boarded a ship that is not ready')
// "Gemine bin" adımında gemi ortaya çıkar ve HUD açılır.
await S(() => window.__sessiz.questGo('fly'))
await page.waitForTimeout(600)
const s1 = await S(() => window.__sessiz.snap())
if (!s1.shipReady) errors.push('ship not ready at the fly step')
if (!(await vis('#speed'))) errors.push('speed not revealed at the fly step')

// 2) Katalog/hikâye kartı açıkken dünya bekler; Enter kapatır. Katalogda ırkın görüntüsü çıkar.
await S(() => window.__sessiz.showStoryNow())
await page.waitForTimeout(200)
if (!(await S(() => window.__sessiz.readingOpen()))) errors.push('story card did not count as reading')
if (!(await S(() => window.__sessiz.storyShot()))) errors.push('no picture in the catalog card')
const t0 = await S(() => window.__sessiz.snap().properTime ?? 0)
await page.waitForTimeout(900)
await page.keyboard.press('Enter')
await page.waitForTimeout(700)
if (await S(() => window.__sessiz.readingOpen())) errors.push('Enter did not close the story card')

// Bundan sonra eski testler gibi rehbersiz.
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.skipRender(true))

// 3) Gemide atış izi kalmaz.
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.fireTracer())
const tr0 = await S(() => window.__sessiz.tracersLive())
// Yazılımsal GL'de kare seyrek (dt en çok 0,05): iz sönene kadar birkaç kare bekle.
let tr1 = tr0
for (let i = 0; i < 30 && tr1 > 0; i++) {
  await page.waitForTimeout(400)
  tr1 = await S(() => window.__sessiz.tracersLive())
}
console.log('tracers', tr0, tr1, 'layer', (await S(() => window.__sessiz.snap())).layer)
if (!(tr0 >= 1) || tr1 !== 0) errors.push(`ship tracers did not fade (${tr0} → ${tr1})`)

// 4) Irk köyleri: karanlık ormandan önce Garibanların, sonra ırkın.
const v0 = await S(() => window.__sessiz.villagePlanets())
console.log('villages', JSON.stringify(v0))
if (v0.some((v) => v.native !== 'gariban' && v.village !== 'cherub' && v.village !== 'ice')) errors.push('a race village is shown before the dark forest')
// Karanlık ormandan sonra da hareketsiz ırk köyü yok: ırklar başka gezegene ancak koloni kurarak gelir.
await S(() => window.__sessiz.setDarkForest(true))
const v1 = await S(() => window.__sessiz.villagePlanets())
if (v1.some((v) => v.native !== 'gariban' && v.village !== 'cherub' && v.village !== 'ice')) errors.push('a race village appeared after the dark forest')
await S(() => window.__sessiz.setDarkForest(false))

// 5) Kalıcı yerliler: inip kalkınca yerlerinden devam ederler; gemiyle alçaktan geçince Ağa yerden taş atar.
await S(() => window.__sessiz.landOnId('ay'))
await page.waitForTimeout(300)
const lp0 = (await S(() => window.__sessiz.localsDebug())).length
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.board())
const lp1 = (await S(() => window.__sessiz.localsDebug())).length
console.log('locals on foot / in ship', lp0, lp1)
if (!lp0 || lp1 !== lp0) errors.push(`natives did not persist after boarding (${lp0} → ${lp1})`)
let ag = []
let stones = 0
for (let i = 0; i < 10; i++) {
  await S(() => window.__sessiz.stepWorld(30))
  ag = await S(() => window.__sessiz.orbitAgas())
  stones = Math.max(stones, await S(() => window.__sessiz.stonesN()))
}
console.log('orbit agas', JSON.stringify(ag), 'stones', stones)
if (!ag.length) errors.push('no Ağa standing on the surface below the ship')
if (ag.some((a) => Math.abs(a.alt) > 1.5)) errors.push('orbit Ağa is not on the surface')
if (!stones) errors.push('orbit Ağa threw no stones')
// Gemiden lazerle de vurulurlar ve parlama söner (bembeyaz kalmaz); alçaktaki gemiye zıplayıp vururlar.
const ls = await S(() => window.__sessiz.nativeShot('ay'))
const ls2 = await S(() => window.__sessiz.nativeShot('ay'))
console.log('laser on natives', JSON.stringify(ls), JSON.stringify(ls2))
if (!ls || !(ls2.after < ls.before)) errors.push(`ship laser did not hurt natives (${JSON.stringify([ls, ls2])})`)
for (let i = 0; i < 20 && (await S(() => window.__sessiz.flashLive())) > 0; i++) await page.waitForTimeout(300)
if ((await S(() => window.__sessiz.flashLive())) > 0) errors.push('hit flash stuck on natives in the ship')
await S(() => window.__sessiz.hoverLocal(5))
const hj0 = await S(() => window.__sessiz.snap().hull + window.__sessiz.snap().shield)
for (let i = 0; i < 8; i++) {
  await S(() => window.__sessiz.hoverLocal(5))
  await S(() => window.__sessiz.stepWorld(20))
}
const hj1 = await S(() => window.__sessiz.snap().hull + window.__sessiz.snap().shield)
console.log('low ship hit by jumping natives', hj0, '->', hj1)
if (!(hj1 < hj0)) errors.push('natives did not jump at the low ship')
// Füze yere düşünce patlar ve yer alev alır.
await S(() => window.__sessiz.fireDown('rocket'))
let fires = 0
for (let i = 0; i < 10 && !fires; i++) {
  await S(() => window.__sessiz.stepWorld(10))
  fires = await S(() => window.__sessiz.firesN())
}
if (!fires) errors.push('rocket did not explode on the ground')
// Başka ırkın üssü: askerler gemiden de görünür, indiğinde aynı yerlerindedir.


// 6) Hava savunma eğitimi: önce zararsız hedefler gemiyle vurulur, sonra taret kurulur, sonra taret akıncıları düşürür.
await S(() => window.__sessiz.landOnId('dunya'))
await S(() => window.__sessiz.stepGround(5))
await S(() => window.__sessiz.questGo('airdef'))
const a0 = await S(() => window.__sessiz.airInfo())
console.log('air stage 0', JSON.stringify(a0))
if (a0.stage !== 0 || a0.drones < 1) errors.push(`training drones did not appear (${JSON.stringify(a0)})`)
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.engageDrone())
const a1 = await S(() => window.__sessiz.airInfo())
if (!(a1.enemies >= 1)) errors.push('drone fight did not start')
const hull0 = await S(() => window.__sessiz.snap().hull)
await S(() => window.__sessiz.stepWorld(60 * 4))
const hull1 = await S(() => window.__sessiz.snap().hull)
if (hull1 < hull0) errors.push(`training drones shot at the player (${hull0} → ${hull1})`)
await S(() => window.__sessiz.wipe())
await S(() => window.__sessiz.stepWorld(60 * 3))
const a2 = await S(() => window.__sessiz.airInfo())
console.log('air after drones', JSON.stringify(a2))
if (a2.stage !== 1) errors.push(`stage did not move to 1 after the drones (${JSON.stringify(a2)})`)
await S(() => window.__sessiz.landOnId('dunya'))
await S(() => window.__sessiz.toCore(16))
await S(() => window.__sessiz.giveEnergy(400))
await S(() => window.__sessiz.placeTurretKind('hava'))
await S(() => window.__sessiz.stepWorld(30))
const a3 = await S(() => window.__sessiz.airInfo())
if (a3.stage !== 2) errors.push(`stage did not move to 2 after the AA turret (${JSON.stringify(a3)})`)
let nb = []
for (let i = 0; i < 12 && !nb.length; i++) {
  await S(() => window.__sessiz.stepWorld(60))
  nb = await S(() => window.__sessiz.bombers())
}
console.log('bombers', nb)
if (!nb.length) errors.push('bombers did not come after the AA turret')
for (let i = 0; i < 40; i++) {
  await S(() => window.__sessiz.stepWorld(60))
  if ((await S(() => window.__sessiz.questInfo())).id !== 'airdef') break
}
const qi = await S(() => window.__sessiz.questInfo())
console.log('quest after airdef', qi.id)
if (qi.id === 'airdef') errors.push('airdef quest did not complete')

// 7) "Herkes kalsın": kimseyi almadan kalkar.
await S(() => window.__sessiz.toShip?.())
const opened = await S(() => window.__sessiz.boardingOpen())
const shown = await S(() => !document.getElementById('boarding').classList.contains('hidden'))
console.log('boarding panel', opened, shown)
if (shown) {
  await page.click('#board-all')
  await page.waitForTimeout(300)
  const sb = await S(() => window.__sessiz.snap())
  if (sb.layer !== 'ship') errors.push('"Herkes kalsın" did not lift off')
}

// 8) İlk karşılaşmada ırk kataloğu (taramayla adını öğrenmiş olsan da).
await S(() => window.__sessiz.questGo('free'))
// v24: Marslılar baştan rakip (savaştasın: konuşmadan saldırır); ilk karşılaşmayı barıştaki bir ırkla dene.
await S(() => window.__sessiz.fleetMeet('kepler186'))
// v32: barıştaki filo diyaloğu zorlamaz; yaklaşınca I ile konuşulur.
for (let i = 0; i < 20 && !(await S(() => window.__sessiz.encounterOpen())); i++) {
  await S(() => window.__sessiz.stepWorld(20))
  await page.keyboard.press('KeyI')
  await page.waitForTimeout(150)
}
const enc = await S(() => window.__sessiz.encounterOpen())
const intro = await S(() => ({ shown: !document.getElementById('enc-intro').classList.contains('hidden'), text: document.getElementById('enc-intro').textContent }))
console.log('encounter', enc, JSON.stringify(intro).slice(0, 160))
if (!enc) errors.push('no encounter with the peaceful fleet')
else if (!intro.shown || !/Katalog/.test(intro.text)) errors.push('no race catalog on the first encounter')
if (!(await S(() => window.__sessiz.raceSeen())).includes('kepler186')) errors.push('race not marked as seen')
if (!(await S(() => window.__sessiz.encShot()))) errors.push('no race picture in the encounter catalog')
// İki ırkın filosu birbirine girer; biri gemi kaybeder.
await S(() => window.__sessiz.encounterPick('flee'))
await S(() => window.__sessiz.clearFleetsNow())
await S(() => window.__sessiz.duelTest('gliese', 'alpha'))
const dc0 = await S(() => window.__sessiz.fleetCounts('gliese', 'alpha'))
// v24: rakip ırk baştan düşman; 12 dk boş beklerken seni avlamasın.
await S(() => window.__sessiz.god(true))
for (let i = 0; i < 12; i++) await S(() => window.__sessiz.stepWorld(60))
await S(() => window.__sessiz.god(false))
const dc1 = await S(() => window.__sessiz.fleetCounts('gliese', 'alpha'))
console.log('fleet duel', dc0, '->', dc1)
const sum = (l) => l.reduce((n, x) => n + Number(x.split(':')[1]), 0)
if (!(sum(dc1) < sum(dc0))) errors.push(`rival fleets did not fight (${dc0} → ${dc1})`)
await S(() => window.__sessiz.clearFleetsNow())
await S(() => window.__sessiz.encounterPick('flee'))

// 9) Düşman üssünün savunma kanadı: tepende döner, dalış yapar; kalkınca uzay savaşına döner.
await S(() => window.__sessiz.jump('proxima'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'proxima' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
const target = await S(() => window.__sessiz.worldColonies().find((c) => c.owner === 'proxima' && c.universe === 'proxima'))
if (!target) errors.push('no proxima colony')
else {
  await S(() => window.__sessiz.warWith('proxima'))
  await S(() => window.__sessiz.setSilent(false))
  // Konuşma diyaloğu ya da karanlık orman sinematiği açıksa kapat (o sırada dünya bekler).
  await S(() => window.__sessiz.noTalk(true))
  if (await S(() => window.__sessiz.encounterOpen())) await S(() => window.__sessiz.encounterPick('flee'))
  for (let i = 0; i < 10 && (await S(() => window.__sessiz.cineOn())); i++) {
    await S(() => window.__sessiz.cineSkip())
    await S(() => window.__sessiz.stepWorld(2))
  }
  await S(() => window.__sessiz.setSilent(false))
  await S(() => window.__sessiz.wipe())
  await S(() => window.__sessiz.clearFleetsNow())
  await S((id) => window.__sessiz.flyTo(id, 90), target.id)
  await S(() => window.__sessiz.stepWorld(30))
  const g0 = await S(() => window.__sessiz.unitsDbg())
  console.log('garrison from the ship', g0.n, g0.shipGround, JSON.stringify(await S(() => ({ m: window.__sessiz.mode, l: window.__sessiz.snap().layer, enc: window.__sessiz.encounterOpen(), read: window.__sessiz.readingOpen(), brief: window.__sessiz.briefingOn(), cine: window.__sessiz.cineOn() }))))
  if (!(g0.n >= 1) || g0.shipGround !== target.id) errors.push(`enemy garrison not alive while flying over (${JSON.stringify(g0)})`)
  await S((id) => window.__sessiz.landOnId(id), target.id)
  const g1 = await S(() => window.__sessiz.unitsDbg())
  const same = g0.pos.length && g1.pos.length && Math.hypot(g0.pos[0][0] - g1.pos[0][0], g0.pos[0][1] - g1.pos[0][1], g0.pos[0][2] - g1.pos[0][2]) < 8
  if (!same) errors.push(`garrison moved on landing (${JSON.stringify(g0.pos[0])} → ${JSON.stringify(g1.pos[0])})`)
  await S(() => window.__sessiz.setSilent(false))
  await S(() => window.__sessiz.strafeNow())
  await S(() => window.__sessiz.stepGround(60 * 3))
  const w = await S(() => window.__sessiz.wing())
  console.log('wing ships', w, JSON.stringify(await S(() => window.__sessiz.wingDbg())))
  if (!(w >= 1)) errors.push('no defence wing over a hostile base')
  const f0 = await S(() => window.__sessiz.snap().fleets ?? -1)
  await S(() => window.__sessiz.board())
  const w2 = await S(() => window.__sessiz.wing())
  if (w2 !== 0) errors.push('wing did not leave the ground view after boarding')
}

await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('v24 ok')
