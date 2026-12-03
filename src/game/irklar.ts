// Karakol topları, ırk hamleleri, ittifak anlaşmaları (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Group, Vector3 } from 'three'
import { ORIGINS, UNIVERSES, homeSystem, type OriginId, type PlanetDef, type UniId } from '../origins'
import { HOME_GRACE, RAZE_LOCK, BOT_WAVE_GAP, TURRET_HULL, coreHullMax, type TurretKind, TURRET_MAX_LVL, turretLvlMul, turretSlots, type Colony } from '../colony'
import { CHARACTER, WAR } from '../races'
import { CALL_ANSWER, DUE_ANSWER, LOAN_TIME, compensation, judgeCall, judgeHonor, judgeLoan, type Contract, type WarCall } from '../alliance'
import { factionName } from '../species'
import { SLOTS, type Cost } from '../parts'
import { PERSONA, bump, friendly } from '../diplomacy'
import { type Sortie, type Fleet, type Planet, factionTo, vO1, vO2, clamp, must } from './shared'

export const irklarMethods = {
  /** Bot karakolları yakındaki oyuncu gemisine ateş eder; seviye arttıkça daha sık ve sert.
   *  Hava savunma taretleri de menzildeki gemiye ateş eder; uzaydan vurularak düşürülebilirler. */
  updateOutpostGuns(this: Game, dt: number) {
    this.coreFloorT = Math.max(0, this.coreFloorT - dt)
    this.coreSpots.length = 0
    this.turretSpots.length = 0
    if (this.mode === 'map') this.updateOwnAA(dt)
    if (this.layer !== 'ship') return
    for (const c of Object.values(this.colonies)) {
      if (c.universe !== this.universeId || this.mine(c) || !c.core) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      const up = this.worldDir(c.dir, planet, new Vector3())
      const pos = this.surfacePos(up, planet, 2.2, new Vector3())
      this.coreSpots.push({ c, planet, pos, up })
      // Dost (barış, ticaret, ittifak) üssün taretleri sana ateş etmez.
      const foeBase = this.hostileToPlayer(c.owner)
      for (const t of c.turrets) {
        if (!t.alive) continue
        const tu = this.worldDir(t.dir, planet, new Vector3())
        const tp = this.surfacePos(tu, planet, 1.8, new Vector3())
        this.turretSpots.push({ c, planet, t, pos: tp, up: tu })
        if (this.mode !== 'map' || !foeBase) continue
        const td = tp.distanceTo(this.pos)
        if (t.kind !== 'hava') {
          // Kara tareti de alçaktan geçen gemiye ateş eder (yaklaşınca gemiyle üs almak kolay olmasın).
          const alt = vO2.copy(this.pos).sub(planet.pos).length() - planet.def.radius
          if (td > 150 || alt > 90) continue
          t.cool = Math.max(0, t.cool - dt)
          if (t.cool > 0) continue
          t.cool = 1.1
          vO1.copy(this.pos).addScaledVector(this.vel, td / 160).sub(tp)
          vO1.x += (Math.random() - 0.5) * 3
          vO1.z += (Math.random() - 0.5) * 3
          if (vO1.lengthSq() < 1e-4) continue
          this.spawnShot(false, tp, vO1.normalize(), (7 + 3 * c.level) * turretLvlMul(t.lvl ?? 1) * this.tierMul(c.owner), 'flak')
          this.fx.flash(tp, 0xffb060, 2.4, 0.12)
          continue
        }
        if (td > this.aaRange(t)) continue
        t.cool = Math.max(0, t.cool - dt)
        if (t.cool > 0) continue
        const lvl = t.lvl ?? 1
        t.cool = Math.max(0.45, 1.25 - 0.2 * lvl)
        vO1.copy(this.pos).addScaledVector(this.vel, td / 230).sub(tp)
        vO1.x += (Math.random() - 0.5) * 4
        vO1.y += (Math.random() - 0.5) * 3
        vO1.z += (Math.random() - 0.5) * 4
        if (vO1.lengthSq() < 1e-4) continue
        vO1.normalize()
        this.spawnShot(false, tp, vO1, (7 + 3 * c.level) * turretLvlMul(lvl) * this.tierMul(c.owner), 'flak')
        this.fx.flash(tp, 0xffb060, 3, 0.14)
        this.audio.laser(true)
        if (!this.aaWarned) {
          this.aaWarned = true
          this.toast(`Hava savunma tareti ateş ediyor! Menzili (~${Math.round(this.aaRange(t))}) senin silahlarından uzun: hızla yaklaş, alçal, kaçın ya da önce ekibinle in.`)
        }
      }
      const d = pos.distanceTo(this.pos)
      if (d > 170 || !foeBase) continue
      c.shipCool = (c.shipCool ?? 1.2) - dt
      if (c.shipCool > 0) continue
      c.shipCool = Math.max(0.55, 2.4 - 0.3 * c.level)
      vO1.copy(this.pos).addScaledVector(this.vel, d / 230).sub(pos)
      vO1.x += (Math.random() - 0.5) * 3
      vO1.y += (Math.random() - 0.5) * 2
      vO1.z += (Math.random() - 0.5) * 3
      if (vO1.lengthSq() < 1e-4) continue
      vO1.normalize()
      this.spawnShot(false, pos, vO1, (5 + 3 * c.level) * this.tierMul(c.owner), 'flak')
      this.audio.laser(true)
    }
  },

  hostileNear(this: Game, reach: number) {
    for (const l of this.locals) if (l.alive && !l.friendly && l.root.position.distanceTo(this.pos) < reach) return true
    for (const u of this.units) if (u.alive && this.hostileToPlayer(u.faction) && u.root.position.distanceTo(this.pos) < reach + u.spec.radius) return true
    return false
  },

  /** En ucuz açık geliştirmenin fiyatı; hepsi tam ise null. */
  cheapestUpgrade(this: Game) {
    let best: Cost | null = null
    for (const sl of SLOTS) {
      if (this.up[sl.id] >= 5) continue
      const c = this.partCost(this.up[sl.id] + 1)
      if (best === null || c.energy < best.energy) best = c
    }
    return best
  },

  canUpgrade(this: Game) {
    return SLOTS.some((sl) => this.up[sl.id] < 5 && this.canPay(this.partCost(this.up[sl.id] + 1)))
  },

  /** Gemi geliştirme yalnız yüzeyde, park edilmiş geminin yanında yapılır. */
  nearParkedShip(this: Game, reach = 9) {
    return this.layer === 'foot' && Boolean(this.footPlanet) && this.pos.distanceTo(this.parkedShip) < reach
  },

  repairCost(this: Game, miss: number) {
    return { energy: Math.ceil(miss * 0.6), ore: Math.ceil(miss / 30) }
  },

  /** Tersanede gövde onarımı (U ekranında ya da R ile). */
  repairShip(this: Game) {
    const miss = Math.ceil(this.hullMax - this.hull)
    if (miss <= 0) return false
    const cost = this.repairCost(miss)
    if (this.energy < cost.energy || this.ore < cost.ore) {
      this.toast(`Onarım: ${cost.energy} enerji · ⛏ ${cost.ore} gerekir.`)
      return false
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.hull = this.hullMax
    this.audio.collect()
    this.toast('Gemi onarıldı: gövde tam.')
    if (this.mode === 'upgrade') this.renderUpgrades()
    return true
  },

  openUpgrades(this: Game) {
    if (this.mode !== 'map' && this.mode !== 'pause') return
    if (this.devFree) {
      this.mode = 'upgrade'
      this.input.exitLock()
      this.renderUpgrades()
      return
    }
    if (!this.nearParkedShip()) {
      if (this.mode === 'pause') this.resume()
      this.toast(this.layer === 'foot' ? 'Gemine yürü; yanındayken U ile parça tak.' : 'Gemiye parça takmak için bir gezegene in, gemine yürü ve U\'ya bas.')
      return
    }
    if (this.enemies.some((e) => e.alive)) {
      this.toast('Savaş sürerken geliştirme yok.')
      if (this.mode === 'pause') this.resume()
      return
    }
    this.mode = 'upgrade'
    this.input.exitLock()
    this.renderUpgrades()
  },

  razedLocked(this: Game, id: string) {
    const t = this.razed.get(id)
    return t !== undefined && this.properTime - t < RAZE_LOCK
  },

  standingOn(this: Game, id: string) {
    return this.layer === 'foot' && this.footPlanet?.def.id === id
  },

  freeDefs(this: Game, uid: UniId, allowHome: boolean) {
    return UNIVERSES[uid].planets.filter(
      (d) => d.landable !== false && !d.heat && (allowHome || !d.home) && !this.colonies[d.id] && !this.standingOn(d.id) && !this.razedLocked(d.id),
    )
  },

  botNotice(this: Game, uid: UniId, msg: string, big = false, a?: OriginId, b?: OriginId) {
    if (this.finLog) return
    // Irklar arası haberler: yalnız tanıdığın ırklar (ikisi de) için.
    if ((a && !this.knownRace(a)) || (b && !this.knownRace(b))) return
    if (uid === this.universeId || uid === homeSystem(this.originId)) this.toast(msg)
    // Karanlık orman başladıktan sonra galaksideki fetihler olay akışına düşer (harita renkleri de değişir).
    else if (big && this.darkForestOn) this.feed('⚑', `${UNIVERSES[uid].name}: ${msg}`, 'info')
  },

  botFound(this: Game, def: PlanetDef, uid: UniId, owner: OriginId, level: number) {
    const c = this.botColony({ def }, owner, level, Math.random, uid)
    c.countdown = BOT_WAVE_GAP
    if (uid === this.universeId) {
      const planet = this.planetOf(c)
      if (planet) this.attachColony(c, planet)
    }
    this.finLog?.push({ kind: 'found', uid, a: owner, b: null, planet: def.name, color: def.color })
    this.raceLog(owner, `${def.name} gezegenine karakol kurdu${uid !== homeSystem(owner) ? ` (${UNIVERSES[uid].name})` : ''}`)
    this.botNotice(uid, `${factionName(owner)} ${def.name} gezegenindeki Garibanları kovup karakol kurdu.`, false, owner)
    return c
  },

  botIncome(this: Game, f: OriginId, k = 1) {
    let inc = 0
    for (const c of Object.values(this.colonies)) {
      if (c.owner !== f) continue
      inc += 4 + c.level * 3 + Math.min(this.capOf(c), c.pop) * 0.25
      // İşçilerin taşıdığı yük (sen gezegendeyken görünür) de ırkın kasasına geçer.
      if ((c.store ?? 0) > 0) {
        inc += c.store ?? 0
        c.store = 0
      }
    }
    this.botStock[f] = Math.min(600, (this.botStock[f] ?? 40) + inc * this.tierMul(f) * k)
  },

  botPay(this: Game, f: OriginId, n: number) {
    if ((this.botStock[f] ?? 0) < n) return false
    this.botStock[f] = (this.botStock[f] ?? 0) - n
    return true
  },

  /** Toplu ilerletme (final montajı ve test): her ırk birer hamle yapar, diplomasi işler. Oyun içinde ırklar
   *  kendi saatlerinde ilerler (bkz. botClocks). */
  botEvent(this: Game) {
    const factions = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !this.extinct.has(id))
    for (const f of factions) {
      this.botIncome(f)
      this.botMove(f)
    }
    this.botDiplomacy(factions)
    this.checkExtinct()
  },

  pactKey(this: Game, a: OriginId, b: OriginId) {
    return a < b ? `${a}|${b}` : `${b}|${a}`
  },

  pacted(this: Game, a: OriginId, b: OriginId) {
    return a !== b && this.botPacts.has(this.pactKey(a, b))
  },

  botDiplomacy(this: Game, factions: OriginId[]) {
    const alive = factions.filter((f) => Object.values(this.colonies).some((c) => c.owner === f))
    if (alive.length < 2) return
    const roll = Math.random()
    if (roll < 0.22) {
      // Yeni ittifak: iki tür el sıkışır (çoğu zaman ortak bir düşmana karşı).
      // Mantıklı ittifak: ortak düşmanı olanlar ve komşular birbirini seçer; yeni savaştığıyla el sıkışmaz.
      const a = alive[Math.floor(Math.random() * alive.length)]
      const others = alive.filter((b) => b !== a && !this.pacted(a, b) && !this.atWarBots(a, b))
      if (!others.length) return
      const score = (b: OriginId) => {
        let k = Math.random() * 0.8
        for (const x of alive) if (x !== a && x !== b && this.atWarBots(a, x) && this.atWarBots(b, x)) k += 1.5
        const ha = homeSystem(a)
        const hb = homeSystem(b)
        if (UNIVERSES[ha].holes.some((h) => h.kind === 'worm' && h.to === hb)) k += 0.6
        return k
      }
      const b = others.sort((x, y) => score(y) - score(x))[0]
      this.botPacts.add(this.pactKey(a, b))
      this.botWars.delete(this.pactKey(a, b))
      this.raceLog(a, `${factionName(b)} ile ittifak kurdu`)
      this.raceLog(b, `${factionName(a)} ile ittifak kurdu`)
      if (this.finLog) {
        this.finLog.push({ kind: 'pact', uid: homeSystem(a), a, b, planet: '', color: UNIVERSES[homeSystem(a)].planets.find((p) => !p.heat)?.color ?? 0x6a7a8a })
        return
      }
      const vsYou = !friendly(this.rel[a]) && !friendly(this.rel[b]) && Math.random() < 0.45
      const told = this.knownRace(a) && this.knownRace(b)
      if (vsYou) {
        if (told) this.feed('⚔', `${factionName(a)} ile ${factionName(b)} sana karşı anlaştı`, 'bad')
        this.raidT = Math.min(this.raidT, 60)
      } else if (told) this.feed('🤝', `${factionName(a)} ile ${factionName(b)} ittifak kurdu`, 'info')
      this.diploLog.push(`${factionName(a)} + ${factionName(b)}${vsYou ? ' (sana karşı)' : ''}`)
    } else if (roll < 0.36 && this.botPacts.size) {
      // İhanet: ittifaklar uzun sürmez.
      // İhanet: en dengesiz ittifak bozulur (güçlenen taraf zayıfı sırtından vurur). Kuzenler (Altın-Tombiş) daha sadıktır.
      const power = (f: OriginId) => Object.values(this.colonies).reduce((n, c) => n + (c.owner === f ? c.pop + c.level * 3 : 0), 0)
      const keys = [...this.botPacts].sort((x, y) => {
        const r = (k: string) => {
          const [p, q] = k.split('|') as OriginId[]
          const pp = power(p) + 1
          const qq = power(q) + 1
          return Math.max(pp / qq, qq / pp) * (k === this.pactKey('kepler452', 'tombis') ? 0.35 : 1) * (0.7 + Math.random() * 0.6)
        }
        return r(y) - r(x)
      })
      const k = keys[0]
      this.botPacts.delete(k)
      let [a, b] = k.split('|') as OriginId[]
      if (power(b) > power(a)) [a, b] = [b, a]
      this.botWars.set(k, this.properTime)
      this.raceLog(a, `${factionName(b)} ile ittifakını bozdu (ihanet)`)
      this.raceLog(b, `${factionName(a)} ihanet etti`)
      if (this.finLog) {
        this.finLog.push({ kind: 'betray', uid: homeSystem(b), a, b, planet: '', color: UNIVERSES[homeSystem(b)].planets.find((p) => !p.heat)?.color ?? 0x6a7a8a })
        return
      }
      if (this.knownRace(a) && this.knownRace(b)) this.feed('✖', `${factionName(a)} ile ${factionName(b)} arasındaki ittifak bozuldu`, 'info')
      this.diploLog.push(`${factionName(a)} ✖ ${factionName(b)}`)
    }
  },

  dlog(this: Game, text: string) {
    const m = Math.floor(this.properTime / 60)
    this.diploJournal.push(`${m}. dk · ${text}`)
    if (this.diploJournal.length > 60) this.diploJournal.splice(0, this.diploJournal.length - 60)
  },

  relBetween(this: Game, a: OriginId, b: OriginId): number {
    if (a === b) return 100
    if (a === this.originId) return this.relOf(b).rel
    if (b === this.originId) return this.relOf(a).rel
    const v = this.botRel.get(this.pactKey(a, b))
    if (v !== undefined) return v
    return this.pacted(a, b) ? 65 : this.atWarBots(a, b) ? -55 : 5
  },

  alliedWith(this: Game, a: OriginId, b: OriginId) {
    if (a === b) return false
    if (a === this.originId) return this.relOf(b).ally
    if (b === this.originId) return this.relOf(a).ally
    return this.pacted(a, b)
  },

  atWarWith(this: Game, a: OriginId, b: OriginId) {
    if (a === b) return false
    if (a === this.originId || b === this.originId) {
      const r = this.relOf(a === this.originId ? b : a)
      return !r.ally && !r.vassal && r.rel <= -30
    }
    return this.atWarBots(a, b)
  },

  /** İlişkiyi değiştir; düşen ittifak bozulur (gerekçesi geçmişe yazılır). */
  shiftRel(this: Game, a: OriginId, b: OriginId, d: number, why = '') {
    if (a === b) return
    if (a === this.originId || b === this.originId) {
      const o = a === this.originId ? b : a
      const r = this.relOf(o)
      const was = r.ally
      bump(r, d)
      if (d < 0) r.trust = Math.max(0, r.trust + d * 0.6)
      else r.trust = Math.min(100, r.trust + d * 0.3)
      if (was && !r.ally) {
        this.raceLog(o, `seninle ittifakı bozuldu${why ? ` (${why})` : ''}`)
        this.feed('✖', `${factionName(o)} ile ittifakın bozuldu${why ? `: ${why}` : ''}`, 'bad')
      }
      return
    }
    const k = this.pactKey(a, b)
    const v = clamp(this.relBetween(a, b) + d, -100, 100)
    this.botRel.set(k, v)
    if (this.pacted(a, b) && v < 15) {
      this.botPacts.delete(k)
      this.raceLog(a, `${factionName(b)} ile ittifakı bozuldu${why ? ` (${why})` : ''}`)
      this.raceLog(b, `${factionName(a)} ile ittifakı bozuldu${why ? ` (${why})` : ''}`)
      this.diploLog.push(`${factionName(a)} ✖ ${factionName(b)}${why ? ` (${why})` : ''}`)
      if (this.knownRace(a) && this.knownRace(b)) this.feed('✖', `${factionName(a)} ile ${factionName(b)} ittifakı bozuldu${why ? `: ${why}` : ''}`, 'info')
    }
  },

  /** a, b'ye savaş açar (sen de olabilirsin). */
  declareWarOn(this: Game, a: OriginId, b: OriginId, where: string) {
    if (a === b || this.alliedWith(a, b)) return
    if (a === this.originId || b === this.originId) {
      const o = a === this.originId ? b : a
      const r = this.relOf(o)
      r.known = true
      r.rel = Math.min(r.rel, -70)
      r.trade = false
      r.ally = false
      if (b === this.originId) this.raceLog(a, `sana savaş açtı (${where})`)
      return
    }
    this.botRel.set(this.pactKey(a, b), Math.min(this.relBetween(a, b), -55))
    this.warDeclared(a, b, where)
  },

  /** Tarafın gücü (sen için: kolonilerin, ekibin, eşlik gemilerin). */
  partyPower(this: Game, p: OriginId) {
    if (p !== this.originId) return this.botPower(p)
    let n = 0
    for (const c of Object.values(this.colonies)) if (c && this.mine(c)) n += Math.min(c.pop, this.capOf(c)) + this.shipsOf(c) * 2 + c.turrets.filter((t) => t.alive).length * 2
    n += this.squad.length + this.units.filter((u) => u.alive && (u.squad || u.assault)).length + this.escorts.length * 2
    return n
  },

  /** Verilebilir asker: her üste en az 4 (senin üslerinde 2) kalır. */
  freeTroops(this: Game, p: OriginId) {
    let n = 0
    for (const c of Object.values(this.colonies)) {
      if (!c || c.owner !== p || c.tutorialPost) continue
      n += Math.max(0, Math.floor(c.pop) - (p === this.originId ? 2 : 4))
    }
    return n
  },

  /** Tarafın en güçlü savaş düşmanı (yoksa null). */
  mainFoe(this: Game, p: OriginId): OriginId | null {
    let best: OriginId | null = null
    let bp = -1
    for (const o of ORIGINS) {
      if (o.id === p || this.extinct.has(o.id) || !this.atWarWith(p, o.id)) continue
      const pw = this.partyPower(o.id)
      if (pw > bp) {
        bp = pw
        best = o.id
      }
    }
    if (p !== this.originId && this.atWarWith(p, this.originId) && this.partyPower(this.originId) > bp) best = this.originId
    return best
  },

  alliesOf(this: Game, p: OriginId) {
    const out: OriginId[] = []
    for (const o of ORIGINS) if (o.id !== p && !this.extinct.has(o.id) && this.alliedWith(p, o.id)) out.push(o.id)
    if (p !== this.originId && this.relOf(p).ally && !out.includes(this.originId)) out.push(this.originId)
    return out
  },

  hopsBetween(this: Game, a: UniId, b: UniId) {
    const h = this.hopsTo(b, a)
    return h < 0 ? 9 : h
  },

  allyAlert(this: Game) {
    const pending = this.warCalls.some((c) => c.to === this.originId) || this.contracts.some((k) => this.waitingOnPlayer(k))
    document.getElementById('btn-diplo')?.classList.toggle('alert', pending)
    if (pending && !must<HTMLElement>('diplo').classList.contains('hidden')) this.renderDiplo()
  },

  waitingOnPlayer(this: Game, k: Contract) {
    const me = this.originId
    return (k.state === 'ask' && k.lender === me) || (k.state === 'offer' && k.borrower === me) || (k.state === 'due' && k.borrower === me) || (k.state === 'failed' && k.borrower === me && k.t > 0)
  },

  /** Savaş açılan taraf müttefiklerini çağırır (sen çağrıldıysan Diplomasi'den yanıtlarsın). */
  callAllies(this: Game, victim: OriginId, aggressor: OriginId, where: string, manual = false) {
    if (this.finLog || victim === aggressor) return 0
    const key = `${victim}>${aggressor}`
    if (!manual && (this.callCd.get(key) ?? -1e9) > this.allyClock - 240) return 0
    this.callCd.set(key, this.allyClock)
    let n = 0
    for (const z of this.alliesOf(victim)) {
      if (z === aggressor || this.extinct.has(z)) continue
      if (this.atWarWith(z, aggressor)) continue
      if (this.warCalls.some((c) => c.from === victim && c.to === z && c.foe === aggressor)) continue
      const quick = Math.random() < 0.3
      const call: WarCall = { id: ++this.allySeq, from: victim, to: z, foe: aggressor, t: z === this.originId ? CALL_ANSWER : quick ? 1 + Math.random() * 2 : 6 + Math.random() * 34, made: this.allyClock }
      this.warCalls.push(call)
      n++
      this.raceLog(victim, `${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdı (${where})`)
      if (z === this.originId) {
        this.audio.warning()
        this.toast(`Müttefikin ${factionName(victim)} seni ${factionTo(aggressor)} karşı savaşa çağırıyor! Diplomasi'den yanıtla (${CALL_ANSWER} sn).`)
        this.feed('📯', `${factionName(victim)} seni ${factionTo(aggressor)} karşı savaşa çağırıyor`, 'bad')
      } else if (victim === this.originId) {
        this.feed('📯', `${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdın; düşünüyorlar…`, 'info')
      } else if (this.knownRace(victim) && this.knownRace(z)) this.feed('📯', `${factionName(victim)}, ${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdı`, 'info')
    }
    this.allyAlert()
    return n
  },

  /** Çağrının sonucu: kabul edilirse ortak savaş, reddedilirse ilişki düşer. */
  resolveCall(this: Game, call: WarCall, accept: boolean, why: string) {
    this.warCalls = this.warCalls.filter((c) => c !== call)
    const { from, to, foe } = call
    const me = this.originId
    const nm = (p: OriginId) => (p === me ? 'sen' : factionName(p))
    if (from === me || to === me || foe === me) this.dlog(`Savaşa çağrı: ${nm(from)} → ${nm(to)} (${nm(foe)} karşı): ${accept ? 'KABUL' : 'RET'} — "${why}"${accept ? ' · ortak savaş, ilişki +8' : ' · ilişki −12…−24 (ittifak bozulabilir)'}`)
    if (accept) {
      this.declareWarOn(to, foe, `${factionName(from)} çağrısı`)
      this.shiftRel(to, from, 8)
      this.raceLog(to, `${factionName(from)} çağrısına uyup ${factionTo(foe)} savaş açtı`)
      this.raceLog(from, `${factionName(to)} çağrıya uydu: ${factionName(foe)} ile ortak savaş`)
      if (to === me) this.toast(`${factionName(from)} ile ortak savaştasın: ${factionName(foe)} artık düşmanın.`)
      else if (from === me) {
        this.toast(`${factionName(to)}: "${why}" ${factionTo(foe)} savaş açtılar.`)
        this.feed('🤝', `${factionName(to)} çağrına uydu: ${factionName(foe)} ile ortak savaş`, 'good')
      } else if (foe === me) {
        this.feed('⚔', `${factionName(to)}, ${factionName(from)} çağrısıyla sana savaş açtı`, 'bad')
        this.audio.warning()
      } else if (this.knownRace(to) && this.knownRace(from)) this.feed('🤝', `${factionName(to)}, ${factionName(from)} çağrısıyla ${factionTo(foe)} savaş açtı`, 'info')
    } else {
      const hit = -(12 + Math.random() * 12)
      this.shiftRel(to, from, hit, 'savaşa çağrıya uymadı')
      this.raceLog(to, `${factionName(from)} çağrısını reddetti (${why})`)
      this.raceLog(from, `${factionName(to)} çağrısını reddetti`)
      if (from === me) {
        this.toast(`${factionName(to)} çağrını reddetti: "${why}"`)
        this.feed('✖', `${factionName(to)} savaşa çağrını reddetti`, 'info')
      } else if (to === me) this.feed('✖', `${factionName(from)} çağrısını reddettin: ilişkiniz düştü`, 'bad')
      else if (this.knownRace(to) && this.knownRace(from)) this.feed('✖', `${factionName(to)}, ${factionName(from)} çağrısını reddetti`, 'info')
    }
    this.allyAlert()
  },

  /** Sen: çağrıya yanıt. */
  answerCall(this: Game, id: number, accept: boolean) {
    const call = this.warCalls.find((c) => c.id === id && c.to === this.originId)
    if (!call) return false
    this.resolveCall(call, accept, accept ? 'katıldın' : 'reddettin')
    return true
  },

  judgeCallFor(this: Game, call: WarCall) {
    const { from, to, foe } = call
    return judgeCall({
      kind: CHARACTER[to].kind,
      rel: this.relBetween(to, from),
      myPower: this.partyPower(to),
      callerPower: this.partyPower(from),
      foePower: this.partyPower(foe),
      myFree: this.freeTroops(to),
      commonFoe: this.relBetween(to, foe) < -25,
      pactWithFoe: this.alliedWith(to, foe),
      roll: Math.random(),
    })
  },

  /** Asker ödünç iste (borrower ister, lender karar verir). */
  requestLoan(this: Game, borrower: OriginId, lender: OriginId, troops: number, need: number, foe: OriginId | null = this.mainFoe(borrower)) {
    if (borrower === lender || !this.alliedWith(borrower, lender)) return null
    if (this.contracts.some((k) => k.borrower === borrower && k.lender === lender && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))) return null
    const k: Contract = { id: ++this.allySeq, lender, borrower, troops, need, foe, state: 'ask', t: lender === this.originId ? DUE_ANSWER : 3 + Math.random() * 20, made: this.allyClock, start: 0, deadline: 0, won: [] }
    this.contracts.push(k)
    this.loanCd.set(borrower, this.allyClock)
    this.raceLog(borrower, `${factionName(lender)}'den ${troops} asker istedi (${need} fetihte 1 gezegen)`)
    if (lender === this.originId) {
      this.audio.warning()
      this.toast(`${factionName(borrower)} senden ${troops} asker istiyor (${need} fetihte 1 gezegen senin). Diplomasi'den yanıtla.`)
      this.feed('🛡', `${factionName(borrower)} senden ${troops} asker istiyor${foe ? ` (${factionTo(foe)} karşı)` : ''}`, 'info')
    } else if (borrower === this.originId) this.toast(`${factionName(lender)} isteğini düşünüyor…`)
    else if (this.knownRace(borrower) && this.knownRace(lender)) this.feed('🛡', `${factionName(borrower)}, ${factionName(lender)}'den ${troops} asker istedi`, 'info')
    this.allyAlert()
    return k
  },

  judgeLoanFor(this: Game, k: Contract) {
    const foePow = k.foe ? this.partyPower(k.foe) : 0
    return judgeLoan({
      kind: CHARACTER[k.lender].kind,
      greed: PERSONA[k.lender].greed,
      rel: this.relBetween(k.lender, k.borrower),
      trust: k.borrower === this.originId ? this.relOf(k.lender).trust : 55,
      lenderFree: this.freeTroops(k.lender),
      troops: k.troops,
      need: k.need,
      borrowerPower: this.partyPower(k.borrower),
      // Fetih tek tek üslere: düşmanın bütün gücüyle değil yarısıyla karşılaşılır (ortak savaştaki dostlar da sayılır).
      foePower: k.foe ? Math.max(1, foePow * 0.55 - this.alliesOf(k.borrower).filter((a) => a !== k.lender && k.foe && this.atWarWith(a, k.foe)).reduce((n, a) => n + this.partyPower(a) * 0.2, 0)) : 1e9,
      roll: Math.random(),
    })
  },

  refuseLoan(this: Game, k: Contract, why: string) {
    k.state = 'refused'
    k.note = why
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Asker isteği reddedildi: ${k.lender === this.originId ? 'sen' : factionName(k.lender)} → ${k.borrower === this.originId ? 'sen' : factionName(k.borrower)}, ${k.troops} asker — "${why}" · ilişki −4`)
    this.shiftRel(k.lender, k.borrower, -4)
    this.raceLog(k.lender, `${factionName(k.borrower)}'e asker vermedi (${why})`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} asker vermedi: "${why}"`)
      this.feed('✖', `${factionName(k.lender)} asker isteğini reddetti`, 'info')
    } else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('✖', `${factionName(k.lender)}, ${factionName(k.borrower)}'e asker vermedi`, 'info')
  },

  /** Ödünç askerler yola çıkar: lender'ın en uygun üssünden borrower'ın cepheye en yakın üssüne gerçek sefer. */
  startLoan(this: Game, k: Contract) {
    const own = Object.values(this.colonies).filter((c) => c && c.owner === k.lender && !c.tutorialPost && Math.floor(c.pop) - (k.lender === this.originId ? 2 : 4) > 0)
    const dest = Object.values(this.colonies).filter((c) => c && c.owner === k.borrower && !c.tutorialPost)
    if (!own.length || !dest.length) {
      this.refuseLoan(k, 'Yol yok')
      return
    }
    const src = own.sort((a, b) => b.pop - a.pop)[0]
    const tgt = dest.sort((a, b) => this.hopsBetween(src.universe, a.universe) - this.hopsBetween(src.universe, b.universe) || b.pop - a.pop)[0]
    const troops = Math.min(k.troops, Math.floor(src.pop) - (k.lender === this.originId ? 2 : 4))
    if (troops < 1) {
      this.refuseLoan(k, 'Askerimiz az')
      return
    }
    if (this.shipsOf(src) < 1) src.ships = 1
    const s = this.launchSortie(src, 'loan', tgt.planetId, tgt.universe, troops, Math.max(1, Math.ceil(troops / 6)))
    if (!s) {
      this.refuseLoan(k, 'Yola çıkamadık')
      return
    }
    k.troops = troops
    k.sortie = s.id
    k.state = 'travel'
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Asker ödünç KABUL: ${k.lender === this.originId ? 'sen' : factionName(k.lender)} ${troops} asker yolladı (${src.planetName} → ${tgt.planetName}); şart: ${k.need} fetihte 1 gezegen lender'ın, ${LOAN_TIME / 60} dk süre`)
    this.raceLog(k.lender, `${factionName(k.borrower)}'e ${troops} asker yolladı (${k.need} fetihte 1 gezegen)`)
    this.raceLog(k.borrower, `${factionName(k.lender)}'den ${troops} asker geliyor`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} kabul etti: ${troops} asker ${src.planetName}'dan ${tgt.planetName} üssüne yola çıktı.`)
      this.feed('🤝', `${factionName(k.lender)}: ${troops} asker yolda → ${tgt.planetName} (${k.need} fetihte 1 gezegen onların)`, 'good')
    } else if (k.lender === this.originId) this.feed('🤝', `${troops} askerin ${src.planetName}'dan ${factionName(k.borrower)} üssüne (${tgt.planetName}) yola çıktı`, 'info')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('🤝', `${factionName(k.lender)}, ${factionName(k.borrower)}'e ${troops} asker yolladı`, 'info')
  },

  /** Ödünç sefer vardı: askerler borrower'ın üssüne katılır, anlaşmanın süresi başlar. */
  loanArrive(this: Game, s: Sortie) {
    const k = this.contracts.find((x) => x.sortie === s.id && x.state === 'travel')
    let c = this.colonies[s.target]
    if (k && (!c || c.owner !== k.borrower)) c = Object.values(this.colonies).find((x) => x && x.owner === k.borrower && x.universe === s.uid) ?? (undefined as unknown as Colony)
    this.dropSortie(s)
    if (!k) return
    if (!c) {
      k.state = 'lost'
      k.note = 'varacak üs kalmadı'
      return
    }
    // Ödünç askerler misafirdir: tavanı aşabilir, süre bitince geri dönerler.
    c.pop += s.troops
    k.troops = s.troops
    k.state = 'active'
    k.start = this.allyClock
    k.deadline = this.allyClock + LOAN_TIME
    k.won = []
    this.raceLog(k.borrower, `${factionName(k.lender)} askerleri (${s.troops}) ${c.planetName} üssüne vardı`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} askerleri (${s.troops}) ${c.planetName} üssüne vardı. Anlaşma başladı: ${LOAN_TIME / 60} dk içinde ${k.need} fetih; biri onların.`)
      this.feed('🤝', `${s.troops} ödünç asker ${c.planetName} garnizonunda · ${k.need} fetihte 1 gezegen ${factionName(k.lender)}'in`, 'good')
    } else if (k.lender === this.originId) this.feed('🤝', `Askerlerin ${factionName(k.borrower)} üssüne (${c.planetName}) vardı`, 'info')
  },

  /** Sen dost (barış, ticaret, ittifak) bir ırkın üssüne indin: gemin onarılır, iyileşirsin, ekibin toparlanır.
   *  Üs kuramazsın; aynı gezegende 90 sn'de bir. */
  allyRest(this: Game, planet: Planet) {
    const c = this.colonyHere(planet)
    if (!c || this.mine(c) || this.hostileToPlayer(c.owner)) return false
    const last = this.restCd.get(planet.def.id) ?? -1e9
    if (this.allyClock - last < 90) {
      this.toast(`${factionName(c.owner)} üssü: dost topraktasın (onarım az önce yapıldı).`)
      return true
    }
    this.restCd.set(planet.def.id, this.allyClock)
    const fixed = Math.round(this.hullMax - this.hull)
    this.hull = this.hullMax
    this.shield = this.shieldMax
    this.hp = this.hpMax
    for (const m of this.squad) m.hull = m.hullMax
    const ally = this.relOf(c.owner).ally
    this.raceLog(c.owner, `seni ${c.planetName} üssünde ağırladı`)
    this.toast(`${factionName(c.owner)} üssü (${ally ? 'müttefik' : 'dost'}): gemin onarıldı${fixed > 0 ? ` (+${fixed})` : ''}, ekibin toparlandı. Burada üs kuramazsın.`)
    this.feed('🛠', `${factionName(c.owner)}'in ${c.planetName} üssünde onarıldın`, 'good')
    return true
  },

  /** Dost üste iniş: gemiler onarılır (sefer başındaki sayıya döner), yaralılar toparlanır; sonra yola devam. */
  restArrive(this: Game, s: Sortie) {
    const c = this.colonies[s.target]
    s.rested = true
    if (c && this.pacted(s.by, c.owner)) {
      const fixed = s.start - s.ships
      s.ships = s.start
      s.troops = Math.round(s.troops * 1.15 + 1)
      s.hold = 20
      this.raceLog(s.by, `müttefiki ${factionName(c.owner)}'in ${c.planetName} üssüne inip onarıldı (${fixed} gemi)`)
      this.raceLog(c.owner, `${factionName(s.by)} filosunu ${c.planetName}'da ağırladı`)
      if (this.knownRace(s.by) && this.knownRace(c.owner)) this.feed('🛠', `${factionName(s.by)} filosu müttefiki ${factionName(c.owner)}'in ${c.planetName} üssünde onarıldı`, 'info')
    }
    s.kind = 'back'
    s.target = s.goT ?? s.from
    s.targetUid = s.goU ?? s.uid
    s.goT = undefined
    s.goU = undefined
  },

  /** Fetih: aktif anlaşmalarda borrower'ın ilerlemesi. */
  noteConquest(this: Game, by: OriginId, planetId: string) {
    for (const k of this.contracts) {
      if (k.state !== 'active' || k.borrower !== by || k.won.includes(planetId)) continue
      k.won.push(planetId)
      if (by === this.originId) this.feed('🤝', `Anlaşma (${factionName(k.lender)}): fetih ${k.won.length}/${k.need}`, 'info')
    }
  },

  /** Payı ver: gezegen lender'a geçer (üssün varsa olduğu gibi, boşsa lender oraya karakol kurmaya gelir). */
  payShare(this: Game, k: Contract, planetId: string) {
    const c = this.colonies[planetId]
    k.state = 'done'
    k.owed = planetId
    const name = c?.planetName ?? this.defInfo(planetId)?.def.name ?? planetId
    if (c && c.owner === k.borrower) {
      this.transferColony(c, k.lender)
    } else if (!c && k.lender !== this.originId) {
      const src = Object.values(this.colonies).filter((x) => x && x.owner === k.lender && x.pop >= 5 && this.shipsOf(x) >= 1).sort((a, b) => b.pop - a.pop)[0]
      const info = this.defInfo(planetId)
      if (src && info) this.launchSortie(src, 'found', planetId, info.uid, Math.min(6, Math.floor(src.pop) - 3), 1)
    }
    this.shiftRel(k.lender, k.borrower, 12)
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Fetih payı ödendi: ${name} → ${k.lender === this.originId ? 'sana' : factionName(k.lender)} · ilişki +12`)
    this.raceLog(k.borrower, `anlaşma gereği ${name} gezegenini ${factionTo(k.lender)} verdi`)
    this.raceLog(k.lender, `${factionName(k.borrower)}'den payını aldı: ${name}`)
    if (k.lender === this.originId) {
      this.toast(`${factionName(k.borrower)} sözünü tuttu: ${name} artık senin.`)
      this.feed('🤝', `Anlaşma tamam: ${name} senin`, 'good')
    } else if (k.borrower === this.originId) this.feed('🤝', `Anlaşma tamam: ${name}, ${factionTo(k.lender)} geçti`, 'info')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('🤝', `${factionName(k.borrower)} payı ödedi: ${name} → ${factionName(k.lender)}`, 'info')
  },

  breakDeal(this: Game, k: Contract, why: string) {
    k.state = 'refused'
    k.note = why
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Anlaşma BOZULDU (${why}) · ilişki −35; −30'un altına düşerse savaş`)
    this.shiftRel(k.lender, k.borrower, -35, why)
    this.raceLog(k.lender, `${factionName(k.borrower)} sözünü tutmadı (${why})`)
    this.raceLog(k.borrower, `${factionName(k.lender)} ile anlaşmayı bozdu (${why})`)
    if (this.relBetween(k.lender, k.borrower) < -30 && !this.alliedWith(k.lender, k.borrower)) this.declareWarOn(k.lender, k.borrower, 'bozulan anlaşma')
    if (k.lender === this.originId) this.feed('✖', `${factionName(k.borrower)} anlaşmayı bozdu: ${why}`, 'bad')
    else if (k.borrower === this.originId) this.feed('✖', `${factionName(k.lender)} ile anlaşmayı bozdun: ${why}`, 'bad')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('✖', `${factionName(k.borrower)}, ${factionName(k.lender)} ile anlaşmayı bozdu`, 'info')
  },

  /** Gezegeni olduğu gibi devret (seviye ve nüfus korunur, taretler yeni sahibine kurulur). */
  transferColony(this: Game, c: Colony, to: OriginId) {
    const lvl = c.level
    const pop = c.pop
    const planet = this.planetOf(c)
    this.flipOwner(c, planet ?? null, to, true)
    c.level = lvl
    c.hullMax = coreHullMax(lvl)
    c.hull = c.hullMax
    c.pop = Math.max(2, pop)
    this.lostBy.delete(c.planetId)
  },

  /** Sen: anlaşma yanıtları. */
  answerLoan(this: Game, id: number, what: 'accept' | 'refuse' | 'pay' | 'give', planetId = '') {
    const k = this.contracts.find((x) => x.id === id)
    if (!k) return false
    const me = this.originId
    if (k.state === 'ask' && k.lender === me) {
      if (what === 'accept') {
        if (this.freeTroops(me) < 1) {
          this.toast('Verecek askerin yok: üslerinde en az 2 kişi kalmalı.')
          return false
        }
        this.startLoan(k)
        this.shiftRel(me, k.borrower, 6)
      } else this.refuseLoan(k, 'reddettin')
    } else if (k.state === 'offer' && k.borrower === me) {
      if (what === 'accept') {
        k.need = k.counter ?? k.need
        k.counter = undefined
        this.startLoan(k)
      } else {
        k.state = 'refused'
        k.note = 'karşı teklifi reddettin'
      }
    } else if (k.state === 'due' && k.borrower === me) {
      if (what === 'give') {
        const pid = planetId || k.won.find((p) => this.colonies[p] && this.mine(this.colonies[p])) || k.won[k.won.length - 1]
        this.payShare(k, pid)
      } else this.breakDeal(k, 'payı vermedin')
    } else if (k.state === 'failed' && k.borrower === me) {
      if (what === 'pay') {
        const cost = compensation(k.troops)
        if (!this.canPay({ energy: cost.energy, ore: cost.ore, crystal: 0 })) {
          this.toast(`Tazminat: ${cost.energy} enerji, ${cost.ore} maden. Yetmiyor.`)
          return false
        }
        this.energy -= cost.energy
        this.ore -= cost.ore
        k.t = 0
        k.note = 'tazminat ödendi'
        this.shiftRel(me, k.lender, -4)
        this.raceLog(k.lender, `tazminatını senden aldı`)
        this.toast(`${factionName(k.lender)} tazminatı aldı. İlişki biraz soğudu ama kırılmadı.`)
      } else {
        k.t = 0
        k.note = 'tazminatı reddettin'
        this.shiftRel(me, k.lender, -22, 'tazminatı ödemedin')
      }
    } else return false
    this.allyAlert()
    return true
  },

  /** Sen: müttefikinden asker iste. */
  askTroops(this: Game, lender: OriginId, troops: number, need: number) {
    const foe = this.mainFoe(this.originId)
    if (!foe) {
      this.toast('Önce bir savaşın olmalı: kime karşı asker istiyorsun?')
      return null
    }
    return this.requestLoan(this.originId, lender, troops, need, foe)
  },

  /** Sen: ittifaktan ayrıl. */
  leaveAlliance(this: Game, f: OriginId) {
    const r = this.relOf(f)
    if (!r.ally) return false
    r.ally = false
    r.trade = false
    // İlişki sıfırlanır: artık dost değilsiniz; saldırırsan savaş başlar.
    r.rel = Math.min(r.rel, 0)
    r.trust = Math.max(0, r.trust - 15)
    this.raceLog(f, 'seninle ittifakını bitirdin')
    for (const k of this.contracts) {
      if (k.borrower === this.originId && k.lender === f && ['travel', 'active', 'due'].includes(k.state)) this.breakDeal(k, 'ittifaktan ayrıldın')
      if (k.lender === this.originId && k.borrower === f && k.state === 'ask') this.refuseLoan(k, 'ittifak bitti')
    }
    this.toast(`${factionName(f)} ile ittifakı bitirdin: ilişki sıfırlandı (0, ticaret bitti). Artık saldırabilirsin; saldırırsan savaş başlar.`)
    this.feed('✖', `${factionName(f)} ile ittifaktan ayrıldın`, 'info')
    return true
  },

  /** Her kare: çağrı kararları, anlaşma adımları, ırkların birbirinden asker istemesi. */
  allianceTick(this: Game, dt: number) {
    if (this.finLog) return
    this.allyClock += dt
    const me = this.originId
    for (const call of [...this.warCalls]) {
      call.t -= dt
      if (call.t > 0) continue
      if (call.to === me) this.resolveCall(call, false, 'yanıt vermedin')
      else if (this.extinct.has(call.to) || this.extinct.has(call.from)) this.warCalls = this.warCalls.filter((c) => c !== call)
      else {
        const j = this.judgeCallFor(call)
        this.resolveCall(call, j.accept, j.why)
      }
    }
    for (const k of this.contracts) {
      if (k.state === 'ask') {
        k.t -= dt
        if (k.t > 0) continue
        if (k.lender === me) {
          this.refuseLoan(k, 'yanıt vermedin')
          continue
        }
        const j = this.judgeLoanFor(k)
        if (j.accept) this.startLoan(k)
        else if (j.counter || j.offer) {
          if (j.offer) k.troops = j.offer
          k.counter = j.counter ?? k.need
          k.note = j.why
          if (k.borrower === me) this.dlog(`Karşı teklif: ${factionName(k.lender)} — "${j.why}"`)
          if (k.borrower === me) {
            k.state = 'offer'
            k.t = DUE_ANSWER
            this.toast(`${factionName(k.lender)} karşı teklif: "${j.why}" Diplomasi'den yanıtla.`)
            this.feed('🛡', `${factionName(k.lender)} karşı teklif verdi: ${k.troops} asker, ${k.counter} fetihte 1 gezegen`, 'info')
          } else {
            k.need = k.counter
            k.counter = undefined
            this.startLoan(k)
          }
        } else this.refuseLoan(k, j.why)
      } else if (k.state === 'offer') {
        k.t -= dt
        if (k.t <= 0) {
          k.state = 'refused'
          k.note = 'karşı teklif yanıtsız kaldı'
        }
      } else if (k.state === 'travel') {
        if (!this.sorties.some((s) => s.id === k.sortie)) {
          k.state = 'lost'
          k.note = 'askerler yolda düştü'
          this.raceLog(k.lender, `${factionName(k.borrower)}'e giden askerleri yolda düştü`)
          if (k.borrower === me || k.lender === me) this.feed('✖', `Ödünç askerler (${factionName(k.lender)}) yolda düştü: anlaşma düştü`, 'bad')
        }
      } else if (k.state === 'active') {
        if (k.won.length >= k.need) {
          k.state = 'due'
          k.owed = [...k.won].reverse().find((p) => this.colonies[p]?.owner === k.borrower) ?? k.won[k.won.length - 1]
          k.t = k.borrower === me ? DUE_ANSWER : 4 + Math.random() * 10
          const nm = this.defInfo(k.owed)?.def.name ?? k.owed
          this.raceLog(k.lender, `${factionName(k.borrower)}'den payını istedi: ${nm}`)
          if (k.borrower === me) {
            this.audio.warning()
            this.toast(`${factionName(k.lender)} payını istiyor: anlaşma gereği bir gezegen (öneri: ${nm}). Diplomasi'den yanıtla.`)
            this.feed('🤝', `${factionName(k.lender)} payını istiyor (${k.need} fetih tamam)`, 'info')
          } else if (k.lender === me) this.feed('🤝', `${factionName(k.borrower)} ${k.need} fethi tamamladı: payın (${nm}) isteniyor`, 'info')
        } else if (this.allyClock > k.deadline) {
          k.state = 'failed'
          k.t = k.borrower === me ? DUE_ANSWER : 3
          k.note = `süre doldu (${k.won.length}/${k.need} fetih)`
          if (k.borrower === me || k.lender === me) this.dlog(`Anlaşma başarısız: ${k.note}; tazminat isteniyor (${this.resText(compensation(k.troops))}) · ilişki −6`)
          this.shiftRel(k.lender, k.borrower, -6)
          this.raceLog(k.lender, `${factionName(k.borrower)} ile anlaşması başarısız: ${k.note}; tazminat istedi`)
          if (k.borrower === me) {
            const cost = compensation(k.troops)
            this.audio.warning()
            this.toast(`Anlaşma başarısız (${k.won.length}/${k.need}). ${factionName(k.lender)} tazminat istiyor: ${cost.energy} enerji, ${cost.ore} maden.`)
          } else if (k.lender === me) this.feed('✖', `${factionName(k.borrower)} anlaşmayı tamamlayamadı (${k.won.length}/${k.need}): tazminat istendi`, 'info')
        }
      } else if (k.state === 'due') {
        k.t -= dt
        if (k.t > 0) continue
        if (k.borrower === me) {
          this.breakDeal(k, 'payı vermedin')
          continue
        }
        const ok = judgeHonor({
          kind: CHARACTER[k.borrower].kind,
          greed: PERSONA[k.borrower].greed,
          rel: this.relBetween(k.borrower, k.lender),
          trust: k.lender === me ? this.relOf(k.borrower).trust : 55,
          ratio: this.partyPower(k.borrower) / Math.max(1, this.partyPower(k.lender)),
          roll: Math.random(),
        })
        if (ok && k.owed) this.payShare(k, k.owed)
        else this.breakDeal(k, 'payı vermedi')
      } else if (k.state === 'failed' && k.t > 0) {
        k.t -= dt
        if (k.t > 0) continue
        if (k.borrower === me) {
          k.note = 'tazminat yanıtsız: reddedildi'
          this.shiftRel(me, k.lender, -22, 'tazminatı ödemedin')
          continue
        }
        const cost = compensation(k.troops).energy / 4
        if ((this.botStock[k.borrower] ?? 0) >= cost) {
          this.botStock[k.borrower] = (this.botStock[k.borrower] ?? 0) - cost
          if (k.lender === me) this.addRes(compensation(k.troops))
          else this.botStock[k.lender] = (this.botStock[k.lender] ?? 0) + cost
          k.note = 'tazminat ödendi'
          this.raceLog(k.borrower, `${factionTo(k.lender)} tazminat ödedi`)
          if (k.lender === me) this.feed('🤝', `${factionName(k.borrower)} tazminat ödedi: ${this.resText(compensation(k.troops))}`, 'good')
        } else {
          k.note = 'tazminat ödenmedi'
          this.shiftRel(k.borrower, k.lender, -22, 'tazminat ödenmedi')
        }
      }
    }
    if (this.contracts.length > 40) this.contracts = this.contracts.filter((k) => !['done', 'failed', 'lost', 'refused'].includes(k.state) || this.allyClock - k.made < 1200)
    this.allyAlert()
  },

  /** Irk, seferi için askeri yetmezse müttefikinden asker ister (sen de olabilirsin). */
  botAskTroops(this: Game, f: OriginId, foe: OriginId, short: number) {
    if ((this.loanCd.get(f) ?? -1e9) > this.allyClock - 240) return false
    if (this.contracts.some((k) => k.borrower === f && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))) return false
    const allies = this.alliesOf(f).filter((a) => a !== foe && !this.alliedWith(a, foe) && this.freeTroops(a) >= 4)
    if (!allies.length) return false
    const lender = allies.sort((a, b) => this.freeTroops(b) - this.freeTroops(a))[0]
    const troops = Math.max(5, Math.min(20, Math.ceil(short / 5) * 5))
    const need = 2 + Math.floor(Math.random() * 3)
    return Boolean(this.requestLoan(f, lender, troops, need, foe))
  },

  /** Bir türün hamlesi (kendi saatinde): karakterine göre ağırlıklı seçim. Karakol seferi (Garibanları yenerek),
   *  üs büyütme, gemi yapma, taret kurma, asker yetiştirme, ticaret, başka sisteme karakol ya da baskın, kaybettiğini
   *  geri alma. Yurdu tehlikedeyse dışarı sefer açmaz. */
  botMove(this: Game, f: OriginId) {
    const own = Object.values(this.colonies).filter((c) => c.owner === f)
    if (!own.length) return
    const ch = CHARACTER[f].kind
    const busy = this.sorties.filter((s) => s.by === f).length
    const home = homeSystem(f)
    const playerHome = homeSystem(this.originId)
    const early = this.properTime < HOME_GRACE
    const atHome = own.filter((c) => c.universe === home)
    const targeted = (id: string) => this.sorties.some((s) => s.target === id && s.by === f)
    const src = (list: Colony[]) => list.filter((c) => c.pop >= 5 && this.shipsOf(c) >= 1 && !this.standingOn(c.planetId) && !c.tutorialPost).sort((a, b) => b.pop - a.pop)[0]
    const usable = own.filter((x) => !x.tutorialPost)
    const near = (uid: UniId) => own.filter((c) => c.universe === uid || UNIVERSES[c.universe].holes.some((h) => h.kind === 'worm' && h.to === uid))
    const homeHot = own.some((c) => this.isHomeBase(c) && (c.besieged || this.brawls.some((b) => b.planetId === c.planetId) || this.groundWar?.planetId === c.planetId || (this.standingOn(c.planetId) && this.hostileToPlayer(f))))
    type Act = { w: number; run: () => void }
    const acts: Act[] = []
    const add = (w: number, run: () => void) => {
      if (w > 0) acts.push({ w, run })
    }
    const K = (agg: number, exp: number, def: number, trd: number) => (ch === 'saldırgan' ? agg : ch === 'yayılmacı' ? exp : ch === 'savunmacı' ? def : trd)
    // Asker yetiştir (her zaman mümkün).
    const trainPool = usable.filter((c) => c.pop < this.capOf(c))
    if (trainPool.length) {
      add(K(1, 0.8, 1.6, 1) * (homeHot ? 3 : 1), () => {
        const c = trainPool[Math.floor(Math.random() * trainPool.length)]
        if (this.botPay(f, 8)) c.pop = Math.min(this.capOf(c), c.pop + 3)
        else c.pop = Math.min(this.capOf(c), c.pop + 1)
      })
    }
    // Taret kur.
    const tur = usable.filter((c) => c.turrets.length < turretSlots(c.level) && !this.standingOn(c.planetId))
    if (tur.length && (this.botStock[f] ?? 0) >= 16) {
      add(K(0.6, 0.8, 2.4, 1.2) * (homeHot ? 2 : 1), () => {
        const c = tur.sort((a, b) => Number(this.isHomeBase(b)) - Number(this.isHomeBase(a)) || a.turrets.length - b.turrets.length)[0]
        if (!this.botPay(f, 16)) return
        this.botTurret(c)
      })
    }
    // Üs büyüt.
    const grow = usable.filter((c) => c.level < 4 && !this.standingOn(c.planetId)).sort((a, b) => a.level - b.level)
    if (grow.length && (this.botStock[f] ?? 0) >= Game.BOT_COST.grow * grow[0].level) {
      add(K(0.8, 1.2, 1.6, 1.4), () => {
        const c = grow[0]
        if (!this.botPay(f, Game.BOT_COST.grow * c.level)) return
        c.level++
        c.hullMax = coreHullMax(c.level)
        c.hull = c.hullMax
        const planet = this.planetOf(c)
        if (planet) this.attachColony(c, planet)
        this.raceLog(f, `${c.planetName} üssünü büyüttü (sv ${c.level})`)
        this.botNotice(c.universe, `${factionName(f)} ${c.planetName} karakolunu büyüttü (sv ${c.level}).`, false, f)
      })
    }
    // Gemi yap.
    const yard = usable.filter((c) => this.shipsOf(c) < c.level + 2 && !this.standingOn(c.planetId)).sort((a, b) => this.shipsOf(a) - this.shipsOf(b))
    if (yard.length && (this.botStock[f] ?? 0) >= Game.BOT_COST.ship) {
      add(K(2.2, 1.2, 1, 0.9), () => {
        if (this.botPay(f, Game.BOT_COST.ship)) yard[0].ships = this.shipsOf(yard[0]) + 1
      })
    }
    // Ticaret: tüccar ırk zenginleşir ve komşularıyla ilişkisini ısıtır.
    if (ch === 'tüccar') {
      add(1.4, () => {
        this.botStock[f] = Math.min(600, (this.botStock[f] ?? 0) + 18 + own.length * 4)
      })
    }
    // Sefer işleri: yurt tehlikedeyse ya da çok sefer varsa yok.
    if (!homeHot && busy < (ch === 'yayılmacı' ? 4 : 3)) {
      // Kaybettiğini geri al (son 10 dk).
      for (const [pid, l] of this.lostBy) {
        if (l.fac !== f || this.properTime - l.t > 600) continue
        const v = this.colonies[pid]
        if (!v || v.owner === f || this.pacted(f, v.owner) || this.standingOn(pid) || targeted(pid)) continue
        if (this.mine(v) && friendly(this.rel[f])) continue
        const base = src(near(v.universe))
        if (!base) continue
        const troops = Math.floor(base.pop * 0.75)
        if (troops * this.tierMul(f) < this.defenseOf(v) * 0.8) continue
        add(K(4, 2.5, 4, 2), () => {
          if (!this.botPay(f, Game.BOT_COST.raid)) return
          this.warDeclared(f, v.owner, `${UNIVERSES[v.universe].name} · ${v.planetName}`)
          const s = this.launchSortie(base, 'raid', pid, v.universe, troops, this.shipsOf(base))
          if (s && this.mine(v) && !this.raid) {
            this.raid = { planetId: pid, by: f, t: this.sortieEta(s), sid: s.id }
            this.feed('⚠', `${factionName(f)} kaybettiği ${v.planetName}'ı geri almaya geliyor: ${s.troops} asker!`, 'bad')
            this.toast(`⚠ ${factionName(f)} ${v.planetName}'ı geri almak için ${s.troops} askerle yola çıktı (~${Math.round(this.raid.t)} sn).`)
          }
        })
        break
      }
      // Yurtta karakol.
      const freeHome = this.freeDefs(home, true).filter((d) => !targeted(d.id))
      const homeSrc = src(atHome)
      if (freeHome.length && homeSrc && (this.botStock[f] ?? 0) >= Game.BOT_COST.found) {
        add(K(1, 3, 1.4, 1.4), () => {
          if (!this.botPay(f, Game.BOT_COST.found)) return
          const d = freeHome[Math.floor(Math.random() * freeHome.length)]
          const troops = Math.min(Math.floor(homeSrc.pop) - 2, 8 + homeSrc.level * 3)
          this.launchSortie(homeSrc, 'found', d.id, home, troops, Math.ceil(troops / 3))
        })
      }
      // Başka sisteme: karakol ya da baskın (senin yurduna ilk dakikalarda girilmez).
      const from = [...new Set(own.map((c) => c.universe))]
      const targets = new Set<UniId>(from)
      for (const u of from) for (const h of UNIVERSES[u].holes) if (h.kind === 'worm' && h.to) targets.add(h.to)
      const list = [...targets].filter((u) => !(u === playerHome && early))
      if (list.length) {
        const uid = list[Math.floor(Math.random() * list.length)]
        const base = src(near(uid))
        if (base) {
          const open = this.freeDefs(uid, uid !== playerHome).filter((d) => !targeted(d.id))
          if (open.length && (uid !== home || !freeHome.length) && (this.botStock[f] ?? 0) >= Game.BOT_COST.found) {
            add(K(1, 2.6, 0.6, 1), () => {
              if (!this.botPay(f, Game.BOT_COST.found)) return
              const d = open[Math.floor(Math.random() * open.length)]
              const troops = Math.min(Math.floor(base.pop) - 2, 9 + base.level * 3)
              this.launchSortie(base, 'found', d.id, uid, troops, Math.ceil(troops / 3))
            })
          }
          const victims = Object.values(this.colonies)
            .filter((c) => c.universe === uid && c.owner !== f && !this.mine(c) && !this.standingOn(c.planetId) && !this.pacted(f, c.owner) && !targeted(c.planetId) && !c.tutorialPost)
            .sort((a, b) => this.defenseOf(a) - this.defenseOf(b))
          const v = victims[0]
          const troops = Math.floor(base.pop * 0.75)
          // Saldırgan daha az üstünlükle saldırır; savunmacı ve tüccar ancak açık üstünken.
          const margin = K(0.6, 0.8, 1.3, 1.1)
          if (v && troops * this.tierMul(f) >= this.defenseOf(v) * margin && (this.botStock[f] ?? 0) >= Game.BOT_COST.raid) {
            add(K(3.2, 1.4, 0.6, 0.8) * (this.isHomeBase(v) ? 0.6 : 1), () => {
              if (!this.botPay(f, Game.BOT_COST.raid)) return
              this.warDeclared(f, v.owner, `${UNIVERSES[uid].name} · ${v.planetName}`)
              this.launchSortie(base, 'raid', v.planetId, uid, troops, this.shipsOf(base))
            })
          }
        }
      }
    }
    // Savaş seferi: savaştığı ırka üstünse önce yan kolonilerini, çok üstünse ya da yan koloni kalmadıysa ana
    // üssünü hedefler; amaç o ırkın bütün kolonilerini bitirmek.
    const camp = homeHot ? null : this.warCampaign(f)
    if (camp && busy < (ch === 'yayılmacı' ? 5 : 4)) {
      const v = camp.target
      const base = src(near(v.universe)) ?? src(usable)
      if (base && !targeted(v.planetId) && !this.standingOn(v.planetId)) {
        // Gördüğü (yanılabilen) savunmaya göre asker ayırır: gözü kara ırk az yollayıp püskürtülebilir.
        const seenDef = this.defenseOf(v) * camp.seen
        const need = Math.ceil((seenDef * (camp.finish ? 1.25 : 1.15)) / Math.max(0.5, this.tierMul(f)))
        const troops = Math.min(Math.floor(base.pop) - 2, Math.max(need, Math.floor(base.pop * 0.6)))
        // Askeri yetmiyorsa müttefikinden ödünç ister (gerçek seferle gelir; fetih payı anlaşmalı).
        if (troops * this.tierMul(f) < seenDef * 1.05) this.botAskTroops(f, camp.foe, Math.ceil(seenDef * 1.15 / Math.max(0.5, this.tierMul(f))) - Math.max(0, troops))
        if (troops >= 3 && troops * this.tierMul(f) >= seenDef * 1.05 && (this.botStock[f] ?? 0) >= Game.BOT_COST.raid) {
          add(K(5, 3.5, 2.4, 2.4) * (camp.finish ? 1.3 : 1), () => {
            if (!this.botPay(f, Game.BOT_COST.raid)) return
            const key = this.pactKey(f, camp.foe)
            if (!this.campaignNews.has(key)) {
              this.campaignNews.add(key)
              this.raceLog(f, `${factionTo(camp.foe)} karşı yok etme seferi başlattı`)
              this.raceLog(camp.foe, `${factionName(f)} bütün kolonilerini hedef aldı`)
              if (this.knownRace(f) && this.knownRace(camp.foe)) this.feed('⚔', `${factionName(f)}, ${factionTo(camp.foe)} karşı yok etme seferine çıktı`, 'info')
            }
            this.warDeclared(f, v.owner, `${UNIVERSES[v.universe].name} · ${v.planetName}`)
            this.launchSortie(base, 'raid', v.planetId, v.universe, troops, this.shipsOf(base))
          })
        }
      }
    }
    if (!acts.length) return
    let r = Math.random() * acts.reduce((n, a) => n + a.w, 0)
    for (const a of acts) {
      r -= a.w
      if (r <= 0) return a.run()
    }
    acts[acts.length - 1].run()
  },

  /** Irkın savaş gücü: üslerindeki asker (tavan kadar) + gemi, yoldaki seferler; ırk kademesiyle çarpılır. */
  botPower(this: Game, f: OriginId) {
    let n = 0
    for (const c of Object.values(this.colonies)) if (c && c.owner === f) n += Math.min(c.pop, this.capOf(c)) + this.shipsOf(c) * 2 + c.turrets.filter((t) => t.alive).length * 2
    for (const s of this.sorties) if (s.by === f) n += s.troops + s.ships * 2
    return n * this.tierMul(f)
  },

  /** Savaşta olduğu ırklardan en çok üstün olduğunu seçer. Üstünlük yeterliyse (karaktere göre) hedef: önce en
   *  zayıf yan koloni; düşman çok zayıfsa ya da yan kolonisi kalmadıysa ana üs. */
  warCampaign(this: Game, f: OriginId): { foe: OriginId; target: Colony; finish: boolean; seen: number } | null {
    const ch = CHARACTER[f].kind
    // Kadim ırklar (Altınlar) daha az üstünlükle sefere çıkar ve ana üsse daha erken yüklenir.
    const elder = WAR[f].tier === 'kadim'
    const need = (ch === 'saldırgan' ? 1.15 : ch === 'yayılmacı' ? 1.3 : ch === 'savunmacı' ? 1.7 : 1.5) * (elder ? 0.85 : 1)
    // Algı: saldırgan ve kadim ırklar düşmanı olduğundan zayıf görür (yanılıp yenilebilirler); tüccar hesaplıdır.
    const seen = ch === 'tüccar' ? 1 : (ch === 'saldırgan' ? 0.75 : 0.9) * (elder ? 0.9 : 1) * (0.9 + Math.random() * 0.25)
    const mine = this.botPower(f)
    let best: { foe: OriginId; ratio: number } | null = null
    for (const o of ORIGINS) {
      const e = o.id
      if (e === f || e === this.originId || this.extinct.has(e) || !this.atWarBots(f, e)) continue
      const ratio = mine / Math.max(1, this.botPower(e) * seen)
      // Savunmacı ırk ancak toprağı alınmışsa ya da ezici üstünse sefere çıkar.
      if (ch === 'savunmacı' && ratio < need * 1.5 && ![...this.lostBy].some(([pid, l]) => l.fac === f && this.colonies[pid]?.owner === e)) continue
      if (ratio >= need && (!best || ratio > best.ratio)) best = { foe: e, ratio }
    }
    if (!best) return null
    const foe = best.foe
    const cols = Object.values(this.colonies).filter((c) => c && c.owner === foe && !this.standingOn(c.planetId) && !c.tutorialPost)
    if (!cols.length) return null
    const ownUnis = new Set(Object.values(this.colonies).filter((c) => c && c.owner === f).map((c) => c.universe))
    const close = (c: Colony) => (ownUnis.has(c.universe) ? 0 : UNIVERSES[c.universe].holes.some((h) => h.kind === 'worm' && h.to && ownUnis.has(h.to as UniId)) ? 1 : 3)
    const side = cols.filter((c) => !this.isHomeBase(c))
    const homes = cols.filter((c) => this.isHomeBase(c))
    const crush = best.ratio >= need * (elder ? 1.5 : 2)
    let target: Colony | undefined
    // Kaybettiğini geri almak her karakterde önce gelir (savunmacıda asıl amaç budur).
    const lost = cols.find((c) => this.lostBy.get(c.planetId)?.fac === f)
    if (lost && ch !== 'saldırgan') target = lost
    else if (ch === 'saldırgan' && crush && homes.length) {
      // Baş kesme: zayıf gördüğü ırkın doğrudan yurduna yüklenir, sonra yan üsleri temizler.
      target = homes[0]
    } else {
      // Yayılmacı ve tüccar: önce yakındaki yan koloniler; yurt en sona (ya da ezici üstünken).
      side.sort((a, b) => close(a) - close(b) || this.defenseOf(a) - this.defenseOf(b))
      target = side[0] ?? (homes.length && (crush || ch !== 'tüccar') ? homes[0] : undefined)
    }
    return target ? { foe, target, finish: this.isHomeBase(target), seen } : null
  },

  /** Irk üssüne taret kurar (hava ya da kara, eksik olana göre); gezegen yüklüyse hemen görünür. */
  botTurret(this: Game, c: Colony) {
    const R = this.defInfo(c.planetId)?.def.radius ?? 60
    const air = c.turrets.filter((t) => t.kind === 'hava').length
    const ground = c.turrets.length - air
    const kind: TurretKind = air < ground ? 'hava' : 'kara'
    const lvl = Math.max(1, Math.min(TURRET_MAX_LVL, Math.ceil(c.level / 2)))
    const d = this.offsetDir(c.dir, Math.random() * Math.PI * 2, 8 + Math.random() * 5, R, new Vector3())
    c.turrets.push({ dir: d, root: new Group(), head: new Group(), cool: 0.5, hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind, lvl })
    const planet = this.planetOf(c)
    if (planet && !this.standingOn(c.planetId)) this.attachColony(c, planet)
  },

  /** Gerçek zamanda: her ırk kendi temposunda hamle yapar (gelir o süreye göre); diplomasi baştan işler. */
  botClocks(this: Game, dt: number) {
    const factions = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !this.extinct.has(id))
    for (const f of factions) {
      const tempo = CHARACTER[f].tempo
      let t = this.botClock[f] ?? tempo * Math.random()
      t -= dt
      if (t <= 0) {
        t = tempo * (0.8 + Math.random() * 0.4)
        this.botIncome(f, tempo / 40)
        this.botMove(f)
      }
      this.botClock[f] = t
    }
    this.raceDiploT -= dt
    if (this.raceDiploT <= 0) {
      this.raceDiploT = 45 + Math.random() * 30
      this.botDiplomacy(factions)
    }
    this.extinctT -= dt
    if (this.extinctT <= 0) {
      this.extinctT = 5
      this.checkExtinct()
    }
  },

  /** Üssü ve yolda seferi kalmayan ırk yok olur. */
  checkExtinct(this: Game) {
    for (const o of ORIGINS) {
      const f = o.id
      if (f === this.originId || this.extinct.has(f)) continue
      if (Object.values(this.colonies).some((c) => c.owner === f) || this.sorties.some((s) => s.by === f)) continue
      this.extinct.add(f)
      for (const k of [...this.botPacts]) if (k.split('|').includes(f)) this.botPacts.delete(k)
      this.raceLog(f, 'yok oldu: son üssü de düştü')
      if (this.knownRace(f)) {
        this.feed('☠', `${factionName(f)} yok oldu: son üsleri de düştü`, 'info')
        this.toast(`☠ ${factionName(f)} galaksiden silindi.`)
      }
    }
  },

  raceLog(this: Game, f: OriginId, text: string) {
    if (this.finLog || f === this.originId) return
    const list = (this.raceHistory[f] ??= [])
    list.push(`${Math.max(1, Math.round(this.properTime / 60))}. dk: ${text}`)
    if (list.length > 14) list.shift()
  },

  defInfo(this: Game, id: string) {
    if (!Game.DEFS.size) for (const u of Object.values(UNIVERSES)) for (const d of u.planets) Game.DEFS.set(d.id, { def: d, uid: u.id })
    return Game.DEFS.get(id) ?? null
  },

  shipsOf(this: Game, c: Colony) {
    return c.ships ?? Math.max(1, c.level + 1)
  },

  /** Üssün savunma gücü: askerler (seviyeyle sertleşir) + taretler, ırk gücüyle. */
  defenseOf(this: Game, c: Colony) {
    const tur = c.turrets.filter((t) => t.alive).length
    const tier = this.mine(c) ? 1 : this.tierMul(c.owner)
    return (Math.floor(c.pop) * (1 + 0.15 * (c.level - 1)) + tur * 2.2) * tier * (c.posture === 'savunma' ? 1.25 : 1)
  },

  planetPt(this: Game, uid: UniId, id: string, out: Vector3) {
    if (uid === this.universeId) {
      const p = this.planets.find((q) => q.def.id === id)
      if (p) return out.copy(p.pos)
    }
    const d = this.defInfo(id)?.def
    return d ? out.set(d.x, d.y, d.z) : out.set(0, 0, 0)
  },

  wormPt(this: Game, uid: UniId, to: UniId, out: Vector3) {
    if (uid === this.universeId) {
      const h = this.holes.find((x) => x.kind === 'worm' && x.to === to)
      if (h) return out.copy(h.pos)
    }
    const h = UNIVERSES[uid].holes.find((x) => x.kind === 'worm' && x.to === to)
    return h ? out.set(h.x, h.y, h.z) : out.set(0, 0, 0)
  },

  sortieById(this: Game, id: number | null | undefined) {
    return id == null ? undefined : this.sorties.find((s) => s.id === id)
  },

  /** Sefer başlat: kaynak üsten asker ve gemi düşer. */
  launchSortie(this: Game, c: Colony, kind: Sortie['kind'], target: string, targetUid: UniId, troops: number, ships: number) {
    troops = Math.floor(Math.min(troops, c.pop))
    ships = Math.max(1, Math.min(ships, this.shipsOf(c), Math.max(1, troops)))
    if (troops < 1 || this.shipsOf(c) < 1) return null
    c.pop -= troops
    c.ships = this.shipsOf(c) - ships
    const def = this.defInfo(c.planetId)?.def
    const pos = this.planetPt(c.universe, c.planetId, new Vector3())
    pos.y += (def?.radius ?? 40) + 40
    const s: Sortie = { id: ++this.warSeq, by: c.owner, kind, from: c.planetId, target, targetUid, uid: c.universe, pos, ships, troops, start: ships }
    this.sorties.push(s)
    if (this.finLog) {
      // Final montajı: dünya hızla ileri sarılır, sefer anında sonuçlanır (aynı kural).
      s.uid = targetUid
      this.sortieArrive(s, true)
      return s
    }
    const tname = this.defInfo(target)?.def.name ?? target
    if ((c.universe === this.universeId || targetUid === this.universeId) && this.knownRace(c.owner)) {
      this.feed('🚀', `${factionName(c.owner)}: ${c.planetName}'dan ${ships} gemi, ${troops} asker → ${tname} (${kind === 'raid' ? 'baskın' : kind === 'found' ? 'karakol' : kind === 'loan' ? 'ödünç asker' : kind === 'rest' ? 'dost üste onarım' : 'dönüş'})`, 'info')
    }
    return s
  },

  dropSortie(this: Game, s: Sortie) {
    const i = this.sorties.indexOf(s)
    if (i >= 0) this.sorties.splice(i, 1)
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId && x.sortie === s.id) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
    }
    // Peşine düşenler: hedef kalmadı, kendi işlerine döner.
    for (const o of this.sorties) if (o.chase === s.id) o.chase = undefined
  },

  /** Filo artık başka bir işte (seninle çatışıyor, peşinden iniyor): sefer kaydı kalkar, gemiler o işi görür. */
  releaseSortie(this: Game, f: Fleet) {
    const s = this.sortieById(f.sortie)
    f.sortie = undefined
    if (!s) return
    f.homeCol = s.from
    f.crew = s.troops
    f.funded = true
    const i = this.sorties.indexOf(s)
    if (i >= 0) this.sorties.splice(i, 1)
    for (const o of this.sorties) if (o.chase === s.id) o.chase = undefined
  },

  /** Sıradan bir ırk filosunu sefere çevirir (kaçarken, kovalarken ya da sistemden ayrılırken). */
  ensureSortie(this: Game, f: Fleet): Sortie | null {
    const have = this.sortieById(f.sortie)
    if (have) return have
    const fac = f.faction
    if (!fac || fac === this.originId || f.gariban || f.small || f.scout || f.drone || f.bomber) return null
    const home = (f.homeCol && this.colonies[f.homeCol]?.owner === fac ? this.colonies[f.homeCol] : null) ?? this.nearestOwn(fac, this.universeId)
    const s: Sortie = {
      id: ++this.warSeq,
      by: fac,
      kind: home ? 'back' : 'found',
      from: f.homeCol ?? home?.planetId ?? '',
      target: home?.planetId ?? '',
      targetUid: home?.universe ?? this.universeId,
      uid: this.universeId,
      pos: f.pos.clone(),
      ships: f.count,
      troops: Math.round(f.crew ?? f.count * this.shipCrew()),
      start: f.duelStart ?? f.count,
      fleetId: f.id,
    }
    if (!home) {
      const open = this.freeDefs(this.universeId, false)
      if (!open.length) return null
      s.target = open[0].id
    }
    f.sortie = s.id
    f.funded = true
    this.sorties.push(s)
    return s
  },

  nearestOwn(this: Game, fac: OriginId, uid: UniId) {
    const own = Object.values(this.colonies).filter((c) => c.owner === fac)
    return own.find((c) => c.universe === uid) ?? own[0] ?? null
  },

  /** Sefer filosunun görünen hâli (bulunduğun sistemde). */
  sortieFleet(this: Game, s: Sortie) {
    const f = this.spawnFleet(s.ships, 0.9 + (this.tierMul(s.by) - 1) * 1.5, s.pos.clone(), 'patrol')
    f.faction = s.by
    f.sortie = s.id
    f.crew = s.troops
    f.funded = true
    f.homeCol = s.from
    f.duelStart = s.start
    if (friendly(this.rel[s.by])) f.state = 'patrol'
    s.fleetId = f.id
    return f
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    updateOutpostGuns(dt: number): void;
    hostileNear(reach: number): boolean;
    cheapestUpgrade(): Cost;
    canUpgrade(): boolean;
    nearParkedShip(reach?: number): boolean;
    repairCost(miss: number): {
        energy: number;
        ore: number;
    };
    repairShip(): boolean;
    openUpgrades(): void;
    razedLocked(id: string): boolean;
    standingOn(id: string): boolean;
    freeDefs(uid: UniId, allowHome: boolean): PlanetDef[];
    botNotice(uid: UniId, msg: string, big?: boolean, a?: OriginId, b?: OriginId): void;
    botFound(def: PlanetDef, uid: UniId, owner: OriginId, level: number): Colony;
    botIncome(f: OriginId, k?: number): void;
    botPay(f: OriginId, n: number): boolean;
    botEvent(): void;
    pactKey(a: OriginId, b: OriginId): string;
    pacted(a: OriginId, b: OriginId): boolean;
    botDiplomacy(factions: OriginId[]): void;
    dlog(text: string): void;
    relBetween(a: OriginId, b: OriginId): number;
    alliedWith(a: OriginId, b: OriginId): boolean;
    atWarWith(a: OriginId, b: OriginId): boolean;
    shiftRel(a: OriginId, b: OriginId, d: number, why?: string): void;
    declareWarOn(a: OriginId, b: OriginId, where: string): void;
    partyPower(p: OriginId): number;
    freeTroops(p: OriginId): number;
    mainFoe(p: OriginId): OriginId | null;
    alliesOf(p: OriginId): OriginId[];
    hopsBetween(a: UniId, b: UniId): number;
    allyAlert(): void;
    waitingOnPlayer(k: Contract): boolean;
    callAllies(victim: OriginId, aggressor: OriginId, where: string, manual?: boolean): number;
    resolveCall(call: WarCall, accept: boolean, why: string): void;
    answerCall(id: number, accept: boolean): boolean;
    judgeCallFor(call: WarCall): {
        accept: boolean;
        why: string;
        score: number;
    };
    requestLoan(borrower: OriginId, lender: OriginId, troops: number, need: number, foe?: OriginId | null): Contract;
    judgeLoanFor(k: Contract): {
        accept: boolean;
        counter?: number;
        offer?: number;
        why: string;
    };
    refuseLoan(k: Contract, why: string): void;
    startLoan(k: Contract): void;
    loanArrive(s: Sortie): void;
    allyRest(planet: Planet): boolean;
    restArrive(s: Sortie): void;
    noteConquest(by: OriginId, planetId: string): void;
    payShare(k: Contract, planetId: string): void;
    breakDeal(k: Contract, why: string): void;
    transferColony(c: Colony, to: OriginId): void;
    answerLoan(id: number, what: 'accept' | 'refuse' | 'pay' | 'give', planetId?: string): boolean;
    askTroops(lender: OriginId, troops: number, need: number): Contract;
    leaveAlliance(f: OriginId): boolean;
    allianceTick(dt: number): void;
    botAskTroops(f: OriginId, foe: OriginId, short: number): boolean;
    botMove(f: OriginId): void;
    botPower(f: OriginId): number;
    warCampaign(f: OriginId): {
        foe: OriginId;
        target: Colony;
        finish: boolean;
        seen: number;
    } | null;
    botTurret(c: Colony): void;
    botClocks(dt: number): void;
    checkExtinct(): void;
    raceLog(f: OriginId, text: string): void;
    defInfo(id: string): {
        def: PlanetDef;
        uid: UniId;
    };
    shipsOf(c: Colony): number;
    defenseOf(c: Colony): number;
    planetPt(uid: UniId, id: string, out: Vector3): Vector3;
    wormPt(uid: UniId, to: UniId, out: Vector3): Vector3;
    sortieById(id: number | null | undefined): Sortie;
    launchSortie(c: Colony, kind: Sortie['kind'], target: string, targetUid: UniId, troops: number, ships: number): Sortie;
    dropSortie(s: Sortie): void;
    releaseSortie(f: Fleet): void;
    ensureSortie(f: Fleet): Sortie | null;
    nearestOwn(fac: OriginId, uid: UniId): Colony;
    sortieFleet(s: Sortie): Fleet;
  }
}
