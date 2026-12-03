import { chromium } from 'playwright'

// v47: "Elçiyle konuş" adımı: savaşta olmayan bir ırk elçi gönderir (herkesle savaştaysan komşu ateşkes ister),
// elçi ateş etmez, seni bekler, konuşunca adım biter; bütün ırk gemilerinde kafanın üstünde kubbe yok; inen
// gemide pilot da iner (koltuk boş), mürettebat ölünce gemi infilak eder, sağ kalanlar binince koltuk dolar.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
const S = (fn, arg) => page.evaluate(fn, arg)
const RACES = ['earth', 'mars', 'proxima', 'alpha', 'trappist', 'k218', 'kepler186', 'gliese', 'kepler452', 'tombis']
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.god(true))

// 1) Kubbe yok: hiçbir ırkın gemisinde pilotun üstünde top yok; pilot var.
for (const r of RACES) {
  const s = await S((k) => window.__sessiz.seatKind(k), r)
  if (s.domes || s.canopyShown) errors.push(`${r}: bubble over the pilot (${JSON.stringify(s)})`)
  if (!s.pilot) errors.push(`${r}: no pilot`)
}

// 2) Elçi: savaştaki rakip değil, savaşmadığın bir ırk gelir; ateş etmez, bekler; konuşunca adım biter.
await S(() => window.__sessiz.questGo('meet'))
const e1 = await S(() => window.__sessiz.envoyInfo())
console.log('envoy', JSON.stringify(e1))
if (!e1) errors.push('no envoy for the meet step')
else if (e1.stance === 'savaş') errors.push('envoy comes from a race at war with you')
for (let i = 0; i < 12; i++) await S(() => window.__sessiz.stepWorld(60))
const e2 = await S(() => window.__sessiz.envoyInfo())
const mode2 = await S(() => window.__sessiz.mode)
console.log('envoy after 12 s', JSON.stringify(e2), 'mode', mode2)
if (!e2 || e2.state === 'leave') errors.push('envoy left before you talked')
if (mode2 === 'combat') errors.push('envoy started a fight')
if (e2 && e2.dist > (e1?.dist ?? 999)) errors.push('envoy did not come to you')
await S(() => window.__sessiz.talkEnvoy())
await S(() => window.__sessiz.encounterPick('peace'))
await S(() => window.__sessiz.closeEncounter())
await page.waitForTimeout(1500)
await S(() => window.__sessiz.stepWorld(30))
const q = await S(() => window.__sessiz.questInfo())
console.log('after talk quest', q.id)
if (q.id === 'meet') errors.push('meet step did not complete after talking to the envoy')

// Herkesle savaştaysan: komşu ırk ateşkes ister, elçisi gelir.
await S(() => window.__sessiz.warAll())
await S(() => { for (const f of window.__sessiz.fleetsInfo()) window.__sessiz.killFleet(f.id) })
await S(() => window.__sessiz.questGo('meet'))
const e3 = await S(() => window.__sessiz.envoyInfo())
console.log('envoy when at war with all', JSON.stringify(e3))
if (!e3 || e3.stance === 'savaş') errors.push('no ceasefire envoy when at war with everyone')

// 3) İnen gemi: pilot iner (koltuk boş); ekip ölünce gemi infilak eder.
await S(() => window.__sessiz.questGo('free'))
const home = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.landOnId(id), home)
await S(() => window.__sessiz.stepGround(30))
await S(() => window.__sessiz.pursuit(1, 'gliese', 3))
await S(() => window.__sessiz.stepWorld(240))
const p1 = await S(() => window.__sessiz.partyInfo())
console.log('landed party', JSON.stringify(p1.parties), 'chasers', p1.chasers)
if (!p1.parties.length) errors.push('no landing ship')
else if (p1.parties[0].pilot !== false) errors.push('landed ship still has its pilot in the seat')
const ore0 = await S(() => window.__sessiz.snap().ore ?? null)
await S(() => window.__sessiz.killChasers(99))
await S(() => window.__sessiz.stepWorld(30))
const p2 = await S(() => window.__sessiz.partyInfo())
console.log('after crew died', JSON.stringify(p2.parties))
if (p2.parties.length) errors.push('ship of the dead landing crew is still there')

// Sağ kalanlar binince koltuk dolar: yeni çıkarma, sen kalkarsın, gemi kalkar (pilot yerinde).
await S(() => window.__sessiz.pursuit(1, 'gliese', 3))
await S(() => window.__sessiz.stepWorld(240))
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.board())
await page.waitForTimeout(300)
const lift = await S(() => window.__sessiz.liftPilots ? window.__sessiz.liftPilots() : null)
console.log('lifting ships pilots', JSON.stringify(lift))
if (lift && lift.some((x) => x === false)) errors.push('ship took off with an empty seat')

// 4) Yerdeyken gezegenin üstünde bekleyen düşman filosu öylece durmaz: ~8 sn içinde iner / havadan saldırır.
await S((id) => window.__sessiz.landOnId(id), home)
await S(() => window.__sessiz.stepGround(30))
await S(() => { for (const f of window.__sessiz.fleetsInfo()) window.__sessiz.killFleet(f.id) })
await S(() => window.__sessiz.clearPartiesNow?.())
await S(() => window.__sessiz.setRelTo('trappist', -80))
await S(() => {
  window.__sessiz.fleetMeet('trappist')
})
const fl0 = await S(() => window.__sessiz.fleetsInfo().length)
for (let i = 0; i < 12; i++) await S(() => window.__sessiz.stepWorld(60))
const fl1 = await S(() => window.__sessiz.fleetsInfo().length)
const pi = await S(() => window.__sessiz.partyInfo())
console.log('idle fleet over base: fleets', fl0, '->', fl1, 'parties', pi.parties.length, 'air', pi.air)
if (fl1 >= fl0 && !pi.parties.length && !pi.air) errors.push('hostile fleet just hovered over you')

console.log(errors.length ? errors.join('\n') : 'v47 ok')
await browser.close()
