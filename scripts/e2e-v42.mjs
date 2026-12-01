import { chromium } from 'playwright'

// v42: kokpitte ırkın gerçek karakteri (LOD), F kilidi atışı ve roketi hedefe götürür, çatışma başlarken düşman
// gemileri haritadaki filo gemilerinin yerinden doğar (ışınlanmaz).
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

// 1) Çatışma başlarken düşman gemileri filonun gemilerinin yerinden doğar.
await S(() => window.__sessiz.devWar('gliese'))
const fid = await S(() => window.__sessiz.fleetNearMe('gliese', 3, 110))
const peek = await S((id) => window.__sessiz.engagePeek(id), fid)
console.log('engage', JSON.stringify(peek))
if (!peek) errors.push('no fleet to engage')
else {
  if (peek.ships !== peek.foes) errors.push(`map shows ${peek.ships} ships but ${peek.foes} enemies appear`)
  if (peek.maxGap > 0.5) errors.push(`enemy ships jumped from their map spots (${peek.maxGap})`)
  if (peek.minToMe < 60) errors.push('an enemy appeared right next to the player')
}
// Bir saniye sonra dağılmış ama sıçramamış olmalılar.
await S(() => window.__sessiz.stepWorld(60))

// 2) Pilot: ırkın gerçek karakteri, ayrıntılı ve sade iki seviye + boş.
const pd = await S(() => window.__sessiz.pilotDetail())
console.log('pilot', JSON.stringify(pd))
if (!pd || pd.meshes < 12) errors.push(`enemy pilot is not a detailed race character (${pd?.meshes})`)
if (pd && pd.levels < 3) errors.push('pilot has no distance levels')

// 3) F kilidi: normal modda 10° sapık bakışta da atış hedefe gider; kilitsizken gitmez.
const lockL = await S(() => window.__sessiz.lockAimProbe(10, 'laser'))
const lockR = await S(() => window.__sessiz.lockAimProbe(7, 'rocket'))
const free = await S(() => window.__sessiz.aimProbe(10, false))
console.log('lock aim laser', JSON.stringify(lockL), 'rocket', JSON.stringify(lockR), 'no lock', JSON.stringify(free))
if (!lockL?.assisted || lockL.toTarget > 4) errors.push('lock does not steer laser shots to the target')
if (!lockR?.assisted || lockR.toTarget > 4) errors.push('lock does not aim rockets at the target')
if (free?.assisted && free.offDeg > 3) errors.push('unlocked shots are bent too much')

// 4) Güdümlü roket: yana kayan hedefe 12° yanlış atılsa da kilitliyse vurur; kilitsizse ıskalar.
let hitL = 0
let hitN = 0
for (let i = 0; i < 3; i++) {
  if ((await S(() => window.__sessiz.lockRocketProbe(90, 25, 12, true)))?.hit) hitL++
  if ((await S(() => window.__sessiz.lockRocketProbe(90, 25, 12, false)))?.hit) hitN++
}
console.log('rocket hits locked', hitL, 'unlocked', hitN)
if (hitL < 3) errors.push(`locked rockets missed (${hitL}/3)`)
if (hitN > 0) errors.push('unlocked rocket homed in normal mode')
// Menzil dışındaki hedefe kilitli roket de ulaşmaz.
const far = await S(() => window.__sessiz.lockRocketProbe(240, 0, 0, true))
console.log('locked far target', JSON.stringify(far))
if (far?.hit) errors.push('locked rocket reached a target beyond rocket range')

// 5) Eşlik gemisinde de kendi ırkının pilotu.
await S(() => window.__sessiz.killEnemies(99))
await S(() => window.__sessiz.makeSquad?.(14))
await S(() => window.__sessiz.stepWorld(5))
const es = await S(() => window.__sessiz.escortSeats())
console.log('escort pilots', JSON.stringify(es))
if (es.length && es.some((n) => n < 1)) errors.push('escort ships lack pilots')

console.log(errors.length ? errors.join('\n') : 'v42 ok')
await browser.close()
