import { chromium } from 'playwright'

// v40: kesintisiz gemi savaşı (F'siz): savaştaki filo tanıyıp ateş açar (diyalog yok), barıştaki filo zorla
// konuşturmaz (I ile konuşulur), ateş edince çatışma başlar; kazanan kovalar, kaybeden çekilir; ırk pilotları
// kokpitte; barıştaki üsse inince kahraman yetenek basmaz, savaştaysa senin gözünden yazar.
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
  window.__sessiz.pick('kepler452')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
await S(() => window.__sessiz.devRevealAll())
const home = await S(() => window.__sessiz.worldColonies().find((c) => c.mine && c.home)?.id)
await S((id) => window.__sessiz.flyTo(id, 120), home)
const killAll = () => S(() => { window.__sessiz.killEnemies(99); window.__sessiz.stepWorld(2); for (const f of window.__sessiz.fleetsInfo()) window.__sessiz.killFleet(f.id) })
await killAll()

// 1) Barıştaki (gergin) ırkın avlayan filosu: zorla diyalog yok, seni durdurmak ister; I ile konuşursun.
await S(() => window.__sessiz.devRel('earth', 0))
let fid = await S(() => window.__sessiz.fleetNearMe('earth', 3, 60))
await S((id) => window.__sessiz.fleetTo(id, 20, 'hunt'), fid)
await S(() => window.__sessiz.stepWorld(20))
let meta = await S((id) => window.__sessiz.fleetMeta(id), fid)
const enc0 = await S(() => window.__sessiz.encounterOpen())
const fight0 = (await S(() => window.__sessiz.fleeInfo())).alive
console.log('tense fleet near', JSON.stringify(meta), 'dialog', enc0, 'fight', fight0)
if (enc0) errors.push('encounter dialog forced on a non-war fleet')
if (fight0) errors.push('non-war fleet started a fight by itself')
if (!meta || meta.hailT == null) errors.push('tense fleet did not hail')
if (meta?.seats < 1) errors.push('fleet ships have no race pilots')
await page.keyboard.press('KeyI')
await page.waitForTimeout(300)
const enc1 = await S(() => window.__sessiz.encounterOpen())
console.log('after I', enc1)
if (!enc1) errors.push('I did not open the talk dialog')
await S(() => window.__sessiz.closeEncounter())
await page.waitForTimeout(200)
// Görmezden gelirsen çekilir.
await killAll()
fid = await S(() => window.__sessiz.fleetNearMe('earth', 3, 60))
await S((id) => window.__sessiz.fleetTo(id, 20, 'hunt'), fid)
for (let i = 0; i < 20; i++) await S(() => window.__sessiz.stepWorld(60))
meta = await S((id) => window.__sessiz.fleetMeta(id), fid)
console.log('ignored hail', JSON.stringify(meta))
if (meta && meta.state !== 'leave') errors.push('ignored fleet did not leave')

// 2) F savaş dışında çatışma başlatmaz; ateş edince başlar (barış bozulur).
await killAll()
await S(() => window.__sessiz.devRel('mars', 30))
fid = await S(() => window.__sessiz.fleetNearMe('mars', 3, 40))
await S((id) => window.__sessiz.fleetTo(id, 40, 'patrol'), fid)
await page.keyboard.press('KeyF')
await S(() => window.__sessiz.stepWorld(5))
const f1 = (await S(() => window.__sessiz.fleeInfo())).alive
if (f1) errors.push('F still starts a fight outside combat')
await S((id) => window.__sessiz.fleetTo(id, 25, 'patrol'), fid)
await S((id) => window.__sessiz.shootAtFleet(id), fid)
for (let i = 0; i < 6; i++) await S(() => window.__sessiz.stepWorld(5))
const f2 = await S(() => window.__sessiz.fleeInfo())
const marsSt = await S(() => window.__sessiz.devRaces().find((r) => r.id === 'mars').stance)
const seats = await S(() => window.__sessiz.enemySeats())
console.log('shot peaceful fleet', JSON.stringify(f2), 'stance', marsSt, 'pilots', JSON.stringify(seats))
if (!f2.alive) errors.push('shooting a fleet did not start a fight')
if (marsSt !== 'savaş') errors.push('shooting a peaceful fleet did not break peace')
if (!seats.length || seats.some((n) => n < 1)) errors.push('enemy ships lack race pilots')
await S(() => window.__sessiz.killEnemies(99))
await S(() => window.__sessiz.stepWorld(5))

// 3) Savaştaki filo: diyalog yok, menzile girince (70) kendiliğinden çatışma.
await killAll()
await S(() => window.__sessiz.devWar('gliese'))
fid = await S(() => window.__sessiz.fleetNearMe('gliese', 4, 60))
await S((id) => window.__sessiz.fleetTo(id, 60, 'hunt'), fid)
await S(() => window.__sessiz.stepWorld(10))
const w1 = await S(() => window.__sessiz.fleeInfo())
const encW = await S(() => window.__sessiz.encounterOpen())
console.log('war fleet at 60', JSON.stringify(w1), 'dialog', encW)
if (!w1.alive) errors.push('war fleet did not engage at range')
if (encW) errors.push('war fleet opened a dialog')

// 4) Kazanırlarken kaçarsan iz sürerler (aynı ırk).
await S(() => window.__sessiz.god(false))
await S(() => { const v = window.__sessiz.vitals(); window.__sessiz.hurtShip(v.hullMax * 0.85) })
await S(() => window.__sessiz.god(true))
const win = await S(() => window.__sessiz.foeWinning())
await S(() => window.__sessiz.moveAway(450))
await S(() => window.__sessiz.stepWorld(3))
const after = await S(() => window.__sessiz.fleetsInfo())
console.log('escape: foe winning', win, 'fleets', JSON.stringify(after))
const left = after.find((f) => f.fac === 'gliese')
if (!left) errors.push('escaped fight did not leave a gliese fleet')
else if (win && left.state === 'leave') errors.push('winning foe did not chase')

// 5) Eşlik gemilerinde pilot.
await S(() => window.__sessiz.makeSquad?.(14))
await S(() => window.__sessiz.stepWorld(5))
const es = await S(() => window.__sessiz.escortSeats())
console.log('escort pilots', JSON.stringify(es))
if (es.length && es.some((n) => n < 1)) errors.push('escort ships lack pilots')

// 6) Barıştaki üsse inince kahraman yetenek basmaz; savaştaysa senin gözünden yazar.
await killAll()
await S(() => window.__sessiz.god(true))
const kc = await S(() => window.__sessiz.worldColonies().find((c) => c.owner === 'earth') ?? null)
if (kc) {
  await S(() => window.__sessiz.devRel('earth', 20))
  if ((await S(() => window.__sessiz.snap().universe)) !== kc.universe) {
    await S((u) => window.__sessiz.jump(u), kc.universe)
    await page.waitForFunction((u) => window.__sessiz.snap().universe === u && !window.__sessiz.snap().fading, kc.universe, { timeout: 60000 })
  }
  await S((id) => window.__sessiz.landOnId(id), kc.id)
  await page.waitForTimeout(600)
  await S(() => window.__sessiz.stepWorld(30))
  const peace = await S(() => window.__sessiz.foeSkillTry())
  console.log('peace hero skill', peace)
  if (/kahramanı/.test(peace)) errors.push('hero used a skill on you while at peace')
  await S(() => window.__sessiz.devWar('earth'))
  const war = await S(() => window.__sessiz.foeSkillTry())
  console.log('war hero skill', war)
  if (war !== 'no-hero' && !/kahramanı .*(sen −\d+ can|sana ulaşmadı)/.test(war)) errors.push(`hero skill text not from your view: ${war}`)
}

console.log(errors.length ? errors.join('\n') : 'v40 ok')
await browser.close()
