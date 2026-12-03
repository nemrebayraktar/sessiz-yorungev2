// Diplomasi paneli, ittifak kartı, ırk ilişkileri (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Vector3 } from 'three'
import { type Rig } from '../meshes'
import { ORIGINS, UNIVERSES, homeSystem, type OriginId, type UniId } from '../origins'
import { type Colony } from '../colony'
import { CHARACTER, WAR } from '../races'
import { LOAN_TIME, compensation, type Contract } from '../alliance'
import { QUESTS, RACE_STORY, EPILOGUE, type QuestText } from '../story'
import { factionName } from '../species'
import { PERSONA, bump, newRelation, price, resolve, stance, type Choice, type Relation, type Stance } from '../diplomacy'
import { type Fleet, type RouteTarget, factionTo, vA, vB, vC, vD, vO1, vO2, vO3, DIPLO_HELP, clamp, dative, shipForward, shipUp, must } from './shared'

export const diplomasiMethods = {
  /** Saldırı başında ırka özgü ses (bkz. audio.attackFx). */
  attackSound(this: Game, rig: Rig, at: Vector3, scale = 1) {
    const form = (rig.root.userData.form as string | undefined) ?? 'wild'
    // Garibanlar her vuruşta domuz gibi homurdanır.
    if (form === 'gariban') {
      this.audio.oink(this.earGain(at) * scale, 'attack')
      return
    }
    // Jüpiter'in Altın Anahtarları: küçükler "keys keys", Büyük Anahtar bağırır (yalnız Jüpiter'de yaşarlar).
    if (form === 'goldKey') {
      this.audio.sample('anahtar-keys', clamp(this.earGain(at) * scale * 1.3, 0, 1.3), 0.9)
      return
    }
    if (form === 'goldKeyBoss') {
      this.audio.sample('anahtar-bagirma', clamp(this.earGain(at) * scale * 1.4, 0, 1.4), 3)
      return
    }
    this.audio.attackFx(form, this.earGain(at) * scale, Boolean(rig.root.userData.minion))
  },

  /* ---------- Fotoğraf modu ---------- */

  openPhoto(this: Game) {
    if (this.photo || (this.mode !== 'map' && this.mode !== 'combat')) return
    this.photo = true
    document.body.classList.add('photo')
    must<HTMLElement>('photo-ui').classList.remove('hidden')
    this.photoDist = this.layer === 'foot' ? 9 : 18
    this.photoYaw = 0
    this.photoPitch = 0.25
    if (document.pointerLockElement) document.exitPointerLock()
    this.bindPhotoInput()
    this.questEvent('photo')
  },

  closePhoto(this: Game) {
    if (!this.photo) return
    this.photo = false
    document.body.classList.remove('photo')
    must<HTMLElement>('photo-ui').classList.add('hidden')
    this.renderer.domElement.style.filter = ''
    this.snapCamera = true
  },

  /** Fotoğraf modunda sürükleme (döndür), tekerlek ve iki parmak (yakınlaş). */
  bindPhotoInput(this: Game) {
    if (this.photoBound) return
    this.photoBound = true
    const el = this.renderer.domElement
    const pts = new Map<number, { x: number; y: number }>()
    let pinch = 0
    el.addEventListener('pointerdown', (e) => {
      if (!this.photo) return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    })
    window.addEventListener('pointermove', (e) => {
      if (!this.photo || !pts.has(e.pointerId)) return
      const p = pts.get(e.pointerId) as { x: number; y: number }
      if (pts.size === 1) {
        this.photoYaw -= (e.clientX - p.x) * 0.008
        this.photoPitch = clamp(this.photoPitch + (e.clientY - p.y) * 0.006, -1.2, 1.4)
      }
      p.x = e.clientX
      p.y = e.clientY
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) this.photoDist = clamp(this.photoDist * (pinch / d), 3, 120)
        pinch = d
      }
    })
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = 0
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.photo) return
        e.preventDefault()
        this.photoDist = clamp(this.photoDist * (1 + Math.sign(e.deltaY) * 0.1), 3, 120)
      },
      { passive: false },
    )
  },

  photoCamera(this: Game) {
    const target = this.pos
    const up = vA
    if (this.layer === 'foot' && this.footPlanet) up.copy(this.pos).sub(this.footPlanet.pos).normalize()
    else shipUp(this.quat, up)
    const fwd = vB
    if (this.layer === 'foot') fwd.copy(this.footView)
    else shipForward(this.quat, fwd)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    vC.copy(fwd).multiplyScalar(-1).applyAxisAngle(up, this.photoYaw)
    vD.crossVectors(up, vC).normalize()
    vC.applyAxisAngle(vD, -this.photoPitch)
    this.camera.position.copy(target).addScaledVector(vC, this.photoDist)
    this.camera.up.copy(up)
    this.camera.lookAt(target)
  },

  cyclePhotoFilter(this: Game) {
    this.photoFilter = (this.photoFilter + 1) % Game.FILTERS.length
    const f = Game.FILTERS[this.photoFilter]
    this.renderer.domElement.style.filter = f.css
    this.domSet('photo-filter', `Filtre: ${f.name}`)
  },

  /** O anki kareyi (filtreyle) PNG olarak indir. */
  savePhoto(this: Game) {
    this.composer.render()
    const src = this.renderer.domElement
    const out = document.createElement('canvas')
    out.width = src.width
    out.height = src.height
    const g = out.getContext('2d')
    if (!g) return
    g.filter = Game.FILTERS[this.photoFilter].css || 'none'
    g.drawImage(src, 0, 0)
    g.filter = 'none'
    g.font = `${Math.round(out.height * 0.022)}px sans-serif`
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.textAlign = 'right'
    g.fillText('Sessiz Yörünge', out.width - 16, out.height - 16)
    const a = document.createElement('a')
    a.download = `sessiz-yorunge-${Date.now()}.png`
    a.href = out.toDataURL('image/png')
    a.click()
    this.toast('Fotoğraf kaydedildi.')
    this.audio.ui()
  },

  /* ---------- Diplomasi ve karşılaşmalar ---------- */

  relOf(this: Game, id: OriginId): Relation {
    let r = this.rel[id]
    if (!r) {
      r = newRelation()
      this.rel[id] = r
    }
    return r
  },

  /** Filonun ırkı: bu sistem bir ırkın eviyse o ırk, değilse komşu sistemlerden biri. */
  fleetFaction(this: Game): OriginId {
    // Bu sistemde kolonisi olan türler (kolonisi çok olan daha sık) gemi kaldırır.
    const here: OriginId[] = []
    for (const c of Object.values(this.colonies)) if (c && c.universe === this.universeId && !this.mine(c)) here.push(c.owner)
    if (here.length) return here[Math.floor(Math.random() * here.length)]
    const owner = ORIGINS.find((o) => homeSystem(o.id) === this.universeId)?.id
    if (owner && owner !== this.originId) return owner
    const links = UNIVERSES[this.universeId].holes.filter((h) => h.kind === 'worm' && h.to).map((h) => h.to as UniId)
    const near = ORIGINS.filter((o) => o.id !== this.originId && links.includes(homeSystem(o.id))).map((o) => o.id)
    const pool = near.length ? near : ORIGINS.filter((o) => o.id !== this.originId).map((o) => o.id)
    return pool[Math.floor(Math.random() * pool.length)]
  },

  /** Irk gücü: genç 1, gelişmiş 1,35, kadim 1,8 (savunmacıların sayısı ve gücü, ana üs seviyesi). */
  tierMul(this: Game, o: OriginId) {
    const t = WAR[o].tier
    return t === 'kadim' ? 1.8 : t === 'gelişmiş' ? 1.35 : 1
  },

  /** Oyuncu gücü / filo gücü: gövde + silah + gemi parçaları kabaca. */
  powerRatio(this: Game, fleet: Fleet) {
    const mine = (this.hullMax + this.shieldMax) * (1 + 0.15 * (this.up.weapon - 1))
    const theirs = 90 * fleet.count * (1 + fleet.threat * 0.5)
    return mine / Math.max(1, theirs)
  },

  /** Aynı ırkla 3 dakika içinde konuşulduysa ya da savaştaysanız diyalog yeniden açılmaz: doğrudan çatışma. */
  talkedRecently(this: Game, fac: OriginId) {
    const r = this.relOf(fac)
    // İlk karşılaşma her zaman konuşma; savaştaysanız hiç konuşulmaz (diplomasi panelinden ateşkes teklif edilir).
    if (!r.known) return false
    if (stance(r) === 'savaş') return true
    const t = this.lastTalk[fac]
    return t !== undefined && this.clockT - t < 600
  },

  openEncounter(this: Game, fleet: Fleet) {
    const fac = fleet.faction as OriginId
    this.lastTalk[fac] = this.clockT
    // Fare imleci serbest kalsın: seçim için Esc'ye basmak gerekmesin.
    this.input.exitLock()
    this.encSel = 0
    const r = this.relOf(fac)
    // Katalog: bu ırkla ilk yüz yüze karşılaşma (taramayla adını öğrenmiş olsan da kart bir kez açılır).
    const first = !this.raceSeen.has(fac)
    this.raceSeen.add(fac)
    r.known = true
    this.encounter = { fleet, faction: fac }
    fleet.talked = true
    const p = PERSONA[fac]
    this.domSet('enc-race', `${factionName(fac)} · ${fleet.count} gemi`)
    // Irkın görüntüsü her konuşmada (yalnız ilk karşılaşmada değil).
    this.racePreview(fac)
    {
      // İlk karşılaşma: ırk tanıtım kartı (gelişmişlik, gemiler, savaş biçimi, caydırıcı yetenek).
      const w = WAR[fac]
      const box = must<HTMLElement>('enc-intro')
      box.classList.toggle('hidden', !first)
      if (first) {
        const hex = `#${w.color.toString(16).padStart(6, '0')}`
        box.innerHTML = `<b>Katalog · İlk karşılaşma · ${factionName(fac)}</b><span class="tier ${w.tier}">${w.tier}</span>
          <div>${RACE_STORY[fac].who}</div>
          <div><span class="swatch" style="background:${hex}"></span>Gemiler: ${w.fleet}</div>
          <div>Savaş biçimi: ${w.tactic}</div>
          ${w.deterrent ? `<div class="warn">⚠ ${w.deterrent}</div>` : '<div class="fine">Caydırıcı özel silahları yok.</div>'}`
      }
    }
    this.domSet('enc-leader', p.leader)
    this.domSet('enc-line', r.rel >= 10 ? p.warm : r.rel <= -30 ? p.angry : p.greet)
    this.domSet('enc-stance', `${stance(r)} · ilişki ${Math.round(r.rel)}`)
    const ratio = this.powerRatio(fleet)
    this.domSet('enc-power', ratio > 1.3 ? 'Senden zayıflar' : ratio < 0.75 ? 'Senden güçlüler' : 'Güçleriniz denk')
    const pay = 12 * fleet.count
    const set = (id: string, label: string, ok = true) => {
      const b = must<HTMLButtonElement>(id)
      b.textContent = label
      b.disabled = !ok
    }
    set('enc-peace', 'Barış teklif et')
    set('enc-pay', `Haraç öde (${pay} enerji değeri)`)
    set('enc-demand', ratio > 1.15 ? 'Haraç iste' : 'Haraç iste (riskli)')
    set('enc-trade', 'Ticaret yap', r.rel >= 0)
    set('enc-attack', 'Saldır')
    set('enc-flee', 'Geri çekil')
    must<HTMLElement>('enc-trade-box').classList.add('hidden')
    must<HTMLElement>('enc-choices').classList.remove('hidden')
    must<HTMLElement>('enc-after').classList.add('hidden')
    must<HTMLElement>('encounter').classList.remove('hidden')
    this.paintEncSel()
    if (first) this.feed('✦', `Yeni tür: ${factionName(fac)}`, 'info')
    this.questEvent('meet')
    this.audio.warning()
  },

  encounterChoose(this: Game, choice: Choice) {
    const enc = this.encounter
    if (!enc) return
    const p = PERSONA[enc.faction]
    const r = this.relOf(enc.faction)
    if (choice === 'trade') {
      this.renderTrade()
      must<HTMLElement>('enc-trade-box').classList.remove('hidden')
      must<HTMLElement>('enc-choices').classList.add('hidden')
      return
    }
    if (choice === 'pay') {
      // Haraç enerjiyle, yetmezse madenle (4) ve kristalle (9) ödenir.
      const price = 12 * enc.fleet.count
      if (this.energy + this.ore * 4 + this.crystal * 9 < price) {
        this.domSet('enc-line', `Bu kadar kaynağın yok: ${price} enerji değeri gerekir (maden 4, kristal 9 sayılır).`)
        this.audio.ui()
        return
      }
    }
    const out = resolve(choice, p, r, this.powerRatio(enc.fleet), enc.fleet.count, Math.random())
    bump(r, out.rel)
    if (out.cost?.energy) {
      let due = out.cost.energy
      const e = Math.min(this.energy, due)
      this.energy -= e
      due -= e
      const o = Math.min(this.ore, Math.ceil(due / 4))
      this.ore -= o
      due -= o * 4
      if (due > 0) this.crystal = Math.max(0, this.crystal - Math.ceil(due / 9))
    }
    if (out.gain) this.addRes(out.gain)
    this.domSet('enc-line', out.line)
    this.domSet('enc-stance', `${stance(r)} · ilişki ${Math.round(r.rel)}`)
    const fleet = enc.fleet
    let next = ''
    if (out.fight) {
      next = 'Çatışma başlıyor!'
      this.encounterAfter = () => this.beginCombat(fleet)
    } else if (out.leave) {
      fleet.state = 'leave'
      next = out.gain ? `Kazandın: ${this.resText(out.gain)}` : 'Filo yoluna devam ediyor.'
      this.encounterAfter = null
    } else if (out.escape) {
      fleet.state = 'search'
      fleet.lastKnown.copy(this.pos).add(new Vector3(60, 0, 60))
      this.vis = Math.max(0, this.vis - 30)
      this.cloakT = Math.max(this.cloakT, 3)
      this.silent = true
      next = 'Geri çekildin. Sessiz süzülmeye geçtin; izini kaybettirmeye çalış.'
      this.encounterAfter = null
    }
    this.domSet('enc-next', next)
    must<HTMLElement>('enc-choices').classList.add('hidden')
    must<HTMLElement>('enc-after').classList.remove('hidden')
    this.questEvent('diplo')
  },

  /** Diyalog klavyeyle: 1–6 doğrudan seçer, oklar gezer, Enter/Boşluk onaylar. */
  encounterKeys(this: Game) {
    const after = !document.getElementById('enc-after')?.classList.contains('hidden')
    const trade = !document.getElementById('enc-trade-box')?.classList.contains('hidden')
    const i = this.input
    const ok = i.pressed('Enter') || i.pressed('Space') || i.pressed('NumpadEnter')
    if (after) {
      if (ok || i.pressed('Escape')) this.closeEncounter()
      return
    }
    if (trade) {
      if (ok || i.pressed('Escape')) must<HTMLButtonElement>('enc-trade-done').click()
      return
    }
    const ids = ['enc-peace', 'enc-trade', 'enc-pay', 'enc-demand', 'enc-attack', 'enc-flee']
    for (let k = 0; k < 6; k++) {
      if (i.pressed(`Digit${k + 1}`) || i.pressed(`Numpad${k + 1}`)) {
        const b = must<HTMLButtonElement>(ids[k])
        if (!b.disabled) b.click()
        return
      }
    }
    let sel = this.encSel
    if (i.pressed('ArrowRight') || i.pressed('KeyD')) sel = sel % 2 === 0 ? sel + 1 : sel
    if (i.pressed('ArrowLeft') || i.pressed('KeyA')) sel = sel % 2 === 1 ? sel - 1 : sel
    if (i.pressed('ArrowDown') || i.pressed('KeyS')) sel = Math.min(5, sel + 2)
    if (i.pressed('ArrowUp') || i.pressed('KeyW')) sel = Math.max(0, sel - 2)
    if (sel !== this.encSel) {
      this.encSel = sel
      this.paintEncSel()
    }
    if (ok) {
      const b = must<HTMLButtonElement>(ids[this.encSel])
      if (!b.disabled) b.click()
    }
  },

  paintEncSel(this: Game) {
    const ids = ['enc-peace', 'enc-trade', 'enc-pay', 'enc-demand', 'enc-attack', 'enc-flee']
    ids.forEach((id, k) => {
      const b = must<HTMLButtonElement>(id)
      b.classList.toggle('kbd', k === this.encSel)
      const label = b.textContent?.replace(/^\d · /, '') ?? ''
      b.textContent = `${k + 1} · ${label}`
    })
  },

  closeEncounter(this: Game) {
    this.racePreview(null)
    must<HTMLElement>('encounter').classList.add('hidden')
    if (!this.touchy()) this.input.requestLock()
    const after = this.encounterAfter
    this.encounter = null
    this.encounterAfter = null
    after?.()
  },

  renderTrade(this: Game) {
    const enc = this.encounter
    const fac = enc?.faction
    if (!fac) return
    const p = PERSONA[fac]
    const r = this.relOf(fac)
    const box = must<HTMLElement>('enc-trade-rows')
    box.innerHTML = ''
    const row = (label: string, ok: boolean, fn: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.disabled = !ok
      b.addEventListener('click', () => {
        fn()
        bump(r, 1)
        this.renderTrade()
      })
      box.append(b)
    }
    const ore = price(p, r, 'ore')
    const cry = price(p, r, 'crystal')
    row(`5 maden al (${ore * 5} enerji)`, this.energy >= ore * 5, () => {
      this.energy -= ore * 5
      this.ore += 5
    })
    row(`2 kristal al (${cry * 2} enerji)`, this.energy >= cry * 2, () => {
      this.energy -= cry * 2
      this.crystal += 2
    })
    row(`5 maden sat (+${Math.round(ore * 5 * 0.7)} enerji)`, this.ore >= 5, () => {
      this.ore -= 5
      this.energy += Math.round(ore * 5 * 0.7)
    })
    row(`2 kristal sat (+${Math.round(cry * 2 * 0.7)} enerji)`, this.crystal >= 2, () => {
      this.crystal -= 2
      this.energy += Math.round(cry * 2 * 0.7)
    })
    this.domSet('enc-wallet', `Sende: ${Math.floor(this.energy)} enerji · ${this.ore} maden · ${this.crystal} kristal`)
  },

  addRes(this: Game, g: { energy?: number; ore?: number; crystal?: number }) {
    if (g.energy) this.energy += g.energy
    if (g.ore) this.ore += g.ore
    if (g.crystal) this.crystal += g.crystal
  },

  resText(this: Game, g: { energy?: number; ore?: number; crystal?: number }) {
    return [g.energy ? `${g.energy} enerji` : '', g.ore ? `${g.ore} maden` : '', g.crystal ? `${g.crystal} kristal` : ''].filter(Boolean).join(' · ')
  },

  /** Ticaret ve ittifak gelirleri, soğuma süreleri (dakikada bir). */
  tickDiplo(this: Game, dt: number) {
    for (const r of Object.values(this.rel)) if (r) r.cool = Math.max(0, r.cool - dt)
    this.diploT += dt
    if (this.diploT < 60) return
    this.diploT = 0
    for (const [id, r] of Object.entries(this.rel) as [OriginId, Relation][]) {
      if (r?.vassal) {
        // Sömürge haracı; ilişki yavaşça düşer, çok düşerse ayaklanma.
        const g = { energy: 15, ore: 3 }
        this.addRes(g)
        bump(r, -2)
        this.feed('♛', `${factionName(id)} haracı: +${this.resText(g)}`, 'good')
        if (r.rel < -15 && Math.random() < 0.3) {
          r.vassal = false
          bump(r, -30)
          this.feed('⚠', `${factionName(id)} ayaklandı! Artık sömürgen değil.`, 'bad')
          this.toast(`⚠ ${factionName(id)} ayaklandı ve bağımsızlığını ilan etti.`)
        }
        continue
      }
      if (!r?.trade) continue
      const p = PERSONA[id]
      const g = p.sells === 'ore' ? { ore: 4 } : p.sells === 'crystal' ? { crystal: 1 } : { energy: 12 }
      this.addRes(g)
      this.feed('⇄', `${factionName(id)} ticareti: +${this.resText(g)}`, 'good')
    }
  },

  openDiplo(this: Game) {
    if (this.mode !== 'map' && this.mode !== 'combat') return
    if (!this.darkForestOn && !this.tutorialAt('gate')) {
      this.toast('Diplomasi karanlık orman başlayınca açılır: önce kendi sistemini kur.')
      return
    }
    this.input.exitLock()
    this.renderDiplo()
    must<HTMLElement>('diplo').classList.remove('hidden')
  },

  /** Diplomasi ekranının başı: senden yanıt bekleyenler (çağrı, asker isteği, pay, tazminat) ve galaksideki
   *  ittifaklar, savaşlar, anlaşmalar (tanıdığın ırklar). */
  renderAllyBoard(this: Game, list: HTMLElement) {
    const me = this.originId
    const box = document.createElement('div')
    box.className = 'ally-board'
    const h = (t: string) => {
      const e = document.createElement('h3')
      e.textContent = t
      box.append(e)
    }
    const line = (t: string, cls = '') => {
      const p = document.createElement('p')
      p.className = `fine ${cls}`
      p.textContent = t
      box.append(p)
      return p
    }
    const btn = (row: HTMLElement, label: string, fn: () => void, primary = false) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      if (primary) b.className = 'primary'
      b.addEventListener('click', () => {
        fn()
        this.renderDiplo()
        this.questEvent('diplo')
      })
      row.append(b)
      return b
    }
    const waits = [...this.warCalls.filter((c) => c.to === me), ...this.contracts.filter((k) => this.waitingOnPlayer(k))]
    if (waits.length) {
      h('Senden yanıt bekleyenler')
      for (const c of this.warCalls.filter((x) => x.to === me)) {
        const p = line(`📯 ${factionName(c.from)} seni ${factionTo(c.foe)} karşı savaşa çağırıyor · ${Math.ceil(c.t)} sn · güçler: siz ${Math.round(this.partyPower(me) + this.partyPower(c.from))} – onlar ${Math.round(this.partyPower(c.foe))}`, 'wait')
        const row = document.createElement('div')
        row.className = 'diplo-acts'
        btn(row, 'Katıl (ortak savaş)', () => this.answerCall(c.id, true), true)
        btn(row, 'Reddet (ilişki düşer)', () => this.answerCall(c.id, false))
        p.after(row)
      }
      for (const k of this.contracts.filter((x) => this.waitingOnPlayer(x))) {
        const row = document.createElement('div')
        row.className = 'diplo-acts'
        if (k.state === 'ask') {
          line(`🛡 ${factionName(k.borrower)} senden ${k.troops} asker istiyor${k.foe ? ` (${factionTo(k.foe)} karşı)` : ''}: ${k.need} fetihte 1 gezegen senin · verebileceğin ${this.freeTroops(me)} · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, `${k.troops} asker ver`, () => this.answerLoan(k.id, 'accept'), true)
          btn(row, 'Reddet', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'offer') {
          line(`🛡 ${factionName(k.lender)} karşı teklif: ${k.troops} asker, ${k.counter} fetihte 1 gezegen onların ("${k.note ?? ''}") · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, 'Kabul et', () => this.answerLoan(k.id, 'accept'), true)
          btn(row, 'Vazgeç', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'due') {
          line(`🤝 ${factionName(k.lender)} payını istiyor: ${k.need} fetih tamam, bir gezegen onların · ${Math.ceil(k.t)} sn`, 'wait')
          const held = k.won.filter((pid) => this.colonies[pid] && this.mine(this.colonies[pid]))
          const opts = held.length ? held : k.won.slice(-1)
          for (const pid of opts) btn(row, `Ver: ${this.defInfo(pid)?.def.name ?? pid}`, () => this.answerLoan(k.id, 'give', pid), true)
          btn(row, 'Reddet (anlaşma bozulur)', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'failed') {
          const cost = compensation(k.troops)
          line(`✖ ${factionName(k.lender)} ile anlaşma başarısız (${k.note ?? ''}): tazminat ${cost.energy} enerji, ${cost.ore} maden · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, 'Tazminatı öde', () => this.answerLoan(k.id, 'pay'), true)
          btn(row, 'Reddet', () => this.answerLoan(k.id, 'refuse'))
        }
        box.append(row)
      }
    }
    // Senin anlaşmaların (yolda, sürüyor).
    const mineK = this.contracts.filter((k) => (k.borrower === me || k.lender === me) && ['ask', 'travel', 'active'].includes(k.state) && !this.waitingOnPlayer(k))
    if (mineK.length) {
      h('Anlaşmaların')
      for (const k of mineK) line(this.contractText(k))
    }
    const myCalls = this.warCalls.filter((c) => c.from === me)
    for (const c of myCalls) line(`📯 ${factionName(c.to)} çağrını düşünüyor (${factionName(c.foe)})…`)
    // Galaksi: tanıdığın ırklar arası ittifaklar, savaşlar ve anlaşmalar.
    const known = ORIGINS.filter((o) => o.id !== me && this.knownRace(o.id) && !this.extinct.has(o.id)).map((o) => o.id)
    const pacts: string[] = []
    const wars: string[] = []
    for (let i = 0; i < known.length; i++)
      for (let j = i + 1; j < known.length; j++) {
        const a = known[i]
        const b = known[j]
        const rv = Math.round(this.relBetween(a, b))
        if (this.pacted(a, b)) pacts.push(`${factionName(a)} 🤝 ${factionName(b)} (${rv})`)
        else if (this.atWarBots(a, b)) wars.push(`${factionName(a)} ⚔ ${factionName(b)} (${rv})`)
      }
    const deals = this.contracts.filter((k) => k.lender !== me && k.borrower !== me && this.knownRace(k.lender) && this.knownRace(k.borrower) && ['travel', 'active', 'due'].includes(k.state)).map((k) => this.contractText(k))
    if (pacts.length || wars.length || deals.length) {
      h('Galakside')
      if (pacts.length) line(`İttifaklar: ${pacts.join(' · ')}`)
      if (wars.length) line(`Savaşlar: ${wars.join(' · ')}`)
      for (const d of deals) line(d)
      const recent = this.diploLog.slice(-4)
      if (recent.length) line(`Son: ${recent.join(' · ')}`)
    }
    // Son kararlar: neyi yaptın, ne oldu, neden (şans ve ilişki değişimi).
    const jr = this.diploJournal.slice(-8).reverse()
    if (jr.length) {
      h('Son kararlar')
      for (const j of jr) line(j)
    }
    const help = document.createElement('details')
    help.className = 'diplo-help'
    const sum = document.createElement('summary')
    sum.textContent = 'Nasıl çalışır?'
    help.append(sum)
    for (const t of DIPLO_HELP) {
      const p = document.createElement('p')
      p.className = 'fine'
      p.textContent = t
      help.append(p)
    }
    box.append(help)
    list.append(box)
  },

  contractText(this: Game, k: Contract) {
    const nm = (p: OriginId) => (p === this.originId ? 'sen' : factionName(p))
    const left = Math.max(0, Math.ceil((k.deadline - this.allyClock) / 60))
    const st =
      k.state === 'ask'
        ? 'karar bekleniyor'
        : k.state === 'offer'
          ? `karşı teklif: ${k.counter} fetihte 1`
          : k.state === 'travel'
            ? 'askerler yolda'
            : k.state === 'active'
              ? `fetih ${k.won.length}/${k.need} · ${left} dk kaldı`
              : k.state === 'due'
                ? 'pay isteniyor'
                : k.state === 'done'
                  ? `tamam (pay: ${this.defInfo(k.owed ?? '')?.def.name ?? '—'})`
                  : k.state === 'failed'
                    ? `başarısız (${k.note ?? ''})`
                    : k.state === 'lost'
                      ? `düştü (${k.note ?? ''})`
                      : `reddedildi (${k.note ?? ''})`
    return `🛡 ${nm(k.lender)} → ${nm(k.borrower)}: ${k.troops} asker, ${k.need} fetihte 1 gezegen · ${st}`
  },

  /** Irk kartına ittifak eklentileri: ortak düşmanlar, anlaşmalar, asker iste / müttefik çağır / ittifaktan ayrıl. */
  /** İlişki durumuna göre neler yapabilirsin (diplomasi kartı ve katalog). full: bütün basamaklar (katalog). */
  stanceGuide(this: Game, f: OriginId, full = false): string[] {
    const r = this.relOf(f)
    const now = stance(r)
    const n = factionName(f)
    const ladder: { st: Stance; head: string; can: string }[] = [
      { st: 'savaş', head: 'Savaş (ilişki −30 ve altı)', can: `Gemileri seni görünce konuşmadan saldırır; yaklaşınca taretleri ateş eder; gezegenlerine inersen savunmacıları üstüne gelir. Üslerini ele geçirebilir ya da yıkabilirsin. Müttefiklerini çağırırlar; sen de çağırabilirsin. Ateşkes teklif edebilirsin.` },
      { st: 'gergin', head: 'Gergin (−30…10)', can: `Henüz savaş yok ama dost da değilsiniz: devriyeleri yanına gelince seni durdurur (önce konuşma), taretleri ateş eder, indiğinde savunmacıları saldırır. Onarım yok. Hediye vererek ilişkiyi düzeltebilirsin.` },
      { st: 'barış', head: 'Barış (10 ve üstü)', can: `Gemileri seni avlamaz, taretleri ateş etmez. Üslerine inip gemini onarabilir, ekibini toparlayabilirsin (90 sn arayla); orada üs kuramazsın. Üslerini vurursan barış bozulur: savaş başlar, savunmacılar ve yardım filosu gelir. İlişki 25'e çıkınca ticaret.` },
      { st: 'ticaret', head: 'Ticaret (ilişki 25+, anlaşma)', can: `Barışın bütün hakları + dakikada bir kaynak gelir. İlişki 55'e çıkınca ittifak önerebilirsin; 25'in altına düşerse ticaret biter.` },
      { st: 'müttefik', head: 'Müttefik (ticaret + ilişki 55+)', can: `Ticaretin bütün hakları + savaşa çağırabilirsin (onlar da seni çağırır), asker isteyebilirsin (fetih payı şartlı), kaynak isteyebilirsin (2 dk arayla), taretleri senin askerlerine ateş etmez. Çağrılarını reddedersen ya da sözünü tutmazsan ittifak bozulabilir.` },
      { st: 'sömürge', head: 'Sömürge', can: `Her dakika haraç öder. İlişki −20'nin altına düşerse ayaklanır. Bağımsızlık verirsen ilişki +30.` },
    ]
    if (!full) {
      const cur = ladder.find((x) => x.st === now)
      const next = now === 'savaş' ? 'Ateşkes ya da hediyelerle gergine, sonra barışa çıkabilirsin.' : now === 'gergin' ? `İlişki 10'a çıkınca barış: üslerine inip onarılabilirsin.` : now === 'barış' ? `İlişki 25'te ticaret anlaşması imzalanabilir.` : now === 'ticaret' ? `İlişki 55'te ittifak önerebilirsin.` : ''
      return [`Şu an ${n} ile neler yapabilirsin — ${cur?.head ?? now}: ${cur?.can ?? ''}${next ? ` Sonraki adım: ${next}` : ''}`]
    }
    return ['Diplomasi durumları (▶ şu anki):', ...ladder.map((x) => `${x.st === now ? '▶' : '·'} ${x.head}: ${x.can}`)]
  },

  /** Müttefikten kaynak iste: ilişki, güven ve açgözlülüğe göre verir ya da reddeder (2 dk arayla). */
  askResources(this: Game, f: OriginId, roll = Math.random()) {
    const r = this.relOf(f)
    if (!r.ally) return { ok: false, why: 'Yalnız müttefikten kaynak istenebilir.' }
    const last = this.resCd.get(f) ?? -1e9
    if (this.allyClock - last < 120) return { ok: false, why: `Az önce istedin (${Math.ceil(120 - (this.allyClock - last))} sn sonra).` }
    this.resCd.set(f, this.allyClock)
    const p = PERSONA[f]
    const bases = Object.values(this.colonies).filter((c) => c && c.owner === f).length
    const chance = clamp(0.4 + (r.rel - 55) / 90 + (r.trust - 50) / 200 - p.greed * 0.3 + Math.min(0.2, bases * 0.04), 0.1, 0.95)
    if (roll < chance) {
      const g = { energy: 25 + bases * 6, ore: 4 + bases, crystal: p.sells === 'crystal' ? 3 : 1 }
      if (p.sells === 'energy') g.energy += 20
      if (p.sells === 'ore') g.ore += 6
      this.addRes(g)
      bump(r, -2)
      this.raceLog(f, `sana kaynak yolladı (${this.resText(g)})`)
      this.dlog(`Kaynak iste → ${factionName(f)}: VERDİ (şans %${Math.round(chance * 100)}) · +${this.resText(g)} · ilişki −2`)
      this.toast(`${factionName(f)} kaynak yolladı: +${this.resText(g)}. (İlişki −2: sık isteme.)`)
      return { ok: true, why: '' }
    }
    bump(r, -4)
    const why = p.greed > 0.55 ? 'açgözlüler, vermek istemediler' : bases < 3 ? 'kendileri de darda' : 'şu an veremeyiz dediler'
    this.dlog(`Kaynak iste → ${factionName(f)}: REDDETTİ — ${why} (şans %${Math.round(chance * 100)}) · ilişki −4`)
    this.toast(`${factionName(f)} kaynak vermedi: ${why}. İlişki −4.`)
    return { ok: false, why }
  },

  allyCardExtras(this: Game, f: OriginId, act: (label: string, ok: boolean, fn: () => void) => void) {
    const me = this.originId
    const r = this.relOf(f)
    const out: HTMLElement[] = []
    const p = (t: string) => {
      const e = document.createElement('p')
      e.className = 'fine ties'
      e.textContent = t
      out.push(e)
    }
    {
      const g = document.createElement('p')
      g.className = `fine can-do s-${stance(r)}`
      g.textContent = this.stanceGuide(f)[0]
      out.push(g)
    }
    const common = ORIGINS.filter((o) => o.id !== f && o.id !== me && this.knownRace(o.id) && this.atWarWith(me, o.id) && this.atWarWith(f, o.id)).map((o) => factionName(o.id))
    if (common.length) p(`Ortak düşmanlarınız: ${common.join(', ')}`)
    const rels = ORIGINS.filter((o) => o.id !== f && o.id !== me && this.knownRace(o.id) && !this.extinct.has(o.id))
      .map((o) => ({ id: o.id, v: Math.round(this.relBetween(f, o.id)) }))
      .filter((x) => Math.abs(x.v) >= 25)
      .sort((a, b) => b.v - a.v)
      .slice(0, 4)
      .map((x) => `${factionName(x.id)} ${x.v > 0 ? '+' : ''}${x.v}`)
    if (rels.length) p(`İlişkileri: ${rels.join(' · ')}`)
    for (const k of this.contracts.filter((k) => (k.lender === f || k.borrower === f) && ['travel', 'active', 'due', 'ask', 'offer'].includes(k.state))) p(this.contractText(k))
    if (r.ally) {
      const foe = this.mainFoe(me)
      const box = document.createElement('div')
      box.className = 'loan-row'
      const sel = (vals: number[], lab: (v: number) => string, def: number) => {
        const s = document.createElement('select')
        for (const v of vals) {
          const o = document.createElement('option')
          o.value = String(v)
          o.textContent = lab(v)
          if (v === def) o.selected = true
          s.append(o)
        }
        return s
      }
      const nT = sel([5, 10, 15, 20], (v) => `${v} asker`, 10)
      const nN = sel([2, 3, 4, 5], (v) => `${v} fetihte 1 gezegen onların`, 3)
      const go = document.createElement('button')
      go.type = 'button'
      go.textContent = 'Asker iste'
      const busy = this.contracts.some((k) => k.borrower === me && k.lender === f && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))
      go.disabled = !foe || busy
      go.title = !foe ? 'Önce bir savaşın olmalı' : busy ? 'Bu müttefikle süren bir anlaşman var' : `Ödünç askerler gerçek seferle gelir; ${LOAN_TIME / 60} dk içinde fetihleri tamamla.`
      go.addEventListener('click', () => {
        this.askTroops(f, Number(nT.value), Number(nN.value))
        this.renderDiplo()
      })
      box.append(nT, nN, go)
      const note = document.createElement('p')
      note.className = 'fine'
      note.textContent = foe ? `Verebilecekleri ~${this.freeTroops(f)} asker · ${factionTo(foe)} karşı` : 'Asker istemek için bir savaşın olmalı.'
      out.push(box, note)
      const lastR = this.resCd.get(f) ?? -1e9
      act(this.allyClock - lastR < 120 ? `Kaynak iste (${Math.ceil(120 - (this.allyClock - lastR))} sn)` : 'Kaynak iste', this.allyClock - lastR >= 120, () => this.askResources(f))
      act('İttifaktan ayrıl', true, () => this.leaveAlliance(f))
    }
    if (this.atWarWith(me, f)) {
      const mine = this.alliesOf(me).filter((a) => !this.atWarWith(a, f))
      act(`Müttefiklerimi çağır (${mine.length})`, mine.length > 0 && !this.warCalls.some((c) => c.from === me && c.foe === f), () => {
        const n = this.callAllies(me, f, 'senin çağrın', true)
        this.toast(n ? `${n} müttefikin ${factionTo(f)} karşı çağrıldı; düşünüyorlar…` : 'Çağıracak müttefikin yok.')
      })
    }
    return out
  },

  renderDiplo(this: Game) {
    const list = must<HTMLElement>('diplo-list')
    list.innerHTML = ''
    this.renderAllyBoard(list)
    const order = [...ORIGINS].sort((a, b) => Number(this.relOf(b.id).known) - Number(this.relOf(a.id).known))
    for (const o of order) {
      if (o.id === this.originId) continue
      const r = this.relOf(o.id)
      const card = document.createElement('div')
      card.className = `diplo-card ${r.known ? '' : 'unknown'}`
      const head = document.createElement('div')
      head.className = 'diplo-head'
      const name = document.createElement('strong')
      name.textContent = r.known ? factionName(o.id) : '???'
      const st = document.createElement('span')
      st.className = `stance s-${stance(r)}`
      st.textContent = r.known ? stance(r) : 'bilinmiyor'
      head.append(name, st)
      card.append(head)
      if (!r.known) {
        const p = document.createElement('p')
        p.className = 'fine'
        p.textContent = 'Henüz karşılaşmadınız. Filolarıyla karşılaşınca tanışırsınız.'
        card.append(p)
        list.append(card)
        continue
      }
      const leader = document.createElement('p')
      leader.className = 'fine'
      leader.textContent = `${PERSONA[o.id].leader} · ilişki ${Math.round(r.rel)}`
      // Irklar arası ilişkiler: kiminle müttefik, kiminle savaşta (tanıdığın ırklar).
      const pals = ORIGINS.filter((x) => x.id !== o.id && x.id !== this.originId && this.pacted(o.id, x.id) && this.knownRace(x.id)).map((x) => factionName(x.id))
      if (r.ally) pals.unshift('sen')
      const foes = ORIGINS.filter((x) => x.id !== o.id && x.id !== this.originId && this.knownRace(x.id) && this.atWarBots(o.id, x.id)).map((x) => factionName(x.id))
      const ties = document.createElement('p')
      ties.className = 'fine ties'
      ties.textContent = `${CHARACTER[o.id].kind} · 🤝 ${pals.length ? pals.join(', ') : 'müttefiki yok'}${foes.length ? ` · ⚔ ${foes.join(', ')}` : ''}`
      const last = (this.raceHistory[o.id] ?? []).slice(-2)
      if (last.length) ties.textContent += `\n${last.map((x) => `• ${x}`).join('\n')}`
      ties.style.whiteSpace = 'pre-line'
      const bar = document.createElement('div')
      bar.className = 'rel-bar'
      const fill = document.createElement('i')
      fill.style.left = r.rel < 0 ? `${50 + r.rel / 2}%` : '50%'
      fill.style.width = `${Math.abs(r.rel) / 2}%`
      fill.className = r.rel < 0 ? 'neg' : 'pos'
      bar.append(fill)
      const acts = document.createElement('div')
      acts.className = 'diplo-acts'
      const act = (label: string, ok: boolean, fn: () => void) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label
        b.disabled = !ok
        b.addEventListener('click', () => {
          fn()
          this.renderDiplo()
          this.questEvent('diplo')
        })
        acts.append(b)
      }
      act('Hediye (30 enerji)', this.energy >= 30 && r.cool <= 0, () => {
        this.energy -= 30
        bump(r, 8)
        r.cool = 30
        r.trust = Math.min(100, r.trust + 4)
        this.dlog(`Hediye → ${factionName(o.id)}: −30 enerji · ilişki +8 (şimdi ${Math.round(r.rel)}), güven +4`)
        this.toast(`${factionName(o.id)}: "${PERSONA[o.id].warm}"`)
      })
      act(r.trade ? 'Ticaret anlaşması var' : 'Ticaret anlaşması', !r.trade && r.rel >= 25, () => {
        r.trade = true
        this.dlog(`Ticaret anlaşması: ${factionName(o.id)} (ilişki ${Math.round(r.rel)} ≥ 25) · dakikada bir kaynak`)
        this.toast(`${factionName(o.id)} ile ticaret anlaşması imzalandı: dakikada bir kaynak gelir.`)
      })
      act(r.ally ? 'Müttefiksiniz' : 'İttifak öner', !r.ally && r.trade && r.rel >= 55, () => {
        r.ally = true
        this.dlog(`İttifak: ${factionName(o.id)} (ticaret var, ilişki ${Math.round(r.rel)} ≥ 55)`)
        this.toast(`${factionName(o.id)} artık müttefikin. Filoları seni avlamaz, üslerine saldırmazlar.`)
      })
      act('Katalog', true, () => {
        this.showStory(`Katalog · ${factionName(o.id)}`, [this.raceCatalog(o.id).replace(/Geçmişi:[\s\S]*$/, ''), ...this.raceStory(o.id, 12)].join('\n'), 'Kapat', o.id)
      })
      {
        // Haraç: ancak onlardan çok üssün varsa şansın olur; gururlu ırk zor öder. Ödese de ödemese de ilişki düşer.
        const theirsH = Object.values(this.colonies).filter((c) => c && c.owner === o.id).length
        const mineH = this.colonyCount()
        const chanceH = mineH > theirsH ? clamp(0.5 + (mineH - theirsH) * 0.1 - PERSONA[o.id].pride * 0.3, 0, 0.95) : 0
        act(`Haraç iste (şans %${Math.round(chanceH * 100)})`, r.cool <= 0 && !r.ally, () => {
          r.cool = 45
          if (Math.random() < chanceH) {
            const g = { energy: 25, ore: 6 }
            this.addRes(g)
            bump(r, -20)
            this.dlog(`Haraç → ${factionName(o.id)}: ÖDEDİ (şans %${Math.round(chanceH * 100)}; üslerin ${mineH} – onların ${theirsH}) · +${this.resText(g)} · ilişki −20 (şimdi ${Math.round(r.rel)})`)
            this.toast(`${factionName(o.id)} haraç ödedi: +${this.resText(g)}. Ama ilişki −20: seni unutmayacaklar.`)
          } else {
            bump(r, -15)
            const why = mineH <= theirsH ? `onlardan çok üssün yok (${mineH} – ${theirsH}): şansın sıfırdı` : `gururları ağır bastı (şans %${Math.round(chanceH * 100)})`
            this.dlog(`Haraç → ${factionName(o.id)}: REDDETTİ — ${why} · ilişki −15 (şimdi ${Math.round(r.rel)})`)
            this.toast(`${factionName(o.id)} haraç vermedi: ${why}. İlişki −15. "${PERSONA[o.id].angry}"`)
          }
        })
      }
      const theirs = Object.values(this.colonies).filter((c) => c && c.owner === o.id).length
      const mineN = this.colonyCount()
      if (stance(r) === 'savaş') {
        const cost = { energy: 40 + Math.max(0, theirs - mineN) * 15, ore: 4, crystal: 0 }
        const chance = clamp(0.35 + (mineN - theirs) * 0.1 + (r.rel + 30) / 150 - PERSONA[o.id].pride * 0.2, 0.1, 0.9)
        act(`Ateşkes teklif et (${this.costText(cost)} · şans %${Math.round(chance * 100)})`, r.cool <= 0 && this.canPay(cost), () => {
          r.cool = 45
          if (Math.random() < chance) {
            this.energy -= cost.energy
            this.ore -= cost.ore
            r.rel = -10
            r.trust = Math.min(100, r.trust + 5)
            for (const f of this.fleets) if (f.faction === o.id && f.state !== 'leave') f.state = 'leave'
            this.dlog(`Ateşkes → ${factionName(o.id)}: KABUL (şans %${Math.round(chance * 100)}) · bedel ödendi · ilişki −10 (gergin)`)
            this.toast(`${factionName(o.id)} ateşkesi kabul etti: haraç ödendi, filoları geri çekiliyor. İlişki artık gergin.`)
          } else {
            bump(r, -4)
            this.dlog(`Ateşkes → ${factionName(o.id)}: RET (şans %${Math.round(chance * 100)}) · bedel ödenmedi · ilişki −4`)
            this.toast(`${factionName(o.id)} ateşkesi reddetti: "${PERSONA[o.id].angry}" (bedel ödenmedi)`)
          }
        })
      }
      act(r.vassal ? 'Sömürgen' : `Sömürge yap (senin ${mineN} – onların ${theirs} üs)`, !r.vassal && !r.ally && r.cool <= 0 && mineN >= theirs + 2, () => {
        r.cool = 60
        // Güçlüysen boyun eğerler; gururlu ırklar direnir.
        const chance = 0.35 + (mineN - theirs) * 0.12 - PERSONA[o.id].pride * 0.35 + r.rel / 200
        if (Math.random() < chance) {
          r.vassal = true
          r.trade = false
          bump(r, -5)
          this.dlog(`Sömürge → ${factionName(o.id)}: BOYUN EĞDİ (şans %${Math.round(clamp(chance, 0, 1) * 100)}) · her dakika haraç`)
          this.toast(`${factionName(o.id)} sana boyun eğdi: artık sömürgen. Her dakika haraç öder; ama ilişki çok kötüleşirse ayaklanır.`)
        } else {
          bump(r, -25)
          this.dlog(`Sömürge → ${factionName(o.id)}: RET (şans %${Math.round(clamp(chance, 0, 1) * 100)}) · ilişki −25`)
          this.toast(`${factionName(o.id)}: "${PERSONA[o.id].angry}"`)
        }
      })
      act(r.vassal ? 'Bağımsızlık ver' : r.ally ? 'Savaş ilan et (önce ittifaktan ayrıl)' : 'Savaş ilan et', r.vassal || (!r.ally && r.rel > -60), () => {
        if (r.vassal) {
          r.vassal = false
          bump(r, 30)
          this.toast(`${factionName(o.id)} özgür. Bunu unutmayacaklar.`)
          return
        }
        bump(r, -60)
        r.trade = false
        r.ally = false
        this.dlog(`Savaş ilanı → ${factionName(o.id)}: ilişki −60 (şimdi ${Math.round(r.rel)}); müttefiklerini yardıma çağırırlar`)
        this.toast(`${factionName(o.id)} ile savaştasın.`)
        this.callAllies(o.id, this.originId, 'savaş ilanın')
      })
      const extra = this.allyCardExtras(o.id, act)
      card.append(leader, ties, bar, ...extra, acts)
      list.append(card)
    }
    this.domSet('diplo-wallet', `${Math.floor(this.energy)} enerji · ${this.ore} maden · ${this.crystal} kristal`)
  },

  /* ---------- Görevler: hikâye zinciri ve yol gösterici ---------- */

  quest(this: Game): QuestText {
    return QUESTS[Math.min(this.questIdx, QUESTS.length - 1)]
  },

  homePlanetId(this: Game) {
    return UNIVERSES[homeSystem(this.originId)].planets.find((p) => p.home)?.id ?? ''
  },

  /** İkinci eğitim gezegeni: ev sisteminde, ilkinden ve evden farklı en yakın inilebilir gezegen. */
  pickSecondPlanet(this: Game) {
    const home = this.planets.find((p) => p.def.home)
    let best = ''
    let bd = Infinity
    for (const p of this.planets) {
      if (p.def.home || p.def.landable === false || p.def.heat || p.def.id === this.questPlanetId) continue
      const d = home ? p.pos.distanceTo(home.pos) : p.pos.length()
      if (d < bd) {
        bd = d
        best = p.def.id
      }
    }
    return best
  },

  pickFirstPlanet(this: Game) {
    if (this.planets.some((p) => p.def.id === 'ay')) return 'ay'
    const home = this.planets.find((p) => p.def.home)
    let best = ''
    let bd = Infinity
    for (const p of this.planets) {
      if (p.def.home || p.def.landable === false || p.def.heat) continue
      const d = home ? p.pos.distanceTo(home.pos) : p.pos.length()
      if (d < bd) {
        bd = d
        best = p.def.id
      }
    }
    return best
  },

  planetName(this: Game, id: string, system?: UniId) {
    const live = this.planets.find((p) => p.def.id === id)
    if (live) return live.def.name
    const uni = system ? UNIVERSES[system] : Object.values(UNIVERSES).find((u) => u.planets.some((p) => p.id === id))
    return uni?.planets.find((p) => p.id === id)?.name ?? id
  },

  /** Görevin hedefi (rota) ve ekranda yazılacak adı. */
  questTarget(this: Game): { route: RouteTarget | null; name: string } {
    const q = this.quest()
    const home = homeSystem(this.originId)
    const homeId = this.homePlanetId()
    switch (q.id) {
      case 'fly':
      case 'land':
      case 'clear':
      case 'outpost':
        return { route: { kind: 'planet', id: this.questPlanetId, system: home }, name: this.planetName(this.questPlanetId, home) }
      case 'orbit':
      case 'outpost2':
        return { route: { kind: 'planet', id: this.questPlanet2, system: home }, name: this.planetName(this.questPlanet2, home) }
      case 'meet':
        return { route: null, name: this.envoyFac ? factionName(this.envoyFac) : 'komşu tür' }
      case 'silent':
      case 'scan':
        return { route: null, name: '' }
      case 'walk':
      case 'mine':
      case 'order':
      case 'fortify':
      case 'wave':
      case 'squad':
        return { route: { kind: 'planet', id: homeId, system: home }, name: this.planetName(homeId, home) }
      case 'upgrade':
        return { route: null, name: '' }
      case 'gate': {
        const next = UNIVERSES[this.universeId === home ? home : this.universeId].holes.find((h) => h.kind === 'worm' && h.to)?.to as UniId | undefined
        const to = this.universeId === home ? next : null
        return to ? { route: { kind: 'worm', id: to, system: to }, name: UNIVERSES[to].name } : { route: null, name: '' }
      }
      case 'aa':
      case 'capture':
      case 'border': {
        let best: Colony | null = null
        let score = Infinity
        for (const c of Object.values(this.colonies)) {
          if (!c || this.mine(c)) continue
          const hops = this.hopsTo(c.universe)
          if (hops < 0) continue
          // Önce eğitim karakolu (aa/capture: senin sisteminde; border: rakibin sınır karakolu), sonra düşman
          // ırkın küçük kolonileri; ana üsler ve barıştaki ırklar en sona.
          const post = q.id === 'border' ? c.borderPost : c.tutorialPost && !c.borderPost
          const isHomeBase = Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home)
          const sc = (post ? 0 : 1000) + (this.hostileToPlayer(c.owner) ? 0 : 500) + (isHomeBase ? 200 : 0) + hops * 10 + c.level
          if (sc < score) {
            score = sc
            best = c
          }
        }
        return best ? { route: { kind: 'planet', id: best.planetId, system: best.universe }, name: `${best.planetName} (${factionName(best.owner)})` } : { route: null, name: '' }
      }
      case 'avlu':
        return { route: { kind: 'hole', id: 'avlu', system: 'avlu' }, name: 'Sessiz Avlu' }
      default:
        return { route: null, name: '' }
    }
  },

  questDone(this: Game): boolean {
    const q = this.quest()
    const homeC = this.homeColony()
    switch (q.id) {
      case 'fly': {
        const p = this.planets.find((x) => x.def.id === this.questPlanetId)
        return Boolean(p && (this.footPlanet === p || (this.universeId === homeSystem(this.originId) && this.pos.distanceTo(p.pos) < p.def.radius * 3 + 30)))
      }
      case 'land':
        return this.layer === 'foot' && this.footPlanet?.def.id === this.questPlanetId
      case 'walk':
        return this.questWalk >= 22
      case 'mine':
        return this.questFlags.has('mine')
      case 'silent':
        return this.questSilentT >= 3
      case 'scan':
        return this.questFlags.has('scan')
      case 'clear': {
        const p = this.planets.find((x) => x.def.id === this.questPlanetId)
        return Boolean(p && (this.cleared.has(p.def.id) || this.nativesLeftOf(p) <= 0 || this.colonies[p.def.id]))
      }
      case 'orbit':
        return this.questFlags.has('garibanGone') || Boolean(this.colonies[this.questPlanet2])
      case 'outpost2': {
        const c = this.colonies[this.questPlanet2]
        return Boolean(c && this.mine(c))
      }
      case 'order':
        return this.questFlags.has('order')
      case 'meet':
        return this.questFlags.has('meet') || this.questFlags.has('diplo')
      case 'fortify':
        return Boolean(homeC && (homeC.turrets.length > this.questBase.turrets || homeC.level > this.questBase.level))
      case 'wave':
        return Boolean(homeC && homeC.wave > this.questBase.wave)
      case 'upgrade':
        return this.questFlags.has('upgrade')
      case 'gate':
        return this.universeId !== homeSystem(this.originId) || this.questFlags.has('gate')
      case 'outpost': {
        const c = this.colonies[this.questPlanetId]
        return Boolean(c && this.mine(c)) || this.colonyCount() > this.questBase.colonies
      }
      case 'squad':
        return this.questFlags.has('squad') || this.squadSize() > 0
      case 'capture':
      case 'border':
        return this.captured > this.questBase.captured
      case 'airdef':
        // İki aşama: önce eğitim hedeflerini gemiyle vur, sonra hava savunma kur ve taretin akıncıları düşürmesini izle.
        return this.airStage >= 2 && this.questFlags.has('bomberGone')
      case 'aa': {
        if (this.questFlags.has('aaDown') || this.captured > this.questBase.captured) return true
        const tc = this.questTargetColony()
        return Boolean(tc && !tc.turrets.some((t) => t.alive && t.kind === 'hava'))
      }
      case 'avlu': {
        if (this.universeId !== 'avlu') return false
        const hole = this.holes.find((h) => h.kind === 'hole')
        return Boolean(hole && this.pos.distanceTo(hole.pos) < hole.rs * (hole.rs > 100 ? 2.4 : 7))
      }
      default:
        return false
    }
  },

  questStart(this: Game, i: number, quiet = false) {
    this.questIdx = Math.min(i, QUESTS.length - 1)
    const homeC = this.homeColony()
    this.questBase = {
      colonies: this.colonyCount(),
      turrets: homeC?.turrets.length ?? 0,
      level: homeC?.level ?? 0,
      wave: homeC?.wave ?? 0,
      captured: this.captured,
    }
    this.questFlags.clear()
    this.questWalk = 0
    this.questSilentT = 0
    this.scoutT = 0
    const t = this.questTarget()
    // Önceki görevin rotası (ve çizgisi) yeni görevde asılı kalmasın.
    if (t.route) this.route = t.route
    else if (this.routeByQuest) this.route = null
    this.routeByQuest = Boolean(t.route)
    if (!quiet) {
      // Görev tamamlanınca kısa bir kutlama, ardından yeni görevin brifingi (dünya durur, okunmadan geçilmez).
      this.briefPending = this.questIdx
      this.briefT = 3.2
      document.getElementById('quest')?.classList.add('fresh')
    }
    if (this.quest().id === 'aa') {
      // Hedef üssün en az bir hava savunma tareti olsun (yoksa birini hava savunmaya çevir).
      const tc = this.questTargetColony()
      if (tc && !tc.turrets.some((t) => t.kind === 'hava') && tc.turrets.length) {
        tc.turrets[0].kind = 'hava'
        const pl = this.planetOf(tc)
        if (pl && tc.root) this.attachColony(tc, pl)
      }
    }
    if (this.quest().id === 'airdef') {
      this.airStage = 0
      this.droneKills = 0
      this.bomberT = -1
      this.spawnDrones()
    }
    if (this.quest().id === 'orbit') this.ensureGaribanGuard()
    if (this.quest().id === 'meet') this.spawnEnvoy()
    if (this.quest().id === 'walk' && !this.save.settings.guide && this.testBrief && !quiet) this.tourPending = !this.tourDone
    if (this.quest().id === 'wave') {
      // Dalga görevi başlayınca bekletmeden ilk dalga yaklaşır.
      const homeC = this.homeColony()
      if (homeC && homeC.state === 'idle') homeC.countdown = Math.min(homeC.countdown, 25)
    }
    this.paintQuest(true)
  },

  /** "Elçiyle konuş" adımı: savaşta olmadığın bir ırk (tercihen bu sistemin sahibi) elçi filosu gönderir. Herkesle
   *  savaştaysan komşu ırk ateşkes ister (ilişki gergine çıkar). Elçi ateş etmez, seni bulur, I ile konuşulur. */
  spawnEnvoy(this: Game) {
    if (this.fleets.some((f) => f.envoy)) return
    const alive = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !this.extinct.has(id))
    const atPeace = alive.filter((id) => stance(this.relOf(id)) !== 'savaş')
    const local = (list: OriginId[]) => list.find((id) => homeSystem(id) === this.universeId)
    const links = UNIVERSES[this.universeId].holes.filter((h) => h.kind === 'worm' && h.to).map((h) => h.to)
    const near = (list: OriginId[]) => list.find((id) => links.includes(homeSystem(id)))
    let fac = local(atPeace) ?? near(atPeace) ?? atPeace[0]
    if (!fac) {
      fac = local(alive) ?? near(alive) ?? alive[0]
      if (!fac) return
      const r = this.relOf(fac)
      r.rel = Math.max(r.rel, 0)
      this.toast(`${factionName(fac)} ateşkes istiyor: elçi gönderdiler.`)
    }
    this.envoyFac = fac
    vA.set(0, 0, -1).applyQuaternion(this.quat)
    const at = this.pos.clone().addScaledVector(vA, 160).add(new Vector3(40, 10, 0))
    const f = this.spawnFleet(2, 1, at, 'hunt')
    f.faction = fac
    f.envoy = true
    f.talked = false
    f.scout = false
    f.lastKnown.copy(this.pos)
    this.feed('🏳', `${factionName(fac)} elçisi geliyor (I — konuş)`, 'info')
  },

  questTitle(this: Game, q: QuestText, target: string) {
    const name = target || 'hedef'
    return q.title.replace("{target}'a", dative(name)).replace('{target}', name)
  },

  /** 'aa' ve 'capture' adımlarının hedef düşman üssü. */
  questTargetColony(this: Game): Colony | null {
    const r = this.route
    if (r && r.kind === 'planet') {
      const c = this.colonies[r.id]
      if (c && !this.mine(c)) return c
    }
    const t = this.questTarget()
    const id = t.route?.kind === 'planet' ? t.route.id : ''
    const c = id ? this.colonies[id] : null
    return c && !this.mine(c) ? c : null
  },

  bomberTick(this: Game, dt: number) {
    if (this.quest().id === 'airdef' && this.mode === 'map') {
      const homeC = this.homeColony()
      const hasAA = Boolean(homeC?.turrets.some((t) => t.alive && t.kind === 'hava'))
      if (this.airStage === 0 && this.questFlags.has('droneHit') && !this.fleets.some((f) => f.drone) && !this.enemies.some((e) => e.alive && e.drone)) {
        // Çatışmadan kaçıldıysa hedefler yeniden belirir; ikisi de vurulunca 2. aşama.
        if (this.droneKills >= 2) this.questFlags.add('droneGone')
        else {
          this.questFlags.delete('droneHit')
          this.spawnDrones()
        }
      }
      if (this.airStage === 0 && this.questFlags.has('droneGone')) {
        this.airStage = 1
        this.questFlags.delete('bomberGone')
        this.celebrate('✔ Hedefler düştü', 'Şimdi üssüne hava savunma tareti kur')
        this.paintQuest(true)
      }
      if (this.airStage === 1 && hasAA) {
        this.airStage = 2
        this.questFlags.delete('bomberGone')
        this.bomberT = 6
        this.toast('Hava savunma tareti kuruldu. Akıncılar geliyor: yukarı bak ve taretin onları nasıl düşürdüğünü izle.')
        this.paintQuest(true)
      }
    }
    if (this.bomberT > 0) {
      this.bomberT -= dt
      if (this.bomberT <= 0) this.spawnBombers()
    }
    for (const f of this.fleets) {
      if (!f.bomber) continue
      const c = this.homeColony()
      const planet = c ? this.planetOf(c) : null
      if (!c || !planet) continue
      const up = this.worldDir(c.dir, planet, vO1)
      // Üssün üstünde dönerek bombalar.
      f.angle += dt * 0.5
      vO2.set(Math.cos(f.angle), 0, Math.sin(f.angle)).multiplyScalar(26)
      vO2.addScaledVector(up, -vO2.dot(up))
      const want = vO3.copy(planet.pos).addScaledVector(up, planet.def.radius + 55).add(vO2)
      f.pos.lerp(want, 1 - Math.exp(-0.8 * dt))
      f.root.position.copy(f.pos)
      f.searchLeft -= dt
      if (f.drone) continue
      if (f.searchLeft <= 0) {
        f.searchLeft = 4
        const at = this.surfacePos(up, planet, 2, new Vector3())
        this.tracers.fire(f.pos, at, 0xff5a3a, 0.35, 0.3)
        this.fx.explosion(at, 0xff7a3a, 1.2, up.clone())
        c.hull = Math.max(c.hullMax * 0.35, c.hull - c.hullMax * 0.04)
        this.paintCoreBar(c)
      }
    }
  },

  /** Eğitim hedefleri: üssün üstünde süzülen iki zararsız akıncı; gemine binip vurursun. */
  spawnDrones(this: Game) {
    const c = this.homeColony()
    const planet = c ? this.planetOf(c) : null
    if (!c || !planet) return
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 55)
    this.spawnFleet(2, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.bomber = true
      f.drone = true
      f.faction = this.pickAttacker(c)
      f.talked = true
      f.small = true
      f.searchLeft = 999
    }
    this.toast('Üssünün üstünde iki eğitim hedefi süzülüyor. Gemine bin (L), yanlarına uç ve vur: ateş etmezler.')
  },

  spawnBombers(this: Game) {
    const c = this.homeColony()
    const planet = c ? this.planetOf(c) : null
    if (!c || !planet) return
    const foe = this.pickAttacker(c)
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 160)
    this.spawnFleet(2, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.bomber = true
      f.faction = foe
      f.talked = true
      f.small = true
      f.searchLeft = 3
    }
    this.raidAlarm(`${factionName(foe)} akıncıları üssünü bombalamaya geliyor! Hava savunma taretin vurur; sen de gemiyle kapışabilirsin.`)
  },

  raidAlarm(this: Game, msg: string) {
    this.audio.warning()
    this.toast(msg)
    this.feed('⚠', msg, 'bad')
  },

  questEvent(this: Game, kind: string, _id = '') {
    this.questFlags.add(kind)
    if (kind === 'capture') this.captured++
    if (kind === 'capture' && _id) this.noteConquest(this.originId, _id)
  },

  /** Görev ilerlemesi: dört kez saniyede kontrol; tamamlanınca ödül ve sıradaki adım. */
  questTick(this: Game, dt: number) {
    if (this.briefPending >= 0) {
      this.briefT -= dt
      const calm = this.mode === 'map' && !this.encounter && !this.fading && !this.enemies.some((e) => e.alive) && !this.photo
      if (!this.testBrief) this.briefPending = -1
      else if (this.briefT <= 0 && calm && this.save.settings.guide) {
        const i = this.briefPending
        this.briefPending = -1
        this.openBriefing(i)
      } else if (!this.save.settings.guide) this.briefPending = -1
    }
    if (this.tourPending && !this.briefing && this.layer === 'foot' && this.mode === 'map' && !this.fading && !this.encounter && this.footPlanet?.def.id === this.homePlanetId()) {
      this.tourPending = false
      this.coreTour()
    }
    if (this.quest().id === 'orbit' && this.universeId === homeSystem(this.originId) && !this.fighting()) this.ensureGaribanGuard()
    if (this.layer === 'foot' && this.footSpeed > 0.5) this.questWalk += this.footSpeed * dt
    if (this.layer === 'ship' && this.silent && this.mode === 'map') this.questSilentT += dt
    this.questDoneT = Math.max(0, this.questDoneT - dt)
    this.questT -= dt
    if (this.questT > 0) return
    this.questT = 0.25
    const q = this.quest()
    if (q.id !== 'free' && this.questDone()) {
      const name = this.questTarget().name
      this.questLog.push(this.questTitle(q, name))
      const reward = 10 + this.questIdx * 5
      this.energy += reward
      this.addScore(15)
      this.audio.quest()
      this.feed('✔', `Görev: ${this.questTitle(q, name)} +${reward}`, 'good')
      this.celebrate(`✔ ${this.questTitle(q, name)}`, `+${reward} enerji`)
      this.questDoneT = 1.6
      if (q.id === 'avlu') this.showStory('Son', EPILOGUE, 'Devam et')
      if (q.id === 'upgrade') this.darkForest()
      this.questStart(this.questIdx + 1)
      return
    }
    // Rota başka yere çevrildiyse ve görevin hedefi varsa, varılınca görev hedefine geri dön.
    const t = this.questTarget()
    if (t.route && !this.route) {
      this.route = t.route
      this.routeByQuest = true
    }
    this.paintQuest(false)
  },

  skipQuest(this: Game) {
    const q = this.quest()
    if (q.id === 'free') return
    this.questLog.push(`${this.questTitle(q, this.questTarget().name)} (atlandı)`)
    this.questStart(this.questIdx + 1)
    this.renderJournal()
  },

  /** Görev brifingi: ne yapacağın, neden ve hangi tuşla. Kapatana kadar dünya bekler. */
  openBriefing(this: Game, i: number) {
    const q = QUESTS[Math.min(i, QUESTS.length - 1)]
    const t = this.questTarget()
    this.briefing = true
    this.input.exitLock()
    this.domSet('brief-ch', q.id === 'free' ? q.chapter : `${q.chapter} · Adım ${i + 1}/${QUESTS.length - 1}`)
    this.domSet('brief-title', this.questTitle(q, t.name))
    this.domSet('brief-story', q.story)
    this.domSet('brief-how', this.touchy() ? q.touch : q.hint)
    this.domSet('brief-go', this.touchy() ? 'Anladım' : 'Anladım (Enter)')
    must<HTMLElement>('briefing').classList.remove('hidden')
    this.audio.quest()
  },

  closeBriefing(this: Game) {
    if (!this.briefing) return
    this.briefing = false
    if (!this.touchy()) this.input.requestLock()
    must<HTMLElement>('briefing').classList.add('hidden')
    this.snapCamera = true
    window.setTimeout(() => document.getElementById('quest')?.classList.remove('fresh'), 2500)
    if (this.quest().id === 'walk' && !this.tourDone) this.tourPending = true
  },

  startCine(this: Game, at: Vector3, up: Vector3, caps: string[], radius = 16, height = 7, each = 4.2, title = '') {
    this.cine = { t: 0, caps, each, at: at.clone(), up: up.clone().normalize(), radius, height }
    this.domSet('cine-title', title)
    this.input.exitLock()
    document.body.classList.add('cine-on')
    must<HTMLElement>('cine').classList.remove('hidden')
    this.domSet('cine-cap', caps[0])
  },

  endCine(this: Game) {
    this.cine = null
    const st = this.storyAfterCine
    this.storyAfterCine = null
    if (st) window.setTimeout(() => this.showStory(st.eyebrow, st.text, st.button), 50)
    document.body.classList.remove('cine-on')
    must<HTMLElement>('cine').classList.add('hidden')
    this.snapCamera = true
    if (!this.touchy() && this.mode === 'map') this.input.requestLock()
  },

  /** Çekim karesi: döner kamera + altyazı; Enter/Boşluk/dokunuş sonraki altyazıya geçer. */
  tickCine(this: Game, dt: number) {
    const c = this.cine
    if (!c) return
    const skip = this.input.pressed('Enter') || this.input.pressed('Space') || this.input.pressed('Escape') || this.cineTap
    this.cineTap = false
    const idx0 = Math.floor(c.t / c.each)
    c.t += dt
    if (skip) c.t = (idx0 + 1) * c.each
    const idx = Math.floor(c.t / c.each)
    if (idx >= c.caps.length) {
      this.endCine()
      return
    }
    if (idx !== idx0) {
      this.domSet('cine-cap', c.caps[idx])
      if (idx >= 2) this.domSet('cine-title', '')
    }
    vO1.set(1, 0, 0)
    if (Math.abs(vO1.dot(c.up)) > 0.9) vO1.set(0, 0, 1)
    vO1.addScaledVector(c.up, -vO1.dot(c.up)).normalize()
    const shot = c.shots?.[Math.min(idx, c.shots.length - 1)]
    if (shot) {
      // Çekim listesi: her altyazının kendi kamera hareketi (vinç yukarı/aşağı, yaklaşma, yan kayma).
      // Hareket yumuşak başlar ve yavaşlayarak biter; çekimler arası geçiş kamerayı kaydırarak bağlanır.
      const local = clamp((c.t - idx * c.each) / c.each, 0, 1)
      const e = local * local * (3 - 2 * local)
      const R = c.radius
      const ang = shot.a0 + (shot.a1 - shot.a0) * e
      const dist = (shot.d0 + (shot.d1 - shot.d0) * e) * R
      const h = (shot.h0 + (shot.h1 - shot.h0) * e) * R
      const fh = (shot.f0 + (shot.f1 - shot.f0) * e) * R
      vO1.applyAxisAngle(c.up, ang)
      vO3.copy(c.at).addScaledVector(vO1, dist).addScaledVector(c.up, h)
      if (shot.side) {
        vO2.crossVectors(c.up, vO1).normalize()
        vO3.addScaledVector(vO2, (e - 0.5) * shot.side * R)
      }
      vO2.copy(c.at).addScaledVector(c.up, fh)
      const k = c.fresh === false ? 1 - Math.exp(-3.2 * dt) : 1
      c.fresh = false
      this.camera.position.lerp(vO3, k)
      if (!c.look) c.look = vO2.clone()
      c.look.lerp(vO2, k)
      this.camera.up.copy(c.up)
      this.camera.lookAt(c.look)
      return
    }
    // Varsayılan: yerden yükselen yavaş bir yörünge.
    vO1.applyAxisAngle(c.up, c.t * 0.22)
    this.camera.position.copy(c.at).addScaledVector(vO1, c.radius).addScaledVector(c.up, c.height + Math.sin(c.t * 0.3) * 1.5)
    this.camera.up.copy(c.up)
    this.camera.lookAt(vO2.copy(c.at).addScaledVector(c.up, 2.5))
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    attackSound(rig: Rig, at: Vector3, scale?: number): void;
    openPhoto(): void;
    closePhoto(): void;
    bindPhotoInput(): void;
    photoCamera(): void;
    cyclePhotoFilter(): void;
    savePhoto(): void;
    relOf(id: OriginId): Relation;
    fleetFaction(): OriginId;
    tierMul(o: OriginId): 1 | 1.35 | 1.8;
    powerRatio(fleet: Fleet): number;
    talkedRecently(fac: OriginId): boolean;
    openEncounter(fleet: Fleet): void;
    encounterChoose(choice: Choice): void;
    encounterKeys(): void;
    paintEncSel(): void;
    closeEncounter(): void;
    renderTrade(): void;
    addRes(g: {
        energy?: number;
        ore?: number;
        crystal?: number;
    }): void;
    resText(g: {
        energy?: number;
        ore?: number;
        crystal?: number;
    }): string;
    tickDiplo(dt: number): void;
    openDiplo(): void;
    renderAllyBoard(list: HTMLElement): void;
    contractText(k: Contract): string;
    stanceGuide(f: OriginId, full?: boolean): string[];
    askResources(f: OriginId, roll?: number): {
        ok: boolean;
        why: string;
    };
    allyCardExtras(f: OriginId, act: (label: string, ok: boolean, fn: () => void) => void): HTMLElement[];
    renderDiplo(): void;
    quest(): QuestText;
    homePlanetId(): string;
    pickSecondPlanet(): string;
    pickFirstPlanet(): string;
    planetName(id: string, system?: UniId): string;
    questTarget(): {
        route: RouteTarget | null;
        name: string;
    };
    questDone(): boolean;
    questStart(i: number, quiet?: boolean): void;
    spawnEnvoy(): void;
    questTitle(q: QuestText, target: string): string;
    questTargetColony(): Colony | null;
    bomberTick(dt: number): void;
    spawnDrones(): void;
    spawnBombers(): void;
    raidAlarm(msg: string): void;
    questEvent(kind: string, _id?: string): void;
    questTick(dt: number): void;
    skipQuest(): void;
    openBriefing(i: number): void;
    closeBriefing(): void;
    startCine(at: Vector3, up: Vector3, caps: string[], radius?: number, height?: number, each?: number, title?: string): void;
    endCine(): void;
    tickCine(dt: number): void;
  }
}
