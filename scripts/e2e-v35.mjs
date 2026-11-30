import { chromium } from 'playwright'

// v35: gezegende bıraktığın ekip sen gemideyken yerlilerle savaşır; Jüpiter'in yerlisi Altın Anahtarlar (reisleri
// Büyük Anahtar) ve kampın yanında iki portreli savaş anıtı.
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

// 1) Jüpiter: Altın Anahtarlar, Büyük Anahtar ve anıt.
const look = await S(() => window.__sessiz.nativeLookId('jupiter'))
console.log('jupiter natives', look)
if (look !== 'anahtar') errors.push(`jupiter natives should be golden keys (${look})`)
const mon = await S(() => window.__sessiz.monumentView(5, 16))
if (!mon) errors.push('jupiter war monument missing')
await S(() => window.__sessiz.flyOverCamp('jupiter', 8, 10))
await page.waitForTimeout(800)
const kinfo = await S(() => window.__sessiz.localForms?.() ?? null)
console.log('jupiter locals', JSON.stringify(kinfo))
if (kinfo && !(kinfo.forms.includes('goldKey') && kinfo.forms.includes('goldKeyBoss'))) errors.push(`keys and the big key should live on jupiter ${JSON.stringify(kinfo)}`)
const tex = await S(() => window.__sessiz.monumentTex?.() ?? null)
console.log('monument textures', JSON.stringify(tex))
if (tex && !(tex.loaded >= 2)) errors.push(`portrait photos not loaded ${JSON.stringify(tex)}`)

// 2) Satürn: ekibi yerlilerin yanında bırak; sen gemideyken savaşırlar.
await S(() => window.__sessiz.flyOverCamp('saturn', 20, 6))
await S(() => window.__sessiz.landHere())
await page.waitForTimeout(300)
await S(() => window.__sessiz.makeSquad(10))
await S(() => window.__sessiz.boardingOpen())
await page.waitForTimeout(300)
await page.click('#board-all')
await page.waitForTimeout(300)
const n0 = await S(() => window.__sessiz.natives('saturn'))
for (let i = 0; i < 8; i++) {
  await S(() => window.__sessiz.flyOverCamp('saturn', 25, 6))
  await S(() => window.__sessiz.stepWorld(300))
}
const n1 = await S(() => window.__sessiz.natives('saturn'))
const a = await S(() => window.__sessiz.assaultInfo())
console.log('saturn natives while you watch from the ship', JSON.stringify(n0), '->', JSON.stringify(n1), 'crew', JSON.stringify(a))
if (!(n1.left < n0.left)) errors.push(`ground crew did not fight the natives while you were in the ship (${n0.left} -> ${n1.left})`)

console.log(errors.length ? errors.join('\n') : 'v35 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
