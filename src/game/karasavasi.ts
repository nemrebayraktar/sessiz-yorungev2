// Irklar arası kara çatışması, savunma, eğitim (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Vector3 } from 'three'
import { UNIVERSES, homeSystem, type OriginId, type PlanetDef, type UniId } from '../origins'
import { TURRET_HULL, heroKind, isHero, TRAIN_TIME, trainCap, COMMANDER_COST, COMMANDER_TIME, type Colony, type InvaderKind, type Turret, type Unit } from '../colony'
import { WAR } from '../races'
import { type Contract, type WarCall } from '../alliance'
import { type V3 } from '../savegame'
import { factionName, nativeLook, originLook } from '../species'
import { friendly } from '../diplomacy'
import { type Sortie, type BrawlSide, type Brawl, type Fleet, type Planet, type Local, vO2, vO3, vO4, vO6, vO7, vO8, basis, clamp } from './shared'

export const karasavasiMethods = {
  useSkillPub(this: Game, planet: Planet) {
    this.useSkill(planet)
  },

  planetOfPub(this: Game, c: Colony) {
    return this.planetOf(c)
  },

  hostileToPlayerPub(this: Game, f: string) {
    return this.hostileToPlayer(f)
  },

  questTargetColonyPub(this: Game) {
    return this.questTargetColony()
  },

  speedCapPub(this: Game) {
    return this.speedCap()
  },

  botClocksPub(this: Game, dt: number) {
    this.botClocks(dt)
  },

  checkExtinctPub(this: Game) {
    this.checkExtinct()
  },

  defTReset(this: Game) {
    this.defT.clear()
  },

  updateOwnAAPub(this: Game, dt: number) {
    this.updateOwnAA(dt)
  },

  warSnapshotPub(this: Game) {
    return this.warSnapshot()
  },

  warRestorePub(this: Game, w: unknown) {
    this.warRestore(w)
  },

  defInfoPub(this: Game, id: string) {
    return this.defInfo(id)
  },

  updateWar(this: Game, dt: number, worldDt: number) {
    if (this.fall || this.finLog || this.mode === 'intro' || this.mode === 'title' || this.mode === 'select') return
    for (const s of [...this.sorties]) if (this.sorties.includes(s)) this.sortieTick(s, dt, worldDt)
    this.warT -= dt
    if (this.warT <= 0) {
      this.warT = 1
      this.clashTick(1)
    }
    for (const b of [...this.brawls]) if (this.brawls.includes(b)) this.brawlTick(b, dt)
    this.allianceTick(dt)
    if (this.raid?.sid) {
      const s = this.sortieById(this.raid.sid)
      if (s && !s.land) this.raid.t = this.sortieEta(s)
    }
  },

  /** Kalan yol süresi (sn): delik sayısı ve uzaklıkla kabaca. */
  sortieEta(this: Game, s: Sortie) {
    const g = this.sortieGoal(s, vO7)
    if (!g) return 0
    let d = s.pos.distanceTo(g.pt)
    if (g.hop) {
      let at: UniId = g.hop
      let n = 0
      while (at !== s.targetUid && n < 6) {
        const nx = this.nextGate(at, s.targetUid)
        if (!nx) break
        at = nx
        n++
        d += 700
      }
      d += 500
    }
    return Math.max(1, Math.round(d / Game.SORTIE_SPEED))
  },

  sortieGoal(this: Game, s: Sortie, out: Vector3): { pt: Vector3; r: number; hop?: UniId } | null {
    let id = s.target
    let tUid = s.targetUid
    if (s.chase != null) {
      const t = this.sortieById(s.chase)
      if (!t || t.uid !== s.uid) s.chase = undefined
      else {
        if (t.land == null && !t.flee) {
          // Kaçmıyor ve inmedi: kovalama bitti.
          s.chase = undefined
        } else {
          id = t.flee ?? t.target
          tUid = t.uid
        }
      }
    }
    if (s.chase == null && s.flee) {
      id = s.flee
      tUid = s.uid
    }
    if (!id) return null
    if (s.uid !== tUid) {
      const next = this.nextGate(s.uid, tUid)
      if (!next) return null
      this.wormPt(s.uid, next, out)
      return { pt: out, r: 14, hop: next }
    }
    this.planetPt(s.uid, id, out)
    const R = this.defInfo(id)?.def.radius ?? 40
    return { pt: out, r: R + 46 }
  },

  sortieTick(this: Game, s: Sortie, dt: number, worldDt: number) {
    if (s.land != null) return
    if (s.ships <= 0 || s.troops < 0) return this.dropSortie(s)
    // Yaralı dönüş: aynı sistemde müttefik üssü varsa oraya inip onarılır, sonra yoluna devam eder.
    if (s.kind === 'back' && !s.rested && s.ships < s.start && !s.hold) {
      const ally = Object.values(this.colonies).find((c) => c && c.universe === s.uid && c.owner !== s.by && this.pacted(s.by, c.owner) && !this.brawls.some((b) => b.planetId === c.planetId))
      if (ally) {
        s.goT = s.target
        s.goU = s.targetUid
        s.kind = 'rest'
        s.target = ally.planetId
        s.targetUid = ally.universe
      }
    }
    if (s.hold) {
      s.hold -= dt
      if (s.hold > 0) return
      s.hold = 0
    }
    let fleet = s.fleetId ? this.fleets.find((f) => f.id === s.fleetId && f.sortie === s.id) : undefined
    const here = s.uid === this.universeId
    if (!fleet) s.fleetId = undefined
    if (here && !fleet && this.mode === 'map') fleet = this.sortieFleet(s)
    const goal = this.sortieGoal(s, vO7)
    if (!goal) {
      // Yol yok (kapı kapalı / hedef kayboldu): en yakın kendi üssüne döner.
      const home = this.nearestOwn(s.by, s.uid)
      if (home && (s.kind !== 'back' || s.target !== home.planetId)) {
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        s.flee = undefined
        return
      }
      return this.dropSortie(s)
    }
    if (fleet) {
      s.pos.copy(fleet.pos)
      s.ships = fleet.count
      s.troops = Math.max(0, Math.round(fleet.crew ?? s.troops))
      if (fleet.state === 'patrol' && !fleet.duelNow) {
        this.seekFleet(fleet, goal.pt, worldDt, s.flee ? 34 : 22)
        s.pos.copy(fleet.pos)
      }
    } else {
      vO8.subVectors(goal.pt, s.pos)
      const d = vO8.length()
      const step = Game.SORTIE_SPEED * (here ? worldDt : dt) * (s.flee ? 1.4 : 1)
      if (d > 1e-3) s.pos.addScaledVector(vO8, Math.min(1, step / d))
    }
    if (s.pos.distanceTo(goal.pt) > goal.r) return
    if (goal.hop) return this.sortieHop(s, goal.hop, fleet)
    if (s.chase != null) {
      const t = this.sortieById(s.chase)
      const b = t?.land != null ? this.brawls.find((x) => x.id === t.land) : undefined
      if (b && b.kind === 'chase' && !b.b) return this.joinChase(s, b)
      s.hold = 1
      return
    }
    if (s.flee) return this.fleeLand(s)
    this.sortieArrive(s, false)
  },

  sortieHop(this: Game, s: Sortie, to: UniId, fleet: Fleet | undefined) {
    const prev = s.uid
    if (fleet) {
      this.fx.flash(fleet.pos, WAR[s.by].color, 8, 0.4)
      fleet.sortie = undefined
      this.removeFleet(fleet)
      s.fleetId = undefined
      if (this.knownRace(s.by)) this.feed('⇢', `${factionName(s.by)} filosu (${s.ships} gemi) eşikten ${UNIVERSES[to].name} yönüne geçti`, 'info')
    }
    s.uid = to
    this.wormPt(to, prev, s.pos)
    s.pos.add(vO8.set(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize().multiplyScalar(40))
    if (to === this.universeId && this.knownRace(s.by)) {
      this.feed('⇠', `${factionName(s.by)} filosu (${s.ships} gemi, ${s.troops} asker) sistemine girdi → ${this.defInfo(s.target)?.def.name ?? ''}`, this.hostileToPlayer(s.by) ? 'bad' : 'info')
    }
  },

  /** Hedefe vardı: kendi üssüne katılır, boş gezegende Garibanlarla, dolu gezegende üsle savaşır. */
  sortieArrive(this: Game, s: Sortie, instant: boolean) {
    if (s.kind === 'loan') return this.loanArrive(s)
    if (s.kind === 'rest') return this.restArrive(s)
    const c = this.colonies[s.target]
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    if (!instant && this.brawls.some((b) => b.planetId === s.target)) {
      s.hold = 3
      return
    }
    if (!instant && this.groundWar?.planetId === s.target) {
      s.hold = 3
      return
    }
    if (c && c.owner === s.by) {
      const planet = this.planetOf(c)
      if (s.relief && planet && this.layer === 'foot' && this.footPlanet === planet && this.hostileToPlayer(s.by)) {
        this.followDown(planet, { faction: s.by, n: s.ships, crew: s.troops, threat: 0.9 + (this.tierMul(s.by) - 1) * 1.5 })
        this.toast(`${factionName(s.by)} takviyesi geldi: ${s.ships} gemi, ${s.troops} asker!`)
        this.dropSortie(s)
        return
      }
      if (s.relief) c.besieged = false
      return this.joinGarrison(s, c)
    }
    if (c && !this.mine(c) && this.pacted(s.by, c.owner) && s.relief) {
      // Müttefikin üssüne yardım: sen oradaysan ve düşmanıysan yanına iner; değilse savunmaya katılır.
      const planet = this.planetOf(c)
      if (planet && this.layer === 'foot' && this.footPlanet === planet && this.hostileToPlayer(s.by)) {
        this.followDown(planet, { faction: s.by, n: s.ships, crew: s.troops, threat: 0.9 + (this.tierMul(s.by) - 1) * 1.5 })
        this.toast(`${factionName(s.by)}, müttefiki ${factionName(c.owner)} için geldi: ${s.troops} asker!`)
      } else this.addPop(c, s.troops)
      if (this.knownRace(s.by)) this.feed('🤝', `${factionName(s.by)} müttefiki ${factionName(c.owner)}'in ${c.planetName} üssüne ${s.troops} asker yolladı`, 'info')
      return this.dropSortie(s)
    }
    if (s.kind === 'back') {
      const home = this.nearestOwn(s.by, s.uid)
      if (home) {
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      if (c) return this.dropSortie(s)
      s.kind = 'found'
    }
    if (c) {
      if (!this.mine(c) && this.pacted(s.by, c.owner)) {
        const home = this.nearestOwn(s.by, s.uid)
        if (!home) return this.dropSortie(s)
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      if (this.mine(c) && friendly(this.rel[s.by])) {
        const home = this.nearestOwn(s.by, s.uid)
        if (!home) return this.dropSortie(s)
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      return this.startRaid(s, c, instant)
    }
    const n = this.nativesLeftOf(info)
    if (n <= 0 || this.cleared.has(info.def.id)) return this.foundFrom(s, s.troops)
    // Kendi soyunun köyü (ör. Tombişlerin kuzen köyü): savaşmadan katılırlar.
    if (nativeLook(info.def).id === originLook(s.by).id) {
      if (s.uid === this.universeId && this.knownRace(s.by)) this.feed('🤝', `${factionName(s.by)} ${info.def.name}'daki soydaşlarıyla birleşti (${n} kişi katıldı)`, 'info')
      return this.foundFrom(s, s.troops + n)
    }
    this.startBrawl('natives', s, instant)
  },

  joinGarrison(this: Game, s: Sortie, c: Colony) {
    this.addPop(c, s.troops)
    c.ships = this.shipsOf(c) + s.ships
    // Bu üsse kaçan filonun peşindekiler artık üsse baskın yapar.
    for (const o of this.sorties) {
      if (o.chase !== s.id) continue
      o.chase = undefined
      o.kind = 'raid'
      o.target = c.planetId
      o.targetUid = c.universe
    }
    if (s.kind !== 'back' && c.universe === this.universeId && this.knownRace(s.by)) this.feed('⛨', `${factionName(s.by)} ${c.planetName} üssüne ${s.troops} asker kattı`, 'info')
    this.dropSortie(s)
  },

  foundFrom(this: Game, s: Sortie, troops: number) {
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    if (this.colonies[s.target]) {
      const c = this.colonies[s.target]
      if (c.owner === s.by) {
        s.troops = troops
        return this.joinGarrison(s, c)
      }
      return this.dropSortie(s)
    }
    this.cleared.add(info.def.id)
    this.nativesLeft.set(info.def.id, 0)
    this.dropPop(info.def.id)
    const c = this.botFound(info.def, info.uid, s.by, 1)
    c.pop = Math.max(1, troops)
    c.ships = s.ships
    this.dropSortie(s)
  },

  startRaid(this: Game, s: Sortie, c: Colony, instant: boolean) {
    if (!this.mine(c)) this.warDeclared(s.by, c.owner, `${UNIVERSES[c.universe].name} · ${c.planetName}`)
    if (!instant && this.mine(c) && this.standingOn(c.planetId)) return this.raidVisibleWave(s, c)
    if (!instant && !this.mine(c) && this.startGroundWar(c, s.by, s)) return
    this.startBrawl('raid', s, instant)
  },

  /** Senin üssüne baskın ve sen oradasın: gelen askerler dalga olarak iner (sayıları gerçek). */
  raidVisibleWave(this: Game, s: Sortie, c: Colony) {
    c.attacker = s.by
    c.waveN = (c.waveN ?? 0) + s.troops
    if (c.state === 'idle') c.countdown = Math.min(c.countdown, 2)
    if (this.raid?.planetId === c.planetId) this.raid = null
    this.toast(`${factionName(s.by)} gemileri ${c.planetName} üstüne geldi: ${s.troops} asker iniyor!`)
    this.audio.warning()
    this.dropSortie(s)
  },

  startBrawl(this: Game, kind: Brawl['kind'], s: Sortie, instant: boolean) {
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    const c = this.colonies[s.target]
    let ldir: Vector3
    if (c && kind === 'raid') {
      ldir = c.dir.clone().add(vO8.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25)).normalize()
    } else ldir = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
    const b: Brawl = {
      id: ++this.warSeq,
      kind,
      planetId: s.target,
      uid: s.uid,
      a: { fac: s.by, n: s.troops, sid: s.id, ldir, acc: 0, landed: s.ships },
      b: null,
      accD: 0,
      tHit: 0,
      t: 0,
    }
    if (s.flee) b.planetId = s.flee
    s.land = b.id
    if (kind === 'raid' && c && !this.mine(c) && !instant) this.callDefense(c, s.troops * this.tierMul(s.by) / Math.max(1, this.tierMul(c.owner)))
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
      s.fleetId = undefined
    }
    this.brawls.push(b)
    if (instant) {
      for (let i = 0; i < 800 && this.brawls.includes(b); i++) this.brawlStep(b, 0.5)
      if (this.brawls.includes(b)) this.brawlEnd(b, 'def')
      return
    }
    const name = info.def.name
    if (s.uid === this.universeId && this.knownRace(s.by)) {
      if (kind === 'natives') this.feed('⚔', `${factionName(s.by)} ${name}'a indi: ${s.troops} asker Garibanlarla savaşıyor`, 'info')
      else if (kind === 'raid' && c) this.feed('⚔', `${factionName(s.by)} ${name}'daki ${this.mine(c) ? 'üssüne' : `${factionName(c.owner)} üssüne`} ${s.troops} asker indirdi`, this.mine(c) ? 'bad' : 'info')
    }
  },

  /** Kaçan filo gezegene indi: kendi üssüyse katılır, değilse yere iner ve peşindekileri bekler. */
  fleeLand(this: Game, s: Sortie) {
    const id = s.flee as string
    const c = this.colonies[id]
    if (c && c.owner === s.by) {
      s.flee = undefined
      return this.joinGarrison(s, c)
    }
    if (c) {
      s.flee = undefined
      return
    }
    s.goT = s.target
    s.goU = s.targetUid
    s.target = id
    s.targetUid = s.uid
    this.startBrawl('chase', s, false)
    s.flee = undefined
    if (s.uid === this.universeId && this.knownRace(s.by)) this.feed('⬇', `${factionName(s.by)} filosu kaçıp ${this.defInfo(id)?.def.name}'a indi (${s.troops} asker)`, 'info')
  },

  /** Kovalayan filo gezegene vardı: gemilerinin yarısı (yukarı yuvarlanır) iner, kalanı havadan tarar. */
  joinChase(this: Game, s: Sortie, b: Brawl) {
    const landers = s.ships <= 1 ? 1 : Math.ceil(s.ships / 2)
    const air = s.ships - landers
    const per = s.troops / Math.max(1, s.ships)
    const landCrew = Math.min(s.troops, Math.round(per * landers))
    s.air = air
    s.airCrew = s.troops - landCrew
    const ldir = b.a.ldir.clone().add(vO8.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.18)).normalize()
    b.b = { fac: s.by, n: landCrew, sid: s.id, ldir, acc: 0, landed: landers }
    s.land = b.id
    s.chase = undefined
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
      s.fleetId = undefined
    }
    if (b.view) this.dropBrawlView(b)
    if (s.uid === this.universeId && this.knownRace(s.by)) {
      this.feed('⬇', `${factionName(s.by)} peşinden indi: ${landers} gemi ${landCrew} asker indirdi${air ? `, ${air} gemi havadan tarıyor` : ''}`, 'info')
    }
  },

  /** Uzaktaki sistemlerde iki düşman sefer karşılaşırsa: aynı uzay kuralı (gemi ve mürettebat kaybı, kaçış). */
  clashTick(this: Game, dt: number) {
    const live = this.sorties.filter((s) => s.land == null && s.uid !== this.universeId)
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i]
        const b = live[j]
        if (a.uid !== b.uid || a.by === b.by || this.pacted(a.by, b.by)) continue
        if (a.pos.distanceTo(b.pos) > 140) continue
        if (a.ships <= 0 || b.ships <= 0) continue
        if ((a.flee && b.chase === a.id) || (b.flee && a.chase === b.id)) continue
        const ka = b.ships * this.tierMul(b.by) * 0.11 * dt
        const kb = a.ships * this.tierMul(a.by) * 0.11 * dt
        this.loseShips(a, ka)
        this.loseShips(b, kb)
        for (const [x, y] of [[a, b], [b, a]] as const) {
          if (x.ships <= 0) continue
          if (!x.flee && x.ships < y.ships && x.ships <= Math.ceil(x.start / 2)) this.startFlee(x, y)
        }
      }
    }
  },

  loseShips(this: Game, s: Sortie, k: number) {
    let lost = Math.floor(k)
    if (Math.random() < k - lost) lost++
    lost = Math.min(lost, s.ships)
    if (!lost) return
    const per = s.troops / Math.max(1, s.ships)
    s.ships -= lost
    s.troops = Math.max(0, Math.round(s.troops - per * lost))
    if (s.ships <= 0) this.dropSortie(s)
  },

  /** Kaçış: en yakın kendi üssüne ya da boş bir gezegene; kazanan peşinden gelir. */
  startFlee(this: Game, x: Sortie, y: Sortie | null) {
    const defs = UNIVERSES[x.uid].planets.filter((d) => d.landable !== false && !d.heat && (!this.colonies[d.id] || this.colonies[d.id].owner === x.by))
    if (!defs.length) return
    const pt = (d: PlanetDef) => this.planetPt(x.uid, d.id, vO8).distanceTo(x.pos) - (this.colonies[d.id] ? 400 : 0)
    defs.sort((a, b) => pt(a) - pt(b))
    x.flee = defs[0].id
    if (y && y.land == null) {
      y.chase = x.id
      y.flee = undefined
    }
  },

  /* ---------- Kara çatışması ---------- */
  brawlVisible(this: Game, b: Brawl) {
    if (b.uid !== this.universeId || this.focusPlanet?.def.id !== b.planetId) return false
    const planet = this.focusPlanet
    if (this.layer === 'foot') return this.footPlanet === planet
    return this.layer === 'ship' && this.pos.distanceTo(planet.pos) - planet.def.radius < 600
  },

  brawlTick(this: Game, b: Brawl, dt: number) {
    const c = this.colonies[b.planetId]
    if (b.kind === 'raid' && c && b.uid === this.universeId) {
      // Baskın görünür olunca gerçek çıkarmaya döner (senin üssünse dalga olarak iner).
      const s = this.sortieById(b.a.sid)
      if (s && this.mine(c) && this.standingOn(c.planetId)) {
        s.troops = b.a.n
        s.land = undefined
        this.removeBrawl(b)
        return this.raidVisibleWave(s, c)
      }
      if (s && !this.mine(c) && this.focusPlanet?.def.id === c.planetId && !this.groundWar) {
        s.troops = b.a.n
        s.land = undefined
        const at = b.a.ldir.clone()
        this.removeBrawl(b)
        if (this.startGroundWar(c, s.by, s, at)) return
        s.land = undefined
        this.startBrawl('raid', s, false)
        return
      }
    }
    if (b.kind !== 'raid' && this.brawlVisible(b)) {
      const planet = this.focusPlanet as Planet
      this.brawlView(b, planet, dt)
      this.brawlCheck(b)
      return
    }
    if (b.view) this.dropBrawlView(b)
    this.brawlStep(b, dt)
  },

  /** Soyut adım (görünmezken): aynı kayıp kuralı. */
  brawlStep(this: Game, b: Brawl, dt: number) {
    b.t += dt
    const R8 = Game.WAR_RATE * dt
    const A = b.a
    const info = this.defInfo(b.planetId)
    if (!info) return this.removeBrawl(b)
    if (b.kind === 'natives') {
      const nat = this.nativesLeftOf(info)
      const aga = Math.min(nat, this.agaLeftOf(info.def.id))
      A.acc += ((nat - aga) * 0.8 + aga * 3) * R8
      b.accD += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (b.accD >= 1 && this.nativesLeftOf(info) > 0) {
        b.accD -= 1
        this.killNativeAbstract(info.def)
      }
    } else if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      if (!c || c.owner === A.fac) return this.brawlEnd(b, 'a')
      const tur = c.turrets.filter((t) => t.alive)
      A.acc += this.defenseOf(c) * R8
      b.accD += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (b.accD >= 1) {
        b.accD -= 1
        if (c.pop >= 1) c.pop -= 1
        else if (tur.length) {
          b.tHit++
          if (b.tHit >= 2) {
            b.tHit = 0
            const t = tur.pop() as Turret
            t.alive = false
            t.hull = 0
            if (t.root.parent) t.root.visible = false
          }
        } else c.hull -= c.hullMax * 0.2
      }
      if (c.hull <= 0 || (c.pop < 1 && !tur.length && c.hull <= 0)) return this.brawlEnd(b, 'a')
    } else {
      if (!b.b) {
        if (b.t > 30) this.brawlEnd(b, 'a')
        return
      }
      const B = b.b
      const sb = this.sortieById(B.sid)
      const air = (sb?.air ?? 0) * 1.2
      A.acc += (B.n * this.tierMul(B.fac) + air) * R8
      B.acc += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (B.acc >= 1 && B.n > 0) {
        B.acc -= 1
        B.n--
      }
    }
    this.brawlCheck(b)
  },

  /** Sonuç denetimi (görünür ya da soyut). */
  brawlCheck(this: Game, b: Brawl) {
    if (!this.brawls.includes(b)) return
    const info = this.defInfo(b.planetId)
    if (!info) return this.removeBrawl(b)
    if (b.kind === 'natives') {
      if (this.nativesLeftOf(info) <= 0) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'def')
    } else if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      if (!c) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'def')
    } else if (b.b) {
      if (b.a.n <= 0 && b.b.n <= 0) return this.brawlEnd(b, 'def')
      if (b.b.n <= 0) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'b')
    }
  },

  killNativeAbstract(this: Game, def: PlanetDef) {
    const left = Math.max(0, this.nativesLeftOf({ def }) - 1)
    this.nativesLeft.set(def.id, left)
    const aga = this.agaLeftOf(def.id)
    const bossDies = aga > 0 && left < aga
    if (bossDies) this.agaLeft.set(def.id, aga - 1)
    const pop = this.pops.get(def.id)
    if (pop) {
      const l = pop.find((x) => x.alive && Boolean(x.boss) === bossDies) ?? pop.find((x) => x.alive)
      if (l) {
        l.alive = false
        l.root.visible = false
      }
    }
    if (left <= 0) this.cleared.add(def.id)
  },

  removeBrawl(this: Game, b: Brawl) {
    if (b.view) this.dropBrawlView(b)
    const i = this.brawls.indexOf(b)
    if (i >= 0) this.brawls.splice(i, 1)
  },

  /** Çatışma bitti: kazanan gemilerine biner (karakol kurar, üssü alır ya da yoluna devam eder). */
  brawlEnd(this: Game, b: Brawl, win: 'a' | 'b' | 'def') {
    const info = this.defInfo(b.planetId)
    const name = info?.def.name ?? ''
    const sa = this.sortieById(b.a.sid)
    const sb = b.b ? this.sortieById(b.b.sid) : undefined
    const planet = b.uid === this.universeId ? this.planets.find((p) => p.def.id === b.planetId) ?? null : null
    const lift = (side: BrawlSide) => {
      if (!b.view || !planet) return
      for (const r of b.view.roots) {
        if (r.userData.side !== (side === b.a ? 0 : 1)) continue
        this.lifts.push({ root: r, planet, ldir: (r.userData.ldir as Vector3).clone(), t: -1.2 })
        r.userData.lifted = true
      }
    }
    const told = b.uid === this.universeId || this.knownRace(b.a.fac)
    if (b.kind === 'natives') {
      if (win === 'a' && sa) {
        if (told && this.knownRace(b.a.fac)) this.feed('⚑', `${factionName(b.a.fac)} ${name}'daki Garibanları yendi ve karakol kurdu (${b.a.n} asker kaldı)`, 'info')
        this.removeBrawl(b)
        sa.land = undefined
        return this.foundFrom(sa, b.a.n)
      }
      if (told && this.knownRace(b.a.fac)) this.feed('✦', `${name}'daki Garibanlar ${factionName(b.a.fac)} çıkarmasını püskürttü`, 'info')
      this.raceLog(b.a.fac, `${name}'da Garibanlara yenildi`)
      this.removeBrawl(b)
      if (sa) this.dropSortie(sa)
      return
    }
    if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      this.removeBrawl(b)
      // Senin üssün: çatışmada düşen taretler yıkılmaz, hasarlı kalır (ekibin onarır); halktan en az biri kalır.
      if (c && this.mine(c)) {
        for (const t of c.turrets) {
          if (t.alive) continue
          t.alive = true
          t.hull = Math.round(TURRET_HULL * 0.3)
          if (t.root.parent) t.root.visible = true
        }
        c.pop = Math.max(1, c.pop)
      }
      if (!sa) return
      sa.land = undefined
      if (win === 'a' && c && c.owner !== b.a.fac) {
        const prev = c.owner
        if (this.mine(c) && c.kind === 'main') {
          // Ana üs düşmez: yağmalanır, saldırganlar ganimetle döner.
          c.hull = Math.max(1, c.hullMax * 0.35)
          this.feed('⚠', `${c.planetName}: ${factionName(b.a.fac)} ana üssünü yağmaladı`, 'bad')
          this.toast(`⚠ ${factionName(b.a.fac)} ana üssünü yağmaladı! Taret ve asker ekle.`)
          sa.troops = b.a.n
          const home = this.nearestOwn(sa.by, sa.uid)
          if (!home) return this.dropSortie(sa)
          sa.kind = 'back'
          sa.target = home.planetId
          sa.targetUid = home.universe
          return
        }
        this.flipOwner(c, this.planetOf(c), b.a.fac)
        this.colonyRoster.delete(c.planetId)
        c.pop = Math.max(1, b.a.n)
        c.ships = sa.ships
        this.finLog?.push({ kind: 'flip', uid: c.universe, a: b.a.fac, b: prev, planet: c.planetName, color: this.planetColorOf(c.universe, c.planetName) })
        if (prev === this.originId) {
          this.feed('⚠', `${c.planetName} düştü: ${factionName(b.a.fac)} aldı (${b.a.n} asker kaldı)`, 'bad')
          this.toast(`⚠ ${c.planetName} kolonini ${factionName(b.a.fac)} ele geçirdi. Geri almak için ekibinle saldır.`)
        } else this.botNotice(c.universe, `${factionName(b.a.fac)}, ${factionName(prev)} elindeki ${c.planetName} karakolunu ele geçirdi (${b.a.n} asker kaldı).`, true, b.a.fac, prev)
        sa.troops = 0
        this.dropSortie(sa)
        return
      }
      if (c && this.mine(c)) {
        this.feed('🛡', `${c.planetName} saldırıyı püskürttü: ${factionName(b.a.fac)} askerlerinin hepsi düştü`, 'good')
        this.toast(`${c.planetName}: taretlerin ve halkın ${factionName(b.a.fac)} baskınını püskürttü.`)
      } else if (c) {
        this.botNotice(c.universe, `${factionName(c.owner)}, ${factionName(b.a.fac)} baskınını ${c.planetName}'da püskürttü.`, true, c.owner, b.a.fac)
        this.raceLog(b.a.fac, `${factionName(c.owner)} elindeki ${c.planetName}'a saldırdı, püskürtüldü`)
        this.raceLog(c.owner, `${c.planetName}'da ${factionName(b.a.fac)} baskınını püskürttü`)
      }
      this.dropSortie(sa)
      return
    }
    // Kovalamaca: kazanan biner ve yoluna devam eder; kaybedenin askerleri ölmüştür, gemileri boş kalır.
    const W = win === 'a' ? b.a : win === 'b' ? b.b : null
    const sw = win === 'a' ? sa : win === 'b' ? sb : undefined
    const sl = win === 'a' ? sb : win === 'b' ? sa : undefined
    if (W && sw) {
      lift(W)
      sw.troops = W.n + (sw.airCrew ?? 0)
      sw.air = 0
      sw.airCrew = 0
      sw.land = undefined
      sw.flee = undefined
      sw.chase = undefined
      if (planet) this.planetPt(b.uid, b.planetId, sw.pos).addScaledVector(vO8.copy(this.worldDir(W.ldir, planet, vO8)), (info?.def.radius ?? 40) + 50)
      else {
        this.planetPt(b.uid, b.planetId, sw.pos)
        sw.pos.y += (info?.def.radius ?? 40) + 50
      }
      sw.hold = 1.6
      if (sw.goT && sw.goU) {
        sw.target = sw.goT
        sw.targetUid = sw.goU
      }
      sw.goT = undefined
      sw.goU = undefined
      if (told && this.knownRace(W.fac)) this.feed('⚑', `${name}: ${factionName(W.fac)} kara çatışmasını kazandı (${W.n} asker kaldı) ve gemilerine bindi`, 'info')
    }
    this.removeBrawl(b)
    if (sl) this.dropSortie(sl)
    if (!W && sa) this.dropSortie(sa)
    if (!W && sb) this.dropSortie(sb)
  },

  /* ---------- Görünür kara çatışması: gemiler iner, askerler çıkar, çatışma gözünün önünde ---------- */
  brawlView(this: Game, b: Brawl, planet: Planet, dt: number) {
    const R = planet.def.radius
    const onFoot = this.layer === 'foot'
    if (!b.view) {
      b.view = { roots: [], air: [] }
      for (const [side, k] of [[b.a, 0], [b.b, 1]] as const) {
        if (!side) continue
        for (let i = 0; i < Math.min(3, side.landed); i++) {
          const root = this.raceShipVisual(side.fac).root
          root.scale.setScalar(1.8)
          const ld = this.offsetDir(side.ldir, i * 2.1, 6 + i * 5, R, new Vector3())
          root.userData.ldir = ld
          root.userData.side = k
          this.mapRoot.add(root)
          b.view.roots.push(root)
        }
      }
      const sb = b.b ? this.sortieById(b.b.sid) : undefined
      for (let i = 0; i < Math.min(3, sb?.air ?? 0); i++) {
        const root = this.raceShipVisual((b.b as BrawlSide).fac).root
        root.scale.setScalar(1.6)
        this.mapRoot.add(root)
        b.view.air.push({ root, ang: i * 2.1, fireT: 1.5 + i })
      }
    }
    for (const r of b.view.roots) {
      if (r.userData.lifted) continue
      const d = this.worldDir(r.userData.ldir as Vector3, planet, vO8)
      r.position.copy(planet.pos).addScaledVector(d, R + 1.6)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      r.up.copy(d)
      r.lookAt(vO4.copy(r.position).add(vO6))
    }
    // Asker sayısı kadar (en çok 14 aynı anda; düştükçe gemiden yenisi iner).
    for (const [side, k] of [[b.a, 0], [b.b, 1]] as const) {
      if (!side || side.n <= 0) continue
      const live = this.units.filter((u) => u.alive && u.brawl === b.id && u.side === k).length
      const want = Math.min(side.n, Game.VIEW_CAP) - live
      const m = this.tierMul(side.fac)
      const base = this.worldDir(side.ldir, planet, new Vector3())
      for (let i = 0; i < want; i++) {
        const kind: InvaderKind = (live + i) % 4 === 3 ? 'brute' : (live + i) % 3 === 2 ? 'spitter' : 'runner'
        const at = this.offsetDir(base, Math.random() * Math.PI * 2, 2 + Math.random() * 4, R, new Vector3())
        const u = this.makeUnit(kind, side.fac, true, null, planet, at)
        u.hullMax = Math.round(u.hullMax * m)
        u.hull = u.hullMax
        u.brawl = b.id
        u.side = k
        u.raider = b.kind === 'natives'
        this.unitBase.set(u, u.root.scale.x)
        this.unitLdir.set(u, this.toLocal(at, planet, new Vector3()))
        this.surfacePos(at, planet, 1.2, vO2)
        this.sparks.burst(vO2, u.spec.color, 5, 6, 1, at)
      }
    }
    // Havadaki gemiler dönüp tarar: rakip askerlere ateş eder.
    const foesOf = (k: 0 | 1) => this.units.filter((u) => u.alive && u.brawl === b.id && u.side !== k)
    if (b.b) {
      const center = this.worldDir(b.b.ldir, planet, new Vector3())
      for (const a of b.view.air) {
        a.ang += dt * 0.5
        vO6.set(1, 0, 0).cross(center)
        if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
        vO6.normalize()
        vO3.crossVectors(center, vO6)
        a.root.position.copy(planet.pos).addScaledVector(center, R + 55).addScaledVector(vO6, Math.cos(a.ang) * 30).addScaledVector(vO3, Math.sin(a.ang) * 30)
        a.root.lookAt(planet.pos)
        a.fireT -= dt
        if (a.fireT <= 0) {
          a.fireT = 2.2 + Math.random()
          const list = foesOf(1)
          const t = list[Math.floor(Math.random() * list.length)]
          if (t) {
            this.tracers.fire(a.root.position, t.root.position, WAR[b.b.fac].color, 0.3, 0.25)
            this.botHit(t, 6 * this.tierMul(b.b.fac), planet)
          }
        }
      }
    }
    if (onFoot) {
      // Yerde gerçek boyda.
      for (const u of this.units) if (u.alive && u.brawl === b.id) u.root.scale.setScalar(this.unitBase.get(u) ?? u.root.scale.x)
      return
    }
    this.brawlShipSim(b, planet, dt)
  },

  /** Gemideyken görünen kara çatışması: askerler rakibe (ya da Garibanlara) yürür ve vurur. */
  brawlShipSim(this: Game, b: Brawl, planet: Planet, dt: number) {
    const R = planet.def.radius
    const alt = this.pos.distanceTo(planet.pos) - R
    const grow = clamp(1 + alt / 70, 1, 3)
    const mine = this.units.filter((u) => u.alive && u.brawl === b.id)
    for (const u of mine) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      let foeU: Unit | null = null
      let foeL: Local | null = null
      let bd = Infinity
      for (const v of mine) {
        if (!v.alive || v.side === u.side) continue
        const d = this.arc(u.dir, v.dir, R)
        if (d < bd) {
          bd = d
          foeU = v
        }
      }
      if (u.raider) {
        for (const l of this.locals) {
          if (!l.alive) continue
          const d = this.arc(u.dir, l.home, R)
          if (d < bd) {
            bd = d
            foeL = l
            foeU = null
          }
        }
      }
      const face = foeU ? foeU.dir : foeL ? foeL.home : null
      let moving = false
      if (face) {
        const reach = u.spec.reach + (foeU ? foeU.spec.radius : 0.8) + u.spec.radius
        if (bd > reach * 0.8) {
          this.slideToward(u.dir, face, u.spec.speed * dt, R)
          moving = true
        }
        if (bd <= reach && u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          const dmg = u.spec.dmg * this.tierMul(u.faction)
          if (u.spec.reach > 6) this.tracers.fire(vO2.copy(u.root.position).addScaledVector(u.dir, 1.4), vO3.copy(foeU ? foeU.root.position : (foeL as Local).root.position), u.spec.color, 0.14, 0.18)
          if (foeU) this.botHit(foeU, dmg, planet)
          else if (foeL) this.hitLocal(foeL, dmg, planet, u.dir, 'unit', true)
        }
        vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
          u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
        }
      }
      ld.copy(this.toLocal(u.dir, planet, vO3))
      this.unitLdir.set(u, ld)
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
      u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
      if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
    }
  },

  dropBrawlView(this: Game, b: Brawl) {
    if (!b.view) return
    for (const r of b.view.roots) {
      if (r.userData.lifted) continue
      r.removeFromParent()
      this.disposeMats(r)
    }
    for (const a of b.view.air) {
      a.root.removeFromParent()
      this.disposeMats(a.root)
    }
    b.view = undefined
    // Askerler sahneden kalkar (ölmez): sayıları çatışmada kalır.
    this.units = this.units.filter((u) => {
      if (u.brawl !== b.id) return true
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
      return false
    })
  },

  /** Çatışma askeri düştü: tarafının sayısı azalır (görünürken de gerçek). */
  brawlLoss(this: Game, u: Unit) {
    const b = this.brawls.find((x) => x.id === u.brawl)
    if (!b) return
    const side = u.side === 1 ? b.b : b.a
    if (side) side.n = Math.max(0, side.n - 1)
  },

  /** Yerli için: yakındaki karakol askeri (Garibanlar kendini savunur). */
  raiderNear(this: Game, local: Local, R: number) {
    let best: Unit | null = null
    let bd = 60
    const planet = this.focusPlanet
    const kin = planet ? nativeLook(planet.def).id : ''
    for (const u of this.units) {
      // Garibanlar gezegenlerine inen herkese saldırır: karakol askerleri, peşinden inen mürettebat, düşen yaralılar,
      // ekibin; kendi soylarına (aynı görünüşteki yerliler) dokunmazlar.
      if (!u.alive || !(u.raider || u.chaser || u.fallen || u.squad || u.assault || u.brawl || (u.invader && planet && !this.colonyHere(planet)))) continue
      if (originLook(u.faction).id === kin) continue
      const d = this.arc(u.dir, local.home, R)
      if (d < bd) {
        bd = d
        best = u
      }
    }
    return best ? { u: best, d: bd } : null
  },

  isHomeBase(this: Game, c: Colony) {
    return Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home) && c.universe === homeSystem(c.owner)
  },

  callDefense(this: Game, c: Colony, threat: number) {
    if (this.mine(c) || this.finLog || c.tutorialPost) return
    const fac = c.owner
    const last = this.defT.get(c.planetId) ?? -1e9
    if (this.properTime - last < 90) return
    this.defT.set(c.planetId, this.properTime)
    const home = this.isHomeBase(c)
    const near = (x: Colony) => x.universe === c.universe || UNIVERSES[x.universe].holes.some((h) => h.kind === 'worm' && h.to === c.universe)
    const helpers = Object.values(this.colonies)
      .filter((x) => x !== c && x.owner === fac && near(x) && !this.standingOn(x.planetId) && this.shipsOf(x) >= 1 && x.pop >= 3 && !x.tutorialPost)
      .sort((a, b) => Number(b.universe === c.universe) - Number(a.universe === c.universe) || b.pop - a.pop)
    // Gereken: tehdit ile mevcut savunma arasındaki fark (ana üste hepsi).
    let need = home ? Infinity : Math.max(0, threat * 1.3 - this.defenseOf(c) / Math.max(1, this.tierMul(fac)))
    if (need <= 0) return
    let sent = 0
    let n = 0
    for (const x of helpers) {
      if (need <= 0) break
      const share = home ? 0.75 : 0.4
      const troops = Math.min(Math.floor(x.pop * share), need === Infinity ? Infinity : Math.ceil(need))
      if (troops < 2) continue
      const s = this.launchSortie(x, 'back', c.planetId, c.universe, troops, Math.max(1, Math.ceil(troops / 3)))
      if (!s) continue
      s.relief = true
      sent += s.troops
      need -= s.troops
      n++
    }
    // Müttefikler (aynı sistemde üsleri varsa) küçük bir yardım yollar.
    if (need > 0) {
      for (const x of Object.values(this.colonies)) {
        if (need <= 0) break
        if (x.owner === fac || this.mine(x) || !this.pacted(fac, x.owner) || x.universe !== c.universe || this.standingOn(x.planetId) || x.pop < 5 || this.shipsOf(x) < 1) continue
        const troops = Math.min(Math.floor(x.pop * 0.25), need === Infinity ? Infinity : Math.ceil(need))
        if (troops < 2) continue
        const s = this.launchSortie(x, 'back', c.planetId, c.universe, troops, Math.max(1, Math.ceil(troops / 3)))
        if (!s) continue
        s.relief = true
        sent += s.troops
        need -= s.troops
        n++
      }
    }
    if (!sent) return
    if (this.knownRace(fac) && (c.universe === this.universeId || home)) {
      this.feed('📯', `${factionName(fac)} ${c.planetName} için yardım çağırdı: ${n} üsten ${sent} asker geliyor${home ? ' (ana üs: tüm gücüyle)' : ''}`, 'bad')
      if (c.universe === this.universeId) this.toast(home ? `⚠ ${factionName(fac)} ana üssüne saldırdın: ırk tüm gücüyle geliyor (${sent} asker)!` : `${factionName(fac)} ${c.planetName}'a takviye gönderdi (${sent} asker).`)
    }
  },

  /** Oyuncunun saldırı gücü (asker cinsinden kabaca): kendisi + yerdeki ekibi. */
  playerThreat(this: Game) {
    const squad = this.units.filter((u) => u.alive && u.squad).length + this.squad.length
    return 6 + squad * 1.5
  },

  /* ---------- Kayıt ---------- */
  warSnapshot(this: Game) {
    return {
      seq: this.warSeq,
      hist: this.raceHistory,
      extinct: [...this.extinct],
      ally: { rel: [...this.botRel], calls: this.warCalls, contracts: this.contracts, clock: this.allyClock, seq: this.allySeq },
      sorties: this.sorties.map((s) => ({ ...s, pos: this.v3(s.pos), fleetId: undefined })),
      brawls: this.brawls.map((b) => ({ ...b, view: undefined, a: { ...b.a, ldir: this.v3(b.a.ldir) }, b: b.b ? { ...b.b, ldir: this.v3(b.b.ldir) } : null })),
    }
  },

  warRestore(this: Game, w: unknown) {
    this.sorties = []
    this.brawls = []
    const g = w as { seq?: number; sorties?: (Omit<Sortie, 'pos'> & { pos: V3 })[]; brawls?: (Omit<Brawl, 'a' | 'b'> & { a: Omit<BrawlSide, 'ldir'> & { ldir: V3 }; b: (Omit<BrawlSide, 'ldir'> & { ldir: V3 }) | null })[] } | undefined
    if (!g) return
    this.warSeq = g.seq ?? 0
    this.raceHistory = (g as { hist?: Partial<Record<OriginId, string[]>> }).hist ?? {}
    this.extinct = new Set((g as { extinct?: OriginId[] }).extinct ?? [])
    const al = (g as { ally?: { rel: [string, number][]; calls: WarCall[]; contracts: Contract[]; clock: number; seq: number } }).ally
    this.botRel = new Map(al?.rel ?? [])
    this.warCalls = al?.calls ?? []
    this.contracts = al?.contracts ?? []
    this.allyClock = al?.clock ?? 0
    this.allySeq = al?.seq ?? 0
    for (const s of g.sorties ?? []) this.sorties.push({ ...s, pos: new Vector3(...s.pos), fleetId: undefined })
    for (const b of g.brawls ?? []) this.brawls.push({ ...b, view: undefined, a: { ...b.a, ldir: new Vector3(...b.a.ldir) }, b: b.b ? { ...b.b, ldir: new Vector3(...b.b.ldir) } : null })
  },

  /** Kışla eğitimi: kuyruktaki asker süresi dolunca nüfusa ve ana karakter sınırına eklenir. */
  trainTick(this: Game, c: Colony, dt: number) {
    if ((c.cmdT ?? 0) > 0) {
      c.cmdT = (c.cmdT ?? 0) - dt * (c.posture === 'saldiri' ? 2 : 1)
      if (c.cmdT <= 0) {
        c.cmdT = 0
        c.cmdWaiting = 1
        if (this.mine(c)) this.feed('★', `${c.planetName}: komutan hazır (üsse gelince ekibe al: K)`, 'good')
      }
    }
    if (!c.trainQ) return
    c.trainT = (c.trainT ?? TRAIN_TIME) - dt * (c.posture === 'saldiri' ? 2 : 1)
    if (c.trainT > 0) return
    c.trainQ--
    c.trainT = TRAIN_TIME
    // İlk eğitilenler ana karakter (kışla sınırı kadar), sonrakiler asker.
    const hero = (c.trained ?? 0) < trainCap(c.level)
    if (hero) c.trained = (c.trained ?? 0) + 1
    c.pop = Math.min(this.capOf(c), c.pop + 1)
    if (this.mine(c)) {
      this.feed('⚔', `${c.planetName}: kışladan bir ${hero ? 'kahraman' : 'asker'} çıktı (nüfus ${Math.floor(c.pop)}/${this.capOf(c)})`, 'good')
      // Üstündeysen asker hemen kışlanın yanında belirir.
      const planet = this.footPlanet
      if (planet && this.standingOn(c.planetId)) {
        const kinds = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind)).length
        this.spawnSettler(c, planet, hero ? heroKind(kinds) : 'settler')
        this.audio.collect()
      }
      if (this.orderOpen) this.renderOrders()
    }
  },

  /** Komutan yetiştir (kışla sv3+, koloni başına bir). */
  trainCommander(this: Game, c: Colony) {
    if (!this.mine(c)) return false
    if (c.level < 3) {
      this.toast('Komutan için üs seviye 3 gerekir.')
      return false
    }
    const has = (c.cmdT ?? 0) > 0 || (c.cmdWaiting ?? 0) > 0 || this.units.some((u) => u.alive && u.kind === 'commander' && u.colonyId === c.planetId) || this.squad.some((m) => m.kind === 'commander')
    if (has) {
      this.toast('Bu koloninin zaten bir komutanı var (ya da yetişiyor).')
      return false
    }
    if (!this.canPay(COMMANDER_COST)) {
      this.toast(`Komutan: ${this.costText(COMMANDER_COST)}.`)
      return false
    }
    this.energy -= COMMANDER_COST.energy
    this.ore -= COMMANDER_COST.ore
    this.crystal -= COMMANDER_COST.crystal
    c.cmdT = COMMANDER_TIME
    this.audio.ui()
    this.toast(`${c.planetName} kışlası komutan yetiştiriyor (${COMMANDER_TIME} sn). Komutan ekibe katılınca herkes %25 sert vurur.`)
    return true
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    useSkillPub(planet: Planet): void;
    planetOfPub(c: Colony): Planet;
    hostileToPlayerPub(f: string): boolean;
    questTargetColonyPub(): Colony;
    speedCapPub(): number;
    botClocksPub(dt: number): void;
    checkExtinctPub(): void;
    defTReset(): void;
    updateOwnAAPub(dt: number): void;
    warSnapshotPub(): {
        seq: number;
        hist: Partial<Record<OriginId, string[]>>;
        extinct: OriginId[];
        ally: {
            rel: [string, number][];
            calls: WarCall[];
            contracts: Contract[];
            clock: number;
            seq: number;
        };
        sorties: {
            pos: V3;
            fleetId: any;
            id: number;
            by: OriginId;
            kind: "found" | "raid" | "back" | "loan" | "rest";
            from: string;
            target: string;
            targetUid: UniId;
            uid: UniId;
            ships: number;
            troops: number;
            start: number;
            /** İnmiş: kara çatışmasının kimliği (−1: görünür çıkarma). */
            land?: number;
            /** Kaçış: inilecek gezegen. */
            flee?: string;
            /** Kovalama: peşine düşülen seferin kimliği. */
            chase?: number;
            air?: number;
            airCrew?: number;
            hold?: number;
            /** Kaçarken asıl hedef saklanır (kurtulursa yoluna devam eder). */
            goT?: string;
            goU?: UniId;
            /** Saldırı altındaki kendi üssüne yardım. */
            relief?: boolean;
            /** Dost üste onarıldı (bir kez). */
            rested?: boolean;
        }[];
        brawls: {
            view: any;
            a: {
                ldir: V3;
                fac: OriginId;
                n: number;
                sid: number | null;
                acc: number;
                landed: number;
            };
            b: {
                ldir: V3;
                fac: OriginId;
                n: number;
                sid: number | null;
                acc: number;
                landed: number;
            };
            id: number;
            kind: "natives" | "chase" | "raid";
            planetId: string;
            uid: UniId;
            accD: number;
            tHit: number;
            t: number;
        }[];
    };
    warRestorePub(w: unknown): void;
    defInfoPub(id: string): {
        def: PlanetDef;
        uid: UniId;
    };
    updateWar(dt: number, worldDt: number): void;
    sortieEta(s: Sortie): number;
    sortieGoal(s: Sortie, out: Vector3): {
        pt: Vector3;
        r: number;
        hop?: UniId;
    } | null;
    sortieTick(s: Sortie, dt: number, worldDt: number): void;
    sortieHop(s: Sortie, to: UniId, fleet: Fleet | undefined): void;
    sortieArrive(s: Sortie, instant: boolean): void;
    joinGarrison(s: Sortie, c: Colony): void;
    foundFrom(s: Sortie, troops: number): void;
    startRaid(s: Sortie, c: Colony, instant: boolean): void;
    raidVisibleWave(s: Sortie, c: Colony): void;
    startBrawl(kind: Brawl['kind'], s: Sortie, instant: boolean): void;
    fleeLand(s: Sortie): void;
    joinChase(s: Sortie, b: Brawl): void;
    clashTick(dt: number): void;
    loseShips(s: Sortie, k: number): void;
    startFlee(x: Sortie, y: Sortie | null): void;
    brawlVisible(b: Brawl): boolean;
    brawlTick(b: Brawl, dt: number): void;
    brawlStep(b: Brawl, dt: number): void;
    brawlCheck(b: Brawl): void;
    killNativeAbstract(def: PlanetDef): void;
    removeBrawl(b: Brawl): void;
    brawlEnd(b: Brawl, win: 'a' | 'b' | 'def'): void;
    brawlView(b: Brawl, planet: Planet, dt: number): void;
    brawlShipSim(b: Brawl, planet: Planet, dt: number): void;
    dropBrawlView(b: Brawl): void;
    brawlLoss(u: Unit): void;
    raiderNear(local: Local, R: number): {
        u: Unit;
        d: number;
    };
    isHomeBase(c: Colony): boolean;
    callDefense(c: Colony, threat: number): void;
    playerThreat(): number;
    warSnapshot(): {
        seq: number;
        hist: Partial<Record<OriginId, string[]>>;
        extinct: OriginId[];
        ally: {
            rel: [string, number][];
            calls: WarCall[];
            contracts: Contract[];
            clock: number;
            seq: number;
        };
        sorties: {
            pos: V3;
            fleetId: any;
            id: number;
            by: OriginId;
            kind: "found" | "raid" | "back" | "loan" | "rest";
            from: string;
            target: string;
            targetUid: UniId;
            uid: UniId;
            ships: number;
            troops: number;
            start: number;
            /** İnmiş: kara çatışmasının kimliği (−1: görünür çıkarma). */
            land?: number;
            /** Kaçış: inilecek gezegen. */
            flee?: string;
            /** Kovalama: peşine düşülen seferin kimliği. */
            chase?: number;
            air?: number;
            airCrew?: number;
            hold?: number;
            /** Kaçarken asıl hedef saklanır (kurtulursa yoluna devam eder). */
            goT?: string;
            goU?: UniId;
            /** Saldırı altındaki kendi üssüne yardım. */
            relief?: boolean;
            /** Dost üste onarıldı (bir kez). */
            rested?: boolean;
        }[];
        brawls: {
            view: any;
            a: {
                ldir: V3;
                fac: OriginId;
                n: number;
                sid: number | null;
                acc: number;
                landed: number;
            };
            b: {
                ldir: V3;
                fac: OriginId;
                n: number;
                sid: number | null;
                acc: number;
                landed: number;
            };
            id: number;
            kind: "natives" | "chase" | "raid";
            planetId: string;
            uid: UniId;
            accD: number;
            tHit: number;
            t: number;
        }[];
    };
    warRestore(w: unknown): void;
    trainTick(c: Colony, dt: number): void;
    trainCommander(c: Colony): boolean;
  }
}
