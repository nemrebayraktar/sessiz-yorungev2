import { chromium } from 'playwright'

// v25: Avlu'da yalnız dev kara delik; ırklar arası görünür savaş (filo çatışması ve gezegene çıkarma, üs el değiştirir
// ya da çıkarma püskürtülür); başka ırkın gezegeninde işçiler kaynak toplar, muhafızlar üssü korur, askerler dolaşır;
// ırk ekonomisi (kaynak biriktirip harcarlar); her ilk karşılaşmada görüntülü katalog.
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
// Rehber kapısı kapalı, ama kataloglar açık kalsın (brifing açık).
await S(() => window.__sessiz.tutorial(false, true))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.skipRender(true))
// Gözlemci: bu testte oyuncu ölmesin (gemi uzun süre düşman üssünün üstünde bekliyor).
await S(() => window.__sessiz.god(true))
const closeStory = async () => {
  if (await S(() => window.__sessiz.briefingOn())) await S(() => window.__sessiz.closeBriefing())
  for (let i = 0; i < 6; i++) {
    if (!(await S(() => window.__sessiz.storyText()))) return
    await S(() => document.getElementById('story-go')?.click())
    await page.waitForTimeout(150)
  }
}

// 1) Ekonomi: ırklar kaynak biriktirir ve harcar.
await S(() => window.__sessiz.botTick(6))
const st = await S(() => window.__sessiz.botStock())
console.log('bot stock', JSON.stringify(st))
if (Object.keys(st).length < 6) errors.push('bots have no economy')

// 2) Avlu: yalnız dev kara delik.
await S(() => window.__sessiz.jump('avlu'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'avlu' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
const holes = await S(() => window.__sessiz.holesHere())
console.log('avlu holes', holes)
if (holes.length !== 1 || holes[0] < 1000) errors.push(`avlu should have only the giant hole (${holes})`)
// Avlu sesi: girince tema, çok kısık kara delik; yaklaştıkça kara delik yükselir, müziği bastırır; uzaklaşınca iner.
await page.waitForTimeout(1500)
const m0 = await S(() => window.__sessiz.avluMix())
const hold = async (k, ms) => {
  for (let t = 0; t < ms; t += 250) {
    await S((x) => window.__sessiz.nearHole(x), k)
    await page.waitForTimeout(250)
  }
}
await hold(1.4, 7000)
const m1 = await S(() => window.__sessiz.avluMix())
await hold(5, 5000)
const m2 = await S(() => window.__sessiz.avluMix())
console.log('avlu mix', JSON.stringify(m0), JSON.stringify(m1), JSON.stringify(m2))
if (!(m0.theme > 0.4 && m0.hole < 0.2 && m0.duck === 0)) errors.push(`avlu arrival mix wrong ${JSON.stringify(m0)}`)
if (!(m1.hole > m0.hole + 0.3 && m1.theme < m0.theme * 0.6)) errors.push(`black hole sound did not rise near the hole ${JSON.stringify(m1)}`)
if (!(m2.hole < m1.hole)) errors.push(`black hole sound did not fall when leaving ${JSON.stringify(m2)}`)

// 3) Başka ırkın gezegeni gemiden: işçiler kazar/taşır, muhafızlar, askerler; ilk görüşte katalog.
await S(() => window.__sessiz.jump('proxima'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'proxima' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
await S(() => window.__sessiz.clearFleetsNow())
await S(() => window.__sessiz.noTalk(true))
await S(() => window.__sessiz.flyTo('proxima-ev', 300))
await S(() => window.__sessiz.stepWorld(20))
let story = ''
for (let i = 0; i < 10 && !story; i++) {
  await S(() => window.__sessiz.stepWorld(10))
  story = await S(() => window.__sessiz.storyText())
}
console.log('first sight catalog', story, await S(() => window.__sessiz.storyShot()))
if (!/Katalog/.test(story)) errors.push('no catalog when first seeing a race base')
if (!(await S(() => window.__sessiz.storyShot()))) errors.push('catalog card has no picture')
await closeStory()
const kinds = await S(() => window.__sessiz.garrisonKinds())
console.log('garrison kinds', JSON.stringify(kinds))
if (!kinds.worker) errors.push('no workers on the enemy base')
if (!Object.keys(kinds).some((k) => k !== 'worker' && k !== 'settler')) errors.push('no heroes/guards on the enemy base')
await closeStory()
for (let i = 0; i < 10; i++) {
  await S(() => window.__sessiz.stepWorld(60))
  await closeStory()
}
console.log('mode while watching', JSON.stringify(await S(() => ({ m: window.__sessiz.mode, read: window.__sessiz.readingOpen(), enc: window.__sessiz.encounterOpen(), brief: window.__sessiz.briefingOn(), cine: window.__sessiz.cineOn() }))))
const jobs = await S(() => window.__sessiz.workerJobs())
console.log('worker jobs', jobs)
if (!jobs.some((j) => j === 'dig' || j === 'back')) errors.push(`workers do not gather resources (${jobs})`)
console.log('after catalog', JSON.stringify(await S(() => ({ m: window.__sessiz.mode, read: window.__sessiz.readingOpen(), enc: window.__sessiz.encounterOpen(), brief: window.__sessiz.briefingOn(), cine: window.__sessiz.cineOn() }))))

// 4) Görünür çıkarma: Kızıllar Gölgelerin üssüne asker indirir; savaşırlar; üs ya düşer ya çıkarma püskürtülür.
await S(() => window.__sessiz.flyTo('proxima-ev', 120))
await S(() => window.__sessiz.stepWorld(10))
const started = await S(() => window.__sessiz.forceGroundWar('proxima-ev', 'gliese'))
if (!started) errors.push('ground war did not start on the focused planet')
let gw = null
let maxInv = 0
let ended = false
for (let i = 0; i < 90; i++) {
  await S(() => window.__sessiz.stepWorld(60))
  await closeStory()
  gw = await S(() => window.__sessiz.groundWarInfo())
  if (i < 4) console.log('gw tick', i, JSON.stringify(gw), JSON.stringify(await S(() => ({ m: window.__sessiz.mode, read: window.__sessiz.readingOpen(), story: window.__sessiz.storyText(), q: window.__sessiz.catalogQueue(), sg: window.__sessiz.unitsDbg().shipGround, f: window.__sessiz.unitsDbg().focus, layer: window.__sessiz.snap().layer }))))
  maxInv = Math.max(maxInv, gw.invaders)
  if (!gw.on) {
    ended = true
    break
  }
}
const after = await S(() => window.__sessiz.worldColonies().find((c) => c.id === 'proxima-ev'))
console.log('ground war', JSON.stringify(gw), 'max invaders', maxInv, 'owner now', after?.owner)
if (!(maxInv >= 3)) errors.push('no invaders landed')
if (!ended) errors.push('ground war never resolved')

// 5) Filo çatışması: iki ırkın filosu yan yana gelince birbirine girer.
await S(() => window.__sessiz.flyTo('proxima-ev', 900))
await S(() => window.__sessiz.clearFleetsNow())
await S(() => window.__sessiz.duelTest('mars', 'kepler452'))
const d0 = await S(() => window.__sessiz.fleetCounts('mars', 'kepler452'))
for (let i = 0; i < 15; i++) {
  await S(() => window.__sessiz.stepWorld(60))
  await closeStory()
}
const d1 = await S(() => window.__sessiz.fleetCounts('mars', 'kepler452'))
console.log('duel', d0, '->', d1)
const sum = (l) => l.reduce((n, x) => n + Number(x.split(':')[1]), 0)
if (!(sum(d1) < sum(d0))) errors.push('rival fleets did not fight')

// 6) Uzayda düşman filo ateş eder (çevrende dönerken de).
await S(() => window.__sessiz.god(false))
await S(() => window.__sessiz.clearFleetsNow())
await S(() => window.__sessiz.warWith('gliese'))
await S(() => window.__sessiz.fleetMeet('gliese'))
for (let i = 0; i < 20 && !(await S(() => window.__sessiz.snap().alive > 0)); i++) await S(() => window.__sessiz.stepWorld(20))
const v0 = await S(() => window.__sessiz.snap())
for (let i = 0; i < 6; i++) await S(() => window.__sessiz.stepWorld(60))
const v1 = await S(() => window.__sessiz.snap())
console.log('space fight', v0.alive, (v0.hull + v0.shield).toFixed(0), '->', (v1.hull + v1.shield).toFixed(0))
if (!(v0.alive > 0)) errors.push('war fleet did not engage')
else if (!(v1.hull + v1.shield < v0.hull + v0.shield - 3)) errors.push('enemy ships did not shoot in space')
await S(() => window.__sessiz.wipe())
await S(() => window.__sessiz.god(true))
await S(() => window.__sessiz.stepWorld(30))

// 7) Karakterin canı gemiden ayrı: yaya hasarı gövdeyi değil canı düşürür; kendiliğinden %60'a dolar; biterse gemine çekilirsin.
await S(() => window.__sessiz.god(false))
await S(() => window.__sessiz.landOnId('proxima-ev'))
await page.waitForTimeout(300)
await S(() => window.__sessiz.setSilent(true))
const h0 = await S(() => window.__sessiz.vitals())
await S(() => window.__sessiz.footHurtNow(30))
const h1 = await S(() => window.__sessiz.vitals())
console.log('foot hurt', JSON.stringify(h0), '->', JSON.stringify(h1))
if (!(h1.hp < h0.hp) || h1.hull !== h0.hull) errors.push('foot damage still hits the ship hull')
if (h1.label !== 'Can') errors.push(`foot HUD does not show character health (${h1.label})`)
await S(() => window.__sessiz.setHp(20))
const hr = await S(() => window.__sessiz.footHealNow(80))
console.log('self heal to', hr)
if (!(hr > 50 && hr <= 61)) errors.push(`self heal should stop near 60% (${hr})`)
// Tersane onarımı.
await S(() => window.__sessiz.setHullFrac(0.5))
await S(() => window.__sessiz.giveEnergy(500))
const rp = await S(() => window.__sessiz.repairNow())
const hv = await S(() => window.__sessiz.vitals())
if (!rp || hv.hull < hv.hullMax) errors.push(`ship repair failed (${JSON.stringify(hv)})`)

// 8) Can biterse: kendi üssünde her inişte bir kez kurtarılırsın; ikinci kez (ya da başka yerde) ölürsün.
const mine = await S(() => window.__sessiz.worldColonies().find((c) => c.mine)?.id)
await S(() => window.__sessiz.board())
await page.waitForTimeout(300)
await S(() => window.__sessiz.jump(window.__sessiz.worldColonies().find((c) => c.mine).universe))
await page.waitForFunction(() => !window.__sessiz.snap().fading, null, { timeout: 60000 })
await page.waitForTimeout(2500)
await S((id) => window.__sessiz.landOnId(id), mine)
await page.waitForTimeout(400)
await S(() => window.__sessiz.footHurtNow(400))
const r1 = await S(() => ({ layer: window.__sessiz.snap().layer, mode: window.__sessiz.mode, v: window.__sessiz.vitals() }))
console.log('rescued at base', JSON.stringify(r1))
if (r1.mode === 'gameover' || r1.layer !== 'foot' || !(r1.v.hp > 0)) errors.push(`first fall at own base should rescue ${JSON.stringify(r1)}`)
await S(() => window.__sessiz.footHurtNow(400))
await page.waitForTimeout(1500)
const r2 = await S(() => window.__sessiz.mode)
console.log('second fall', r2)
if (r2 !== 'gameover') errors.push(`second fall should end the run (${r2})`)

await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('v25 ok')
