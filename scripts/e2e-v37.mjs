import { chromium } from 'playwright'

// v37: ittifak sistemi senaryoları. Dost üste onarım ve taret dokunulmazlığı; savaşa çağrı (kabul / ret, ittifak
// bozulması; seni çağırırlar, sen çağırırsın); asker ödünç (kabul, ret, karşı teklif, gerçek yolculuk, fetih payı
// verildi / reddedildi, süre doldu → tazminat ödendi / reddedildi, yolda düştü); ırklar arası ödünç; ittifaktan
// ayrılma; dost üste onarım (bot filosu); süpersonik atılım.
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
const G = () => S(() => window.__sessiz.ally())
const K = async (id) => (await G()).contracts.find((k) => k.id === id)
const step = (sec) => S((n) => window.__sessiz.warAdvance(n), sec)
const fail = (m) => {
  errors.push(m)
  console.log('  ✖', m)
}
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
const world = await S(() => window.__sessiz.worldColonies())
const homeOf = (f) => world.find((c) => c.owner === f && c.home)
const rv = await S(() => window.__sessiz.rivalInfo())
const post = rv.post.find((p) => p.uni === 'gunes')
const me = 'earth'

// --- 1) Dost üste iniş: onarım, üs kurulamaz, taretler ateş etmez.
console.log('1) dost üste onarım')
await S(() => window.__sessiz.setPact('earth', 'mars', true))
await S(() => window.__sessiz.god(false))
await S((id) => window.__sessiz.flyTo(id, 60), post.id)
const hp0 = await S(() => window.__sessiz.shipHull())
for (let i = 0; i < 4; i++) await S(() => window.__sessiz.stepWorld(60))
const hp1 = await S(() => window.__sessiz.shipHull())
console.log('  hull over friendly base', hp0.hull, '->', hp1.hull)
if (hp1.hull < hp0.hull) fail('friendly base turrets shot your ship')
await S(() => window.__sessiz.hurtShip(140))
const hurt = await S(() => window.__sessiz.shipHull())
await S((id) => window.__sessiz.landOnId(id), post.id)
await page.waitForTimeout(400)
const healed = await S(() => window.__sessiz.shipHull())
const vit0 = await S(() => window.__sessiz.vitals())
for (let i = 0; i < 4; i++) await S(() => window.__sessiz.stepGround(60))
const vit1 = await S(() => window.__sessiz.vitals())
const made = await S(() => window.__sessiz.foundBase())
console.log('  hull', hurt.hull, '->', healed.hull, '/', healed.max, '· foot hp', vit0.hp, '->', vit1.hp, '· found base', made)
if (!(healed.hull > hurt.hull && healed.hull >= healed.max - 1)) fail('ship not repaired at friendly base')
if (vit1.hp < vit0.hp) fail('friendly ground turrets/units hurt you')
if (made) fail('could found a base on a friendly colony')
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.god(true))
await S(() => window.__sessiz.setPact('earth', 'mars', false))
await S(() => window.__sessiz.setRelTo('mars', -60))

// --- 2) Irklar arası savaşa çağrı: kabul (ortak düşman) ve ret (iki dostu birden vurmaz → ittifak bozulur).
console.log('2) savaşa çağrı (ırklar)')
await S(() => window.__sessiz.setPact('k218', 'kepler186', true))
await S(() => window.__sessiz.setRelBetween('kepler186', 'gliese', -60))
await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), homeOf('kepler186').id)
await S(() => window.__sessiz.declareWar('gliese', 'k218'))
let g = await G()
const call1 = g.calls.find((c) => c.from === 'k218' && c.to === 'kepler186' && c.foe === 'gliese')
if (!call1) fail('attacked race did not call its ally')
for (let i = 0; i < 60 && (await G()).calls.some((c) => c.id === call1?.id); i++) await step(1)
const joined = await S(() => window.__sessiz.atWarWith('kepler186', 'gliese'))
console.log('  kepler186 joined vs gliese:', joined)
if (!joined) fail('ally with a common foe should accept the call')
// Ret: alpha hem trappist hem proxima ile müttefik; proxima trappist'e saldırır → alpha reddeder.
await S(() => window.__sessiz.setPact('alpha', 'trappist', true))
await S(() => window.__sessiz.setPact('alpha', 'proxima', true))
await S(() => window.__sessiz.setRelBetween('alpha', 'trappist', 24))
await S(() => window.__sessiz.declareWar('proxima', 'trappist'))
g = await G()
const call2 = g.calls.find((c) => c.from === 'trappist' && c.to === 'alpha')
for (let i = 0; i < 60 && (await G()).calls.some((c) => c.id === call2?.id); i++) await step(1)
const r2 = await S(() => window.__sessiz.relBetween('alpha', 'trappist'))
const still = await S(() => window.__sessiz.alliedWith('alpha', 'trappist'))
const hist2 = await S(() => window.__sessiz.raceHistoryOf('alpha'))
console.log('  alpha refused (pact with foe): rel', r2, 'still allied', still)
if (!call2) fail('trappist did not call alpha')
if (await S(() => window.__sessiz.atWarWith('alpha', 'proxima'))) fail('alpha joined a war against its own ally')
if (still) fail('refusing the call with low relation should break the alliance')
if (!JSON.stringify(hist2).includes('reddetti')) fail('refusal not in race history')

// --- 3) Seni çağırırlar: kabul et → ortak savaş; reddet → ilişki düşer.
console.log('3) seni çağırırlar')
await S(() => window.__sessiz.setPact('earth', 'k218', true))
await S(() => window.__sessiz.setPact('earth', 'kepler452', true))
await S(() => window.__sessiz.declareWar('proxima', 'k218'))
g = await G()
const myCall = g.calls.find((c) => c.to === me && c.from === 'k218')
const html = await S(() => window.__sessiz.diploHtml())
if (!myCall) fail('your ally did not call you to war')
if (!/Senden yanıt bekleyenler/.test(html) || !/savaşa çağırıyor/.test(html)) fail('call not shown on the diplomacy screen')
if (myCall) await S((id) => window.__sessiz.answerCall(id, true), myCall.id)
const meVsProx = await S(() => window.__sessiz.atWarWith('earth', 'proxima'))
console.log('  accepted → at war with proxima:', meVsProx)
if (!meVsProx) fail('accepting the call should put you at war')
await S(() => window.__sessiz.setRelTo('kepler452', 58))
await S(() => window.__sessiz.setPact('gliese', 'kepler452', false))
await S(() => window.__sessiz.callAllies('kepler452', 'gliese'))
g = await G()
const myCall2 = g.calls.find((c) => c.to === me && c.from === 'kepler452')
if (myCall2) await S((id) => window.__sessiz.answerCall(id, false), myCall2.id)
const goldAlly = await S(() => window.__sessiz.alliedWith('earth', 'kepler452'))
console.log('  refused kepler452 → still allied:', goldAlly)
if (!myCall2) fail('kepler452 did not call you')
if (goldAlly) fail('refusing your ally (low relation) should break the alliance')

// --- 4) Sen çağırırsın: savaştığın Marslılara karşı müttefiklerini çağır.
console.log('4) sen çağırırsın')
await S(() => window.__sessiz.setPact('earth', 'alpha', true))
const nCall = await S(() => window.__sessiz.callAllies('earth', 'mars'))
for (let i = 0; i < 60 && (await G()).calls.some((c) => c.from === me); i++) await step(1)
const answered = await S(() => [window.__sessiz.atWarWith('k218', 'mars'), window.__sessiz.atWarWith('alpha', 'mars')])
console.log('  called', nCall, 'joined (k218, alpha):', answered)
if (!nCall) fail('could not call your allies')

// --- 5) Asker ödünç: kabul, gerçek yolculuk, fetih payı verildi.
console.log('5) asker ödünç (sen alırsın)')
await S(() => window.__sessiz.setPact('earth', 'alpha', true))
await S(() => window.__sessiz.setRelTo('alpha', 80))
await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), homeOf('alpha').id)
const myHome = world.find((c) => c.mine && c.home)
await S((id) => window.__sessiz.setColony(id, { pop: 10 }), myHome.id)
// Zayıfa asker verilmez: savaşın yalnız Marslılarla (rakip) olsun; Proxima ile barış.
await S(() => window.__sessiz.setRelTo('proxima', 20))
await S(() => window.__sessiz.setRelTo('mars', -60))
await S(() => window.__sessiz.giveEnergy(3000))
const weakFirst = await S(() => [window.__sessiz.partyPower('earth'), window.__sessiz.partyPower('proxima'), window.__sessiz.partyPower('mars')])
console.log('  power me/proxima/mars', weakFirst)
const pop0 = (await S((id) => window.__sessiz.colonyOf(id), myHome.id)).pop
const loanId = await S(() => window.__sessiz.askTroops('alpha', 10, 3))
if (!loanId) fail('could not ask for troops')
for (let i = 0; i < 40 && (await K(loanId))?.state === 'ask'; i++) await step(1)
let k = await K(loanId)
console.log('  decision', k?.state, k?.note ?? '')
if (k?.state === 'offer') {
  await S((id) => window.__sessiz.answerLoan(id, 'accept'), loanId)
  k = await K(loanId)
}
if (k?.state !== 'travel') fail(`loan not travelling (${k?.state} ${k?.note ?? ''})`)
const sInfo = k?.sortie ? await S((id) => window.__sessiz.sortieOf(id), k.sortie) : null
console.log('  sortie', JSON.stringify(sInfo))
if (!sInfo || sInfo.kind !== 'loan') fail('loaned troops should travel as a real sortie')
for (let i = 0; i < 300 && (await K(loanId))?.state === 'travel'; i++) await step(2)
k = await K(loanId)
const pop1 = (await S((id) => window.__sessiz.colonyOf(id), myHome.id)).pop
console.log('  arrived', k?.state, 'pop', pop0, '->', pop1)
if (k?.state !== 'active' || !(pop1 >= pop0 + k.troops - 0.01)) fail(`loan did not arrive / join (${k?.state}, ${pop0} -> ${pop1})`)
// Fetihler: iki dış koloni senin olsun (pay olarak biri verilecek).
const spare = (await S(() => window.__sessiz.worldColonies())).filter((c) => !c.mine && !c.tutorial && ['tombis', 'trappist', 'k218'].includes(c.owner)).slice(0, 3)
for (const c of spare) {
  await S((id) => window.__sessiz.setColony(id, { owner: 'earth' }), c.id)
  await S((id) => window.__sessiz.noteConquest('earth', id), c.id)
}
await step(1)
k = await K(loanId)
console.log('  after conquests', k?.state, k?.won)
if (k?.state !== 'due') fail(`conquests did not make the share due (${k?.state})`)
const give = spare[0]
await S(([id, pid]) => window.__sessiz.answerLoan(id, 'give', pid), [loanId, give.id])
const given = await S((id) => window.__sessiz.colonyOf(id), give.id)
k = await K(loanId)
console.log('  gave', give.id, '→ owner', given?.owner, 'state', k?.state)
if (given?.owner !== 'alpha' || k?.state !== 'done') fail('share planet not handed over')

// --- 6) Ret ve karşı teklif.
console.log('6) ret ve karşı teklif')
await S(() => window.__sessiz.setPact('earth', 'trappist', true))
for (const c of (await S(() => window.__sessiz.worldColonies())).filter((c) => c.owner === 'trappist')) await S((id) => window.__sessiz.setColony(id, { pop: 3 }), c.id)
const lowId = await S(() => window.__sessiz.askTroops('trappist', 10, 3))
for (let i = 0; i < 40 && (await K(lowId))?.state === 'ask'; i++) await step(1)
const low = await K(lowId)
console.log('  weak lender:', low?.state, low?.note)
if (low?.state !== 'refused' || !/az/.test(low?.note ?? '')) fail(`weak lender should refuse (few troops) ${low?.state} ${low?.note}`)
await S(() => window.__sessiz.setPact('earth', 'gliese', true))
await S(() => window.__sessiz.setRelTo('gliese', 56))
for (const c of world.filter((c) => c.owner === 'gliese')) await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 4 }), c.id)
const cntId = await S(() => window.__sessiz.askTroops('gliese', 20, 5))
for (let i = 0; i < 40 && (await K(cntId))?.state === 'ask'; i++) await step(1)
const cnt = await K(cntId)
console.log('  greedy lender:', cnt?.state, cnt?.counter, cnt?.note)
if (cnt?.state !== 'offer' && cnt?.state !== 'travel') fail(`big ask should get a counter-offer or a deal ${cnt?.state} ${cnt?.note}`)
if (cnt?.state === 'offer') {
  await S((id) => window.__sessiz.answerLoan(id, 'refuse'), cntId)
  if ((await K(cntId))?.state !== 'refused') fail('declining a counter-offer should close it')
}

// --- 7) Başarısızlık: süre doldu → tazminat (öde) ; payı reddet → ilişki çöker.
console.log('7) süre doldu, tazminat')
await S(() => window.__sessiz.setPact('earth', 'kepler186', true))
await S(() => window.__sessiz.setRelTo('kepler186', 80))
for (const c of world.filter((c) => c.owner === 'kepler186')) await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), c.id)
const fId = await S(() => window.__sessiz.askTroops('kepler186', 5, 2))
for (let i = 0; i < 40 && (await K(fId))?.state === 'ask'; i++) await step(1)
if ((await K(fId))?.state === 'offer') await S((id) => window.__sessiz.answerLoan(id, 'accept'), fId)
for (let i = 0; i < 300 && (await K(fId))?.state === 'travel'; i++) await step(2)
if ((await K(fId))?.state !== 'active') fail(`second loan not active (${(await K(fId))?.state})`)
await S(() => window.__sessiz.allyClockAdd(1000))
await step(1)
let f = await K(fId)
console.log('  after deadline', f?.state, f?.note)
if (f?.state !== 'failed') fail('missed deadline should fail the contract')
await S(() => window.__sessiz.giveEnergy(500))
await S((id) => window.__sessiz.answerLoan(id, 'pay'), fId)
f = await K(fId)
console.log('  paid:', f?.note, 'still allied', await S(() => window.__sessiz.alliedWith('earth', 'kepler186')))
if (!/ödendi/.test(f?.note ?? '')) fail('compensation not paid')

// --- 8) Irklar arası ödünç: gerçek yolculuk, fetih, pay (verildi ya da reddedildi), yolda düştü.
console.log('8) ırklar arası ödünç')
await S(() => window.__sessiz.setPact('gliese', 'proxima', true))
await S(() => window.__sessiz.setRelBetween('gliese', 'proxima', 80))
await S(() => window.__sessiz.declareWar('gliese', 'k218'))
for (const c of world.filter((c) => c.owner === 'proxima')) await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), c.id)
const bId = await S(() => window.__sessiz.requestLoan('gliese', 'proxima', 10, 2, 'k218'))
for (let i = 0; i < 40 && (await K(bId))?.state === 'ask'; i++) await step(1)
let b = await K(bId)
console.log('  bot loan decision', b?.state, b?.note ?? '')
if (b?.state === 'travel') {
  const s0 = await S((id) => window.__sessiz.sortieOf(id), b.sortie)
  await step(2)
  const s1 = await S((id) => window.__sessiz.sortieOf(id), b.sortie)
  console.log('  travelling', JSON.stringify(s0), '→', JSON.stringify(s1))
  for (let i = 0; i < 400 && (await K(bId))?.state === 'travel'; i++) await step(2)
  b = await K(bId)
  if (b?.state !== 'active') fail(`bot loan did not arrive (${b?.state})`)
  const gl = (await S(() => window.__sessiz.worldColonies())).filter((c) => c.owner === 'gliese' && !c.home)
  const victims = (await S(() => window.__sessiz.worldColonies())).filter((c) => !c.mine && !c.tutorial && !['gliese', 'proxima'].includes(c.owner)).slice(0, 2)
  for (const c of victims) {
    await S((id) => window.__sessiz.setColony(id, { owner: 'gliese' }), c.id)
    await S((id) => window.__sessiz.noteConquest('gliese', id), c.id)
  }
  for (let i = 0; i < 30 && ['active', 'due'].includes((await K(bId))?.state); i++) await step(1)
  b = await K(bId)
  console.log('  bot share:', b?.state, b?.owed, b?.note ?? '', 'rel', await S(() => window.__sessiz.relBetween('gliese', 'proxima')))
  if (!['done', 'refused'].includes(b?.state)) fail(`bot share not resolved (${b?.state})`)
  if (b?.state === 'done' && (await S((id) => window.__sessiz.colonyOf(id), b.owed))?.owner !== 'proxima') fail('bot share planet not transferred')
  void gl
} else if (b?.state !== 'refused') fail(`bot loan stuck (${b?.state})`)
// Yolda düştü.
await S(() => window.__sessiz.setPact('alpha', 'kepler186', true))
await S(() => window.__sessiz.setRelBetween('alpha', 'kepler186', 80))
await S(() => window.__sessiz.declareWar('alpha', 'gliese'))
const lId = await S(() => window.__sessiz.requestLoan('alpha', 'kepler186', 6, 3, 'gliese'))
for (let i = 0; i < 40 && (await K(lId))?.state === 'ask'; i++) await step(1)
const lk = await K(lId)
if (lk?.state === 'travel') {
  await S((id) => window.__sessiz.killSortie?.(id), lk.sortie)
  await step(1)
  const lk2 = await K(lId)
  console.log('  intercepted:', lk2?.state, lk2?.note)
  if (lk2?.state !== 'lost') fail('loan sortie destroyed en route should be lost')
}

// --- 9) Irk senden asker ister: ver → askerlerin yola çıkar.
console.log('9) senden asker isterler')
await S(() => window.__sessiz.setPact('earth', 'alpha', true))
await S((id) => window.__sessiz.setColony(id, { pop: 20 }), myHome.id)
const pId = await S(() => window.__sessiz.requestLoan('alpha', 'earth', 5, 3, 'mars'))
if (!/senden 5 asker istiyor/.test(await S(() => window.__sessiz.diploHtml()))) fail('troop request not shown to you')
const myPop = async () => (await S(() => window.__sessiz.worldColonies())).filter((c) => c.mine).reduce((n, c) => n + c.pop, 0)
const before = await myPop()
await S((id) => window.__sessiz.answerLoan(id, 'accept'), pId)
const pk = await K(pId)
const after = await myPop()
console.log('  you lent:', pk?.state, before, '->', after)
if (pk?.state !== 'travel' || !(after <= before - 4.5)) fail('your troops did not leave for your ally')

// --- 10) İttifaktan ayrıl.
console.log('10) ittifaktan ayrıl')
const relA0 = await S(() => window.__sessiz.relBetween('earth', 'alpha'))
await S(() => window.__sessiz.leaveAlliance('alpha'))
const relA1 = await S(() => window.__sessiz.relBetween('earth', 'alpha'))
console.log('  ally', await S(() => window.__sessiz.alliedWith('earth', 'alpha')), 'rel', relA0, '->', relA1)
if (await S(() => window.__sessiz.alliedWith('earth', 'alpha'))) fail('could not leave the alliance')
if (!(relA1 < relA0)) fail('leaving the alliance should cool the relation')

// --- 11) Bot filosu dost üste onarılır.
console.log('11) dost üste onarım (bot)')
await S(() => window.__sessiz.setPact('trappist', 'mars', true))
await S((id) => window.__sessiz.flyTo(id, 140), post.id)
const near = (await S(() => window.__sessiz.snap())).pos
const tHome = (await S(() => window.__sessiz.worldColonies())).find((c) => c.owner === 'trappist' || c.owner === 'k218')
const sid = await S((o) => window.__sessiz.spawnSortie(o), { by: 'trappist', uid: 'gunes', at: near, ships: 4, troops: 6, target: tHome.id, kind: 'back' })
await S((id) => window.__sessiz.damageSortie(id, 2), sid)
let rest = null
for (let i = 0; i < 200; i++) {
  await step(1)
  const x = await S((id) => window.__sessiz.sortieOf(id), sid)
  if (x?.rested) {
    rest = x
    break
  }
}
console.log('  rested', JSON.stringify(rest))
if (!rest || rest.ships < rest.start) fail('damaged allied fleet did not repair at the friendly base')

// --- 12) Süpersonik.
console.log('12) tam itki (B) ve kaçınma (R)')
await S(() => window.__sessiz.flyTo('neptun', 900))
const cap0 = (await S(() => window.__sessiz.sonicInfo())).cap
await page.keyboard.press('KeyB')
await page.waitForTimeout(150)
const si = await S(() => window.__sessiz.sonicInfo())
const ok2 = await S(() => window.__sessiz.sonicNow())
console.log('  burst', JSON.stringify(si), 'again', ok2)
if (!(si.t > 0) || !(si.speed > cap0) || !(si.cap > cap0)) fail('B burst did not exceed the normal cap')
if (ok2 || !(si.cd > 19)) fail('B burst should have a ~20 s cooldown')
await page.keyboard.press('KeyR')
await page.waitForTimeout(150)
const dg = await S(() => window.__sessiz.sonicInfo())
console.log('  R dodge', dg.dodge)
if (!(dg.dodge > 0)) fail('R should trigger the dodge roll')

console.log(errors.length ? errors.join('\n') : 'v37 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
