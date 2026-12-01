import { chromium } from 'playwright'

// v36: Jüpiter anıtı (büyütüldü) yanında yayayken "E — kaseti oynat"; kayıt bir kez çalar, bitince yeniden çalınır.
// Altın Anahtar sesleri yalnız Jüpiter'de; öbür gezegenlerin Garibanları eski seslerinde.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required'],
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

// Gemideyken oynat yok.
await S(() => window.__sessiz.monumentView(5, 16))
const m0 = await S(() => window.__sessiz.memorialNear())
if (m0.near || m0.btn) errors.push('memorial playback should only be offered on foot')

await S(() => window.__sessiz.goMemorial())
await page.waitForTimeout(600)
const m1 = await S(() => window.__sessiz.memorialNear())
console.log('at memorial', JSON.stringify(m1))
if (!m1.near || !m1.btn || !/kaseti oynat/.test(m1.prompt)) errors.push(`no play prompt next to the memorial ${JSON.stringify(m1)}`)
await page.keyboard.press('KeyE')
await page.waitForTimeout(400)
const m2 = await S(() => window.__sessiz.memorialNear())
console.log('after E', JSON.stringify(m2))
if (!m2.playing) errors.push('E did not start the memorial recording')
const again = await S(() => window.__sessiz.memorialPlay())
if (again) errors.push('recording should not overlap while playing')
let done = false
for (let i = 0; i < 40 && !done; i++) {
  await page.waitForTimeout(1000)
  done = !(await S(() => window.__sessiz.memorialNear())).playing
}
console.log('recording finished', done)
if (!done) errors.push('recording did not finish')
else {
  const re = await S(() => window.__sessiz.memorialPlay())
  if (!re) errors.push('could not replay after the recording ended')
}

// Sesler: Jüpiter'de anahtar sesleri.
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.flyOverCamp('jupiter', 20, 4))
await S(() => window.__sessiz.landHere())
for (let i = 0; i < 10; i++) await S(() => window.__sessiz.stepGround(60))
const sfx = await S(() => window.__sessiz.sfx())
console.log('sfx', JSON.stringify(sfx))
if (!(sfx['anahtar-keys'] > 0)) errors.push('small keys made no "keys keys" sound on jupiter')

// Anıtın çevresine üs kurulamaz; uzakta kurulur ve anıt yerinde kalır.
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.goMemorial())
await page.waitForTimeout(400)
await S(() => window.__sessiz.killLocals())
await S(() => window.__sessiz.giveEnergy(3000))
const nearBuild = await S(() => window.__sessiz.foundBase())
console.log('found base next to the memorial', nearBuild)
if (nearBuild) errors.push('a base could be founded right next to the memorial')
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.flyOverCamp('jupiter', 20, 150))
await S(() => window.__sessiz.landHere())
await page.waitForTimeout(300)
await S(() => window.__sessiz.killLocals())
const farBuild = await S(() => window.__sessiz.foundBase())
await page.waitForTimeout(300)
const shown = await S(() => window.__sessiz.monumentShown())
console.log('found base far away', farBuild, 'memorial still shown', shown)
if (!shown) errors.push('memorial disappeared after a base was founded on jupiter')

console.log(errors.length ? errors.join('\n') : 'v36 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
