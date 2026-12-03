// Eşlik gemileri, yörüngeden garnizon, hava savunma (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Group, Mesh, Vector3 } from 'three'
import { addPilotSeat, buildShip } from '../meshes'
import { ORIGINS, UNIVERSES, homeSystem, type OriginId, type PlanetDef, type UniId } from '../origins'
import { BASE_COST_HOME, BOT_START_LEVEL, coreArmor, BOT_WAVE_GAP, CORE_RADIUS, MAX_LEVEL, OUTPOST_COST, REPAIR_COST, SIEGE_WAVES, TURRET_COST, TURRET_HULL, UPGRADE_COST, settlerCap, heroCap, heroKind, isHero, TURRET_MAX_LVL, turretLvlMul, AA_RANGE, turretSlots, type Colony, type InvaderKind, type SettlerKind, type Turret, type Unit } from '../colony'
import { WAR } from '../races'
import { factionName } from '../species'
import { skillOf } from '../skills'

import { hashSeed, makeRng } from '../worldgen'
import { type Sortie, type Fleet, type Enemy, BURN_TIME, type Shot, type Planet, type Local, vA, vB, qA, vO1, vO2, vO3, vO4, vO5, vO6, vO7, qB, qC, basis, AXIS_Z, clamp, ESCORT_SLOTS, SHIP_CREW, ESCORT_CREW, quatFromForward, distPointSeg, must } from './shared'

export const eslikMethods = {
  /** İndiğin gezegende mahsur ekip varsa: konumlarında belirir, sana katılırlar. */
  rescueStranded(this: Game, planet: Planet) {
    const here = this.stranded.filter((s) => s.planetId === planet.def.id && s.universe === this.universeId)
    if (!here.length) return
    this.stranded = this.stranded.filter((s) => !here.includes(s))
    let n = 0
    for (const s of here) {
      const w = this.worldDir(s.dir, planet, new Vector3())
      for (const m of s.crew) {
        const dir = s.crew.length === 1 ? w.clone() : this.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, planet.def.radius, new Vector3())
        const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
        u.squad = true
        u.hullMax = m.hullMax
        u.hull = Math.max(1, m.hull)
        n++
      }
    }
    this.toast(`Mahsur kalan ${n} ekip üyesi seni gördü ve sana katılıyor.`)
    this.feed('⚑', `${n} mahsur ekip üyesi kurtarıldı`, 'good')
    this.questEvent('rescue')
  },

  buildEscorts(this: Game) {
    this.clearEscorts()
    const n = Math.min(ESCORT_SLOTS.length, Math.ceil(Math.max(0, this.squad.length - SHIP_CREW) / ESCORT_CREW))
    for (let i = 0; i < n; i++) {
      const ship = buildShip(this.originId)
      ship.shield.visible = false
      // Eşlik gemisinde birinci şahıs kokpit (kollar, konsol) görünmez; camda senin ırkının pilotu oturur.
      ship.cockpit.visible = false
      ship.muzzle.visible = false
      addPilotSeat(ship.body, this.originId)
      ship.engineLight.removeFromParent()
      ship.root.scale.multiplyScalar(0.62)
      ship.root.position.copy(this.pos)
      ship.root.quaternion.copy(this.quat)
      this.scene.add(ship.root)
      this.escorts.push(ship.root)
      ship.root.userData.hull = 70
    }
  },

  clearEscorts(this: Game) {
    for (const e of this.escorts) {
      e.removeFromParent()
      this.disposeMats(e)
      // Eşlik gemilerinin geometrisi kendine ait: onu da bırak.
      e.traverse((o) => (o as Mesh).geometry?.dispose())
    }
    this.escorts = []
    this.escortAi = []
  },

  /** Eşlik gemileri: barışta kanat düzeni; savaşta her biri kendi hedefini seçer, çevresinde dalgalı
   *  manevra yapar, kısa seriler halinde ateş eder ve bazen ıskalar (Takip: yakındakini, Saldır: senin hedefine,
   *  Koru: sana yaklaşanı). */
  /** Eşlik gemilerinin dalacağı üs noktası: vurduğun üs ya da (Saldır emrinde) yakındaki düşman üssü; önce hava
   *  taretleri, sonra kara taretleri, en son çekirdek. */
  escortBaseSpot(this: Game, dt: number): { pos: Vector3; up: Vector3 } | null {
    if (this.baseFocus) {
      this.baseFocus.t -= dt
      if (this.baseFocus.t <= 0 || !this.colonies[this.baseFocus.id]) this.baseFocus = null
    }
    if (this.layer !== 'ship' || this.mode !== 'map') return null
    // Takip emri saldırıyı bırakır: eşlik gemileri yanına döner.
    if (this.escortOrder === 'takip') {
      this.baseFocus = null
      return null
    }
    let id = this.baseFocus?.id ?? null
    // Vurduğun üsten uzaklaştıysan (başka gezegene indin, döndün) eski hedefe kendiliğinden dalmazlar.
    if (id) {
      const core = this.coreSpots.find((x) => x.c.planetId === id)
      if (!core || core.pos.distanceTo(this.pos) > 300) {
        this.baseFocus = null
        id = null
      }
    }
    if (!id && this.escortOrder === 'saldir') {
      let bd = 260
      for (const sp of this.coreSpots) {
        if (!this.colonies[sp.c.planetId] || this.mine(sp.c) || !this.hostileToPlayer(sp.c.owner)) continue
        const d = sp.pos.distanceTo(this.pos)
        if (d < bd) {
          bd = d
          id = sp.c.planetId
        }
      }
    }
    if (!id) return null
    const tur = this.turretSpots.filter((x) => x.t.alive && x.c.planetId === id)
    const t = tur.find((x) => x.t.kind === 'hava') ?? tur[0]
    if (t) return t
    return this.coreSpots.find((x) => x.c.planetId === id) ?? null
  },

  setEscortOrder(this: Game, o: 'takip' | 'saldir' | 'koru') {
    this.escortOrder = o
    // Emir değişince eski hedefler bırakılır (Takip: hemen yanına dönerler).
    for (const ai of this.escortAi) {
      ai.target = null
      ai.t = 0
    }
    if (o === 'takip') this.baseFocus = null
  },

  updateEscorts(this: Game, dt: number) {
    if (!this.escorts.length) return
    const show = this.layer === 'ship' && (this.mode === 'map' || this.mode === 'combat')
    const fight = this.fighting()
    while (this.escortAi.length < this.escorts.length) this.escortAi.push({ target: null, t: 0, burst: 0, cd: Math.random(), side: Math.random() < 0.5 ? -1 : 1, phase: Math.random() * 6 })
    const k = 1 - Math.exp(-(fight ? 2.6 : 5) * dt)
    const focus = this.pickedTarget?.alive ? this.pickedTarget : null
    const spot = show ? this.escortBaseSpot(dt) : null
    this.escorts.forEach((e, i) => {
      e.visible = show
      const ai = this.escortAi[i]
      ai.t -= dt
      // Hedef seçimi (birkaç saniyede bir yeniden düşünür).
      if (fight && (ai.t <= 0 || !ai.target?.alive)) {
        ai.t = 2.5 + Math.random() * 2.5
        let best: Enemy | null = this.escortOrder === 'saldir' && focus ? focus : null
        if (!best) {
          let bd = Infinity
          for (const en of this.enemies) {
            if (!en.alive) continue
            if (this.escortOrder === 'koru' && en.pos.distanceTo(this.pos) > 80) continue
            // Takip: yanından ayrılmaz, yalnız sana yaklaşanı (90 birim) yerinden vurur.
            if (this.escortOrder === 'takip' && en.pos.distanceTo(this.pos) > 90) continue
            const d = en.pos.distanceTo(e.position) * (0.7 + Math.random() * 0.6)
            if (d < bd) {
              bd = d
              best = en
            }
          }
        }
        ai.target = best
        ai.side = Math.random() < 0.5 ? -1 : 1
      }
      if (!fight) ai.target = null
      const slot = ESCORT_SLOTS[i % ESCORT_SLOTS.length]
      // Üsse saldırı: gemi hedefi yoksa (ya da Saldır emrinde) vurduğun üssün taretlerine ve çekirdeğine dalarlar.
      const onBase = spot && (!ai.target?.alive || !fight || (this.escortOrder === 'saldir' && !focus))
      if (onBase && spot) {
        ai.phase += dt * (0.6 + (i % 3) * 0.12)
        const r = 18 + Math.sin(ai.phase * 0.7) * 6
        const a = ai.phase * ai.side + i * 1.9
        vB.set(Math.cos(a), 0, Math.sin(a))
        vB.addScaledVector(spot.up, -vB.dot(spot.up)).normalize()
        vA.copy(spot.pos).addScaledVector(spot.up, 16 + (i % 3) * 4).addScaledVector(vB, r)
        if (e.position.distanceToSquared(this.pos) > 400 * 400) e.position.copy(this.pos)
        else e.position.lerp(vA, 1 - Math.exp(-2.4 * dt))
        vB.subVectors(spot.pos, e.position)
        if (vB.lengthSq() > 1e-4) {
          quatFromForward(qA, vB.normalize())
          e.quaternion.slerp(qA, 1 - Math.exp(-4 * dt))
        }
        if (!show || this.mode === 'upgrade') return
        ai.cd -= dt
        if (ai.cd > 0) return
        if (ai.burst <= 0) ai.burst = 3
        ai.burst--
        ai.cd = ai.burst > 0 ? 0.2 : 1.2 + Math.random() * 0.9
        const d = spot.pos.distanceTo(e.position)
        if (d > 120) return
        vB.copy(spot.pos).sub(e.position).normalize()
        const err = 0.03 + Math.random() * 0.04
        vB.x += (Math.random() - 0.5) * err
        vB.y += (Math.random() - 0.5) * err
        vB.z += (Math.random() - 0.5) * err
        vB.normalize()
        this.spawnShot(true, e.position, vB, (5 + Math.min(10, this.squad.length * 0.4)) * (this.escortOrder === 'saldir' ? 1.25 : 1), 'laser')
        return
      }
      if (ai.target?.alive && fight && this.escortOrder !== 'takip') {
        // Hedefin çevresinde dalgalı yörünge: yaklaş, yana kay, uzaklaş.
        ai.phase += dt * (0.7 + (i % 3) * 0.15)
        const r = 16 + Math.sin(ai.phase * 0.6) * 8
        const a = ai.phase * ai.side + i * 1.7
        vA.set(Math.cos(a) * r, Math.sin(ai.phase * 1.3 + i) * 7, Math.sin(a) * r).add(ai.target.pos)
        if (this.escortOrder === 'koru') vA.lerp(this.pos, 0.5)
      } else {
        const spread = this.escortOrder === 'koru' ? 0.55 : 1
        vA.set(slot[0] * spread, slot[1] * spread, slot[2] * spread).applyQuaternion(this.quat).add(this.pos)
      }
      // Çok uzakta kaldıysa ışınlanmaz: yanına gelir (seninle birlikte uçar).
      if (e.position.distanceToSquared(this.pos) > 400 * 400) e.position.copy(this.pos)
      else if (fight) {
        // Savaşta düzenden çıkıp savaş yerine uçarak geçer (hız sınırlı, sıçramaz).
        vB.subVectors(vA, e.position).multiplyScalar(k)
        const cap = (this.vel.length() + 70) * dt
        if (vB.length() > cap) vB.setLength(cap)
        e.position.add(vB)
      } else e.position.lerp(vA, k)
      // Yön: savaşta hedefe, barışta seninle aynı.
      if (ai.target?.alive && fight) {
        vB.subVectors(ai.target.pos, e.position)
        if (vB.lengthSq() > 1e-4) {
          quatFromForward(qA, vB.normalize())
          qB.copy(qA).multiply(qC.setFromAxisAngle(AXIS_Z, Math.sin(ai.phase * 2) * 0.5 * ai.side))
          e.quaternion.slerp(qB, 1 - Math.exp(-4 * dt))
        }
      } else e.quaternion.slerp(this.quat, k)
      if (!show || this.mode === 'upgrade' || !fight || !ai.target?.alive) return
      // Kısa seriler: 3 atış, sonra nefes; isabet kusursuz değil.
      ai.cd -= dt
      if (ai.cd > 0) return
      if (ai.burst <= 0) ai.burst = 3
      ai.burst--
      ai.cd = ai.burst > 0 ? 0.18 : 1.1 + Math.random() * 0.9
      const d = ai.target.pos.distanceTo(e.position)
      if (d > 190) return
      vB.copy(ai.target.pos).addScaledVector(ai.target.vel, d / 260).sub(e.position).normalize()
      const err = 0.05 + Math.random() * 0.06
      vB.x += (Math.random() - 0.5) * err
      vB.y += (Math.random() - 0.5) * err
      vB.z += (Math.random() - 0.5) * err
      vB.normalize()
      this.spawnShot(true, e.position, vB, (6 + Math.min(12, this.squad.length * 0.5)) * (this.escortOrder === 'saldir' ? 1.25 : 1), 'laser')
    })
  },

  /** Üssün askerlerini oluşturur: kayıtlı konumlardan ya da (ilk kez) çekirdeğin çevresinde. */
  raiseGarrison(this: Game, c: Colony, planet: Planet) {
    const n = Math.floor(Math.min(c.pop, this.capOf(c)))
    const saved = this.colonyRoster.get(c.planetId) ?? []
    // Üssün düzeni: kahramanlar (muhafız, okçu…), kaynak taşıyan işçiler ve dolaşan askerler.
    const plan = this.colonyPlan(c)
    let heroes = 0
    let workers = 0
    for (let i = 0; i < n; i++) {
      const was = saved[i]?.kind
      const kind: SettlerKind = was ?? (heroes < Math.min(plan.heroes, heroCap(c.level)) ? heroKind(heroes) : workers < plan.workers ? 'worker' : 'settler')
      if (isHero(kind)) heroes++
      else if (kind === 'worker') workers++
      this.spawnSettler(c, planet, kind)
      const u = this.units[this.units.length - 1]
      const at = saved[i]
      if (u && at) {
        this.worldDir(at.ldir, planet, u.dir)
        u.hull = Math.min(u.hullMax, Math.max(1, at.hull))
        u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05)
      }
    }
    return n
  },

  /** Gemideyken: istilacı için en yakın savunmacı, savunmacı için en yakın istilacı (26 birim içinde). */
  groundFoe(this: Game, u: Unit, R: number): Unit | null {
    let best: Unit | null = null
    let bd = u.invader ? 30 : 26
    for (const v of this.units) {
      if (!v.alive || v === u || v.faction === u.faction || v.invader === u.invader || this.pacted(u.faction, v.faction)) continue
      if (!u.invader && v.kind === 'worker') continue
      const d = this.arc(u.dir, v.dir, R)
      if (d < bd) {
        bd = d
        best = v
      }
    }
    return best
  },

  /** Botlar arası vuruş (bildirim akışını doldurmaz). */
  botHit(this: Game, u: Unit, dmg: number, planet: Planet) {
    u.hull -= dmg
    this.flash.flash(u.root, 0xff8a5a, 0.12, 0.5)
    if (u.hull <= 0) this.killUnit(u, planet, false)
  },

  startGroundWar(this: Game, v: Colony, by: OriginId, s?: Sortie, at?: Vector3) {
    if (this.groundWar) return false
    const planet = this.planetOf(v)
    if (!planet || planet !== this.focusPlanet || this.mine(v)) return false
    const n = s ? s.troops : 4 + Math.min(4, Math.floor(this.tierMul(by) * 2))
    this.groundWar = { planetId: v.planetId, by, t: 0, drop: null, landed: false, sid: s?.id, n, reserve: 0, at }
    if (s) {
      s.land = -1
      const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
      if (f) {
        f.sortie = undefined
        this.removeFleet(f)
        s.fleetId = undefined
      }
    }
    this.callDefense(v, n * this.tierMul(by) / Math.max(1, this.tierMul(v.owner)))
    this.meetRace(by, `${v.planetName}'daki üsse çıkarma yaparken gördün.`)
    this.meetRace(v.owner, `${v.planetName}'daki üslerini gördün.`)
    this.feed('⚔', `${factionName(by)}, ${factionName(v.owner)} üssüne (${v.planetName}) ${n} asker indiriyor`, 'info')
    this.toast(`${factionName(by)} gemisi ${v.planetName}'daki ${factionName(v.owner)} üssüne ${n} asker indiriyor!`)
    return true
  },

  endGroundWar(this: Game) {
    const w = this.groundWar
    if (w?.drop) {
      const planet = this.planets.find((p) => p.def.id === w.planetId)
      if (planet && planet === this.focusPlanet) this.lifts.push({ root: w.drop.root, planet, ldir: w.drop.ldir, t: 0 })
      else {
        w.drop.root.removeFromParent()
        this.disposeMats(w.drop.root)
      }
    }
    this.groundWar = null
  },

  gwInvaders(this: Game, by: OriginId) {
    return this.units.filter((u) => u.alive && u.invader && u.faction === by && !u.brawl && !u.chaser && !u.fallen)
  },

  /** Görünür çıkarma yarıda kaldı (uzaklaştın): kalan askerlerle aynı kuralla soyut sürer. */
  groundWarAbstract(this: Game, w: NonNullable<Game['groundWar']>) {
    const inv = this.gwInvaders(w.by)
    const left = (w.landed ? inv.length : w.n) + w.reserve
    const s = this.sortieById(w.sid)
    for (const u of inv) {
      u.alive = false
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
    }
    this.endGroundWar()
    if (!s) return
    s.land = undefined
    s.troops = left
    if (left <= 0) return this.dropSortie(s)
    this.startBrawl('raid', s, false)
  },

  updateGroundWar(this: Game, dt: number) {
    const w = this.groundWar
    if (!w) return
    const planet = this.planets.find((p) => p.def.id === w.planetId) ?? null
    const c = this.colonies[w.planetId]
    if (!planet || !c || c.owner === w.by || this.mine(c)) {
      const s = this.sortieById(w.sid)
      const left = this.gwInvaders(w.by).length + w.reserve
      this.endGroundWar()
      if (s && c && c.owner === w.by) {
        s.land = undefined
        s.troops = left
        this.joinGarrison(s, c)
      } else if (s) this.dropSortie(s)
      return
    }
    w.t += dt
    if (planet !== this.focusPlanet || w.t > 240) return this.groundWarAbstract(w)
    const onFoot = this.layer === 'foot' && this.footPlanet === planet
    const active = onFoot || this.shipGround === planet.def.id
    if (!active) return
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, new Vector3())
    if (!w.drop && !w.landed) {
      const root = this.raceShipVisual(w.by).root
      root.scale.setScalar(1.8)
      this.mapRoot.add(root)
      const d = w.at ? this.worldDir(w.at, planet, new Vector3()) : this.offsetDir(core, Math.random() * Math.PI * 2, 24 + Math.random() * 8, R, new Vector3())
      w.drop = { root, t: 0, ldir: this.toLocal(d, planet, new Vector3()) }
    }
    const spawnAt = (d: Vector3, k: number, total: number) => {
      const kind: InvaderKind = k % 4 === 3 ? 'brute' : k % 3 === 2 ? 'spitter' : 'runner'
      const at = this.offsetDir(d, (k / Math.max(1, total)) * Math.PI * 2, 2 + Math.random() * 2, R, new Vector3())
      const u = this.makeUnit(kind, w.by, true, c, planet, at)
      const m = this.tierMul(w.by)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      if (!onFoot) this.unitLdir.set(u, this.toLocal(at, planet, new Vector3()))
      this.surfacePos(at, planet, 1.2, vO2)
      this.sparks.burst(vO2, u.spec.color, 6, 6, 1, at)
    }
    if (w.drop) {
      const dp = w.drop
      dp.t += dt
      const d = this.worldDir(dp.ldir, planet, vO5)
      // 0–3 sn iner; çatışma bitene dek yerde bekler (askerleri sağ kalırsa ona döner), sonra kalkıp gider.
      const h = dp.t < 3 ? 160 * (1 - dp.t / 3) ** 2 + 3 : 3
      dp.root.position.copy(planet.pos).addScaledVector(d, R + h)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      dp.root.up.copy(d)
      dp.root.lookAt(vO4.copy(dp.root.position).add(vO6))
      if (dp.t >= 3 && !w.landed) {
        w.landed = true
        // Gemideki asker sayısı kadar iner (aynı anda en çok 16; düştükçe gemiden yenisi çıkar).
        const first = Math.min(w.n, 16)
        w.reserve = w.n - first
        for (let i = 0; i < first; i++) spawnAt(d, i, first)
        this.audio.warning()
      }
    }
    if (!w.landed) return
    const inv = this.gwInvaders(w.by)
    if (w.reserve > 0 && inv.length < 16 && w.drop) {
      w.reserve--
      spawnAt(this.worldDir(w.drop.ldir, planet, new Vector3()), inv.length, 16)
    }
    const def = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId && u.kind !== 'worker')
    if (!inv.length && w.reserve <= 0) {
      this.feed('⛨', `${factionName(c.owner)}, ${factionName(w.by)} çıkarmasını püskürttü (${c.planetName})`, 'info')
      c.hull = Math.max(1, c.hull - c.hullMax * 0.1)
      const s = this.sortieById(w.sid)
      this.endGroundWar()
      if (s) this.dropSortie(s)
      return
    }
    if (!def.length || c.hull <= 0) {
      const prev = c.owner
      const left = inv.length + w.reserve
      const s = this.sortieById(w.sid)
      this.endGroundWar()
      this.flipOwner(c, planet, w.by)
      c.pop = Math.max(1, left)
      if (s) {
        c.ships = s.ships
        this.dropSortie(s)
      }
      this.colonyRoster.delete(c.planetId)
      this.finLog?.push({ kind: 'flip', uid: c.universe, a: w.by, b: prev, planet: c.planetName, color: this.planetColorOf(c.universe, c.planetName) })
      this.feed('⚑', `${factionName(w.by)}, ${factionName(prev)} elindeki ${c.planetName} üssünü ele geçirdi (${left} asker kaldı)`, 'bad')
      this.toast(`${c.planetName}: ${factionName(w.by)} üssü ele geçirdi!`)
      // Yeni sahibin askerleri: gemideysen gelecek karede, yerdeysen hemen çıkar.
      if (onFoot) this.onLandColony(planet)
      else this.clearGround()
      return
    }
  },

  /** Gemideyken canlanan üs askerlerini kaydedip kaldırır. */
  stashGround(this: Game) {
    const id = this.shipGround
    if (!id) return
    const planet = this.planets.find((p) => p.def.id === id)
    const list = this.units.filter((u) => u.alive && u.colonyId === id && !u.invader && !u.squad && !u.assault)
    if (planet && this.colonies[id]) this.colonyRoster.set(id, list.map((u) => ({ kind: u.kind as SettlerKind, ldir: this.unitLdir.get(u)?.clone() ?? this.toLocal(u.dir, planet, new Vector3()), hull: u.hull })))
    // Yerdeki ekibin kaybolmaz: her biri olduğu yerde kalır (gemiyle dönünce yine orada görürsün, inince katılır).
    if (planet) this.strandUnits(this.units.filter((u) => u.alive && u.assault), planet)
    this.shipGround = null
    this.clearGround()
  },

  /** Yerdeki ekip üyelerini olduğu yerde kayda alır (kişi başı konum) ve sahneden kaldırır. */
  strandUnits(this: Game, list: Unit[], planet: Planet) {
    for (const u of list) {
      const at = this.unitLdir.get(u)?.clone() ?? this.toLocal(u.dir, planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir: at, crew: [{ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }] })
      u.alive = false
    }
  },

  /** Gezegende bıraktığın ekip üyelerini (mahsur kaydı) olduğu yerlerde canlı birim yapar: gemiden görünürler. */
  unstrandHere(this: Game, planet: Planet, foe: Colony | null) {
    const here = this.stranded.filter((x) => x.planetId === planet.def.id && x.universe === this.universeId)
    if (!here.length) return 0
    this.stranded = this.stranded.filter((x) => !here.includes(x))
    const hostile = Boolean(foe && !this.mine(foe) && this.hostileToPlayer(foe.owner))
    let n = 0
    for (const x of here) {
      const w = this.worldDir(x.dir, planet, new Vector3())
      x.crew.forEach((m, i) => {
        const dir = i === 0 ? w.clone() : this.offsetDir(w, Math.random() * Math.PI * 2, 1 + Math.random() * 2.5, planet.def.radius, new Vector3())
        const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
        u.hullMax = m.hullMax
        u.hull = Math.max(1, m.hull)
        u.assault = true
        u.invader = hostile
        u.colonyId = hostile && foe ? foe.planetId : ''
        this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
        n++
      })
    }
    return n
  },

  /** Gemideyken, düşman üssü olmayan bir gezegende bıraktığın ekip: olduğu yerde bekler, gemiden görünür. */
  updateOwnGround(this: Game, planet: Planet, alt: number, dt: number) {
    const id = planet.def.id
    if (this.shipGround !== id) {
      if (this.shipGround) this.stashGround()
      if (!this.stranded.some((x) => x.planetId === id && x.universe === this.universeId)) return
      this.clearGround()
      this.shipGround = id
    }
    this.unstrandHere(planet, null)
    const grow = clamp(1 + alt / 70, 1, 3)
    const R = planet.def.radius
    for (const u of this.units) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      // Yerliler (Gariban, Ağa) yakındaysa ekibin onlarla savaşır: sen gemiden izlerken de.
      let prey: Local | null = null
      let pd = 45
      for (const l of this.locals) {
        if (!l.alive || l.friendly) continue
        const d = this.arc(u.dir, l.home, R)
        if (d < pd) {
          pd = d
          prey = l
        }
      }
      if (prey) {
        if (pd > 2.6) {
          this.slideToward(u.dir, prey.home, Math.min(pd - 2.4, u.spec.speed * dt), R)
          this.toLocal(u.dir, planet, ld)
          this.unitLdir.set(u, ld)
        } else if (u.cool <= 0) {
          u.cool = u.spec.cool ?? 1.1
          u.attack = 0.3
          this.hitLocal(prey, u.spec.dmg, planet, u.dir, 'unit', true)
        }
        u.attack = Math.max(0, u.attack - dt)
      }
      u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05 * grow)
      const b = this.unitBase.get(u) ?? u.root.scale.x
      if (!this.unitBase.has(u)) this.unitBase.set(u, b)
      u.root.scale.setScalar(b * grow)
      vO2.set(0, 1, 0).addScaledVector(u.dir, -u.dir.y)
      if (vO2.lengthSq() < 1e-6) vO2.set(1, 0, 0).addScaledVector(u.dir, -u.dir.x)
      vO2.normalize()
      vO3.crossVectors(u.dir, vO2).normalize()
      if (prey) {
        vO2.copy(prey.home).addScaledVector(u.dir, -prey.home.dot(u.dir))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
        }
      }
      u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
      this.stepRig(u.rig, prey && pd > 2.6 ? u.spec.speed * 0.6 : 0, false, u.attack)
    }
  },

  /** Gemideyken: odaktaki başka ırk üssünün askerleri (ve orada bıraktığın ekibin) yaşar. */
  updateShipGround(this: Game, dt: number) {
    const planet = this.layer === 'ship' ? this.focusPlanet : null
    const c = planet ? this.colonyHere(planet) : null
    if (!planet) {
      if (this.shipGround) this.stashGround()
      return
    }
    const R = planet.def.radius
    vO1.copy(this.pos).sub(planet.pos)
    const alt = vO1.length() - R
    vO1.normalize()
    if (alt > 600) {
      if (this.shipGround) this.stashGround()
      return
    }
    if (!c || this.mine(c)) {
      this.updateOwnGround(planet, alt, dt)
      return
    }
    if (this.shipGround !== c.planetId) {
      if (this.shipGround) this.stashGround()
      this.clearGround()
      this.raiseGarrison(c, planet)
      for (const u of this.units) this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      this.shipGround = c.planetId
      this.unstrandHere(planet, c)
      this.meetRace(c.owner, `${planet.def.name}: gemiden bir üslerini gördün.`)
    }
    this.groundFireCd = Math.max(0, this.groundFireCd - dt)
    const hostile = this.hostileToPlayer(c.owner)
    // Yerde savaşan ekibin (sen gemideyken): kuşatma sürer; savunmacılar ve taretler düşerse ya da çekirdek
    // yıkılırsa üs çöker.
    if (hostile && this.units.some((u) => u.alive && u.assault)) {
      const defs = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId).length
      if (c.hull <= 0 || (defs === 0 && !c.turrets.some((t) => t.alive))) {
        this.surrender(c, planet)
        return
      }
      if (!c.besieged) this.besiege(c.planetId)
    }
    const seen = hostile && alt < 200 && !(this.silent && this.vis < 20)
    const core = this.worldDir(c.dir, planet, vO4)
    const grow = clamp(1 + alt / 70, 1, 3)
    for (const u of this.units) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      const gap = this.arc(u.dir, vO1, R)
      let moving = false
      let face: Vector3 | null = null
      // Irklar arası çıkarma: istilacı ile savunmacı birbirine girer (sen gemideyken de).
      const foe = this.groundFoe(u, R)
      if (foe) {
        const fg = this.arc(u.dir, foe.dir, R)
        const reach = u.spec.reach + foe.spec.radius + u.spec.radius
        if (fg > reach * 0.8) {
          this.slideToward(u.dir, foe.dir, u.spec.speed * dt, R)
          moving = true
        }
        if (fg <= reach && u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          if (u.spec.reach > 6) this.tracers.fire(vO2.copy(u.root.position).addScaledVector(u.dir, 1.4), vO3.copy(foe.root.position).addScaledVector(foe.dir, 1), u.spec.color, 0.14, 0.18)
          this.botHit(foe, u.spec.dmg * (u.invader ? 1 : 1 + 0.15 * (c.level - 1)), planet)
        }
        face = foe.dir
      } else if (u.invader) {
        // Savunmacı kalmadıysa istilacı çekirdeğe yürür ve vurur.
        const cg = this.arc(u.dir, core, R)
        if (cg > CORE_RADIUS + 1.5) {
          this.slideToward(u.dir, core, u.spec.speed * dt, R)
          moving = true
        } else if (u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          c.hull -= u.spec.dmg
          this.surfacePos(core, planet, 2.2, vO2)
          this.sparks.burst(vO2, 0xffb15a, 5, 6, 0.9, core)
        }
        face = core
      }
      if (foe || u.invader) {
        ld.copy(this.toLocal(u.dir, planet, vO3))
        this.unitLdir.set(u, ld)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
        u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
        if (face) {
          vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
          if (vO2.lengthSq() > 1e-8) {
            vO2.normalize()
            vO3.crossVectors(u.dir, vO2).normalize()
            u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
          }
        }
        this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
        continue
      }
      if (u.kind === 'worker' && !(seen && gap < 8)) {
        // İşçi: gemiden bakınca da yataklara gidip kazar, yükünü üsse taşır.
        this.workerTick(u, c, planet, core, dt)
        ld.copy(this.toLocal(u.dir, planet, vO3))
        this.unitLdir.set(u, ld)
        if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
        u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
        continue
      }
      // Muhafız ve diğer kahramanlar üssün dibinde nöbet tutar; askerler çevrede dolaşır.
      const keep = u.kind === 'guard' || isHero(u.kind) ? 8 : 22
      if (seen && gap < 120 && u.kind !== 'worker') {
        face = vO1
        if (u.spec.reach > 6) {
          // Uzak menzilli: gemine ateş eder (seyrek, az hasar).
          // Yerden ateş sınırlı: bütün üs için en çok 0,7 sn'de bir atış (kalabalık üs gemiyi eritmesin).
          if (u.cool <= 0 && this.groundFireCd <= 0 && gap < 70) {
            u.cool = u.spec.cool * 3
            this.groundFireCd = 0.7
            u.attack = 0.35
            vO2.copy(u.root.position).addScaledVector(u.dir, 1.4)
            this.tracers.fire(vO2, this.pos, u.spec.color, 0.14, 0.2)
            if (Math.random() < 0.4) this.hurtPlayer(1.5 * this.tierMul(c.owner))
          }
        } else {
          // Yakın dövüşçü: üssünden çok uzaklaşmadan altına koşar; gemi alçakta ve yanındaysa zıplayıp vurur.
          if (this.arc(u.dir, core, R) < 45 && gap > 2.5) {
            this.slideToward(u.dir, vO1, u.spec.speed * dt, R)
            moving = true
          }
          if (gap < 6 && alt < 10 && u.cool <= 0) {
            u.cool = u.spec.cool * 1.5
            u.attack = 0.4
            this.unitJump.set(u, 0.6)
            this.attackSound(u.rig, u.root.position, 0.9)
            if (u.root.position.distanceTo(this.pos) < 9) {
              this.hurtPlayer(Math.max(1.5, u.spec.dmg * 0.25) * this.tierMul(c.owner))
              this.hitMark = 0.12
            }
          }
        }
      } else {
        // Boşta: üssün çevresinde dolaşır.
        if (!u.goal || u.phase > 10 || this.arc(u.dir, u.goal, R) < 1.2) {
          u.goal ??= new Vector3()
          this.offsetDir(core, Math.random() * Math.PI * 2, 3 + Math.random() * (keep - 3), R, u.goal)
          u.phase = 0
        }
        if (this.arc(u.dir, u.goal, R) > 1.2) {
          this.slideToward(u.dir, u.goal, u.spec.speed * 0.45 * dt, R)
          moving = true
        }
        face = u.goal
      }
      ld.copy(this.toLocal(u.dir, planet, vO3))
      this.unitLdir.set(u, ld)
      const jt = Math.max(0, (this.unitJump.get(u) ?? 0) - dt)
      this.unitJump.set(u, jt)
      const hop = jt > 0 ? Math.sin((1 - jt / 0.6) * Math.PI) * 3.2 : 0
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05 + hop)
      if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
      u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
      if (face) {
        vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
          u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
        }
      }
      this.stepRig(u.rig, moving ? u.spec.speed * 0.6 : 0, hop > 0.2, u.attack)
    }
  },

  onLandColony(this: Game, planet: Planet) {
    const c = this.colonyHere(planet)
    // Gemideyken bu üssün askerleri zaten canlıydı: oldukları yerden devam ederler.
    const live = Boolean(c && !this.mine(c) && this.shipGround === planet.def.id)
    this.shipGround = null
    if (!live) this.clearGround()
    else {
      // Gemiden görünürken irileşmişlerdi: yerde gerçek boylarına döner.
      for (const u of this.units) {
        const b = this.unitBase.get(u)
        if (b) u.root.scale.setScalar(b)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05)
        if (u.assault) {
          // Yerde savaşan ekibin yeniden senin ekibin.
          u.assault = false
          u.invader = false
          u.squad = true
          u.colonyId = ''
        }
      }
    }
    if (!c) return
    c.state = 'idle'
    c.queue = []
    c.attacker = null
    c.countdown = Math.max(c.countdown, 12)
    c.besieged = false
    if (this.raid && this.raid.planetId === c.planetId && this.mine(c)) {
      // Baskına yetiştin: gemileri yolda; varınca askerleri dalga olarak iner.
      const by = this.raid.by
      const s = this.sortieById(this.raid.sid)
      this.raid = null
      if (s) this.toast(`Yetiştin! ${factionName(by)} gemileri yolda (${s.troops} asker, ~${this.sortieEta(s)} sn). Taretlerini hazırla.`)
      else this.toast(`Yetiştin! ${factionName(by)} saldırısı başlıyor; savun.`)
    }
    if (!this.mine(c)) {
      // Düşman üssü tüm birlikleriyle hazır bekler (gemideyken gördüklerin aynı yerlerinde).
      const n = live ? this.units.filter((u) => u.alive && u.colonyId === c.planetId).length : this.raiseGarrison(c, planet)
      this.toast(`${planet.def.name}: ${factionName(c.owner)} üssü — ${n} savunmacı. Hepsini ve taretleri düşürürsen (ya da çekirdeği yıkarsan) üs çöker; sonra B ile kendi üssünü kurarsın.`)
    }
    else if (c.kind === 'colony' && c.founded) this.toast(`${planet.def.name}: koloniye döndün. Nüfus ${Math.floor(c.pop)}.`)
    else this.toast(`${planet.def.name}: üssündesin. Sonraki dalga ${Math.ceil(c.countdown)} sn.`)
  },

  onBoardColony(this: Game) {
    const c = this.colonyHere()
    const had = this.units.some((u) => u.invader && !u.fallen && !u.chaser)
    // Başka ırkın üssünde: askerleri yerlerinde kalır, gemideyken de yaşarlar (konumları gezegene sabitlenir).
    const keep = c && !this.mine(c) ? this.units.filter((u) => u.alive && ((!u.invader && !u.squad && !u.fallen && u.colonyId === c.planetId) || u.assault)) : []
    const planet = this.footPlanet
    if (keep.length && planet && c) {
      for (const u of this.units) {
        if (keep.includes(u)) continue
        this.flash.forget(u.root)
        this.mapRoot.remove(u.root)
        this.disposeMats(u.root)
      }
      this.units = keep
      for (const u of keep) this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      this.shipGround = c.planetId
    } else this.clearGround()
    if (c && (c.state === 'wave' || had)) {
      c.state = 'idle'
      c.queue = []
      c.attacker = null
      c.countdown = this.mine(c) ? 18 : BOT_WAVE_GAP
      if (this.mine(c)) this.toast('Dalga yarıda kaldı. Üs seni bekliyor.')
    }
  },

  /** Dar (dikey telefon) ekranda istem tek satırda kalsın: yalnız ilk iki eylem. */
  footPrompt(this: Game): string {
    const text = this.footPromptFull()
    return this.camera.aspect < 1 ? text.split(' · ').slice(0, 2).join(' · ') : text
  },

  /** Jüpiter anıtına yakınlık (yürürken; üs kurma yasağı için). */
  nearMonument(this: Game, planet: Planet, reach: number) {
    if (planet.def.id !== 'jupiter') return false
    const up0 = planet.village?.userData.monument as Vector3 | undefined
    if (!up0) return false
    const at = this.worldDir(up0, planet, vO7).multiplyScalar(planet.def.radius).add(planet.pos)
    return at.distanceTo(this.pos) < reach
  },

  nearMemorial(this: Game): boolean {
    const planet = this.footPlanet
    if (!planet || planet.def.id !== 'jupiter' || this.layer !== 'foot') return false
    const up0 = planet.village?.userData.monument as Vector3 | undefined
    if (!up0) return false
    const at = this.worldDir(up0, planet, vO7).multiplyScalar(planet.def.radius).add(planet.pos)
    return at.distanceTo(this.pos) < 16
  },

  playMemorial(this: Game) {
    if (this.memorialPlaying || !this.nearMemorial()) return false
    this.memorialPlaying = true
    this.toast('▶ Anıt kaydı çalıyor…')
    this.audio.playClip('anit-kayit', () => {
      this.memorialPlaying = false
      this.toast('■ Kayıt bitti. İstersen yeniden oynat (E).')
    })
    return true
  },

  footPromptFull(this: Game): string {
    const planet = this.footPlanet
    if (!planet) return ''
    if (this.nearMemorial()) return this.memorialPlaying ? '▶ Anıt kaydı çalıyor…' : 'E — kaseti oynat (anıt kaydı)'
    const dep = this.nearDeposit(planet)
    if (dep) return `F / Yumruk — kaz: ${dep.kind === 'ore' ? 'maden' : 'kristal'} yatağı (${dep.left} vuruş kaldı)`
    if (this.nearParkedShip() && this.shipReady()) {
      const price = this.tutorialAt('upgrade') ? this.cheapestUpgrade() : null
      if (price !== null && this.canUpgrade()) return 'U — gemiye parça tak · L — bin'
      if (price !== null) return `Gemi · sonraki parça: ${this.costText(price)} · L — bin`
    }
    const nearShip = this.pos.distanceTo(this.parkedShip) < 14 && this.shipReady()
    const tail = nearShip ? `L — bin · ${planet.def.name}` : `${planet.def.name} · Boşluk zıpla · F yumruk`
    const c = this.colonyHere(planet)
    if (!c) {
      if (planet.def.landable === false || planet.def.heat) return tail
      const main = Boolean(planet.def.home && this.isHome())
      return `B — ${main ? 'üs kur' : 'karakol kur'} (${main ? BASE_COST_HOME : OUTPOST_COST}) · ${tail}`
    }
    if (!this.mine(c)) return `${factionName(c.owner)} üssü — çekirdeğe vur (F) · ${tail}`
    const near = this.coreDistance(c, planet) <= this.coreReach(c)
    if (near) {
      const act = c.hull < c.hullMax * 0.999 ? `onar (${REPAIR_COST})` : c.level < MAX_LEVEL ? `yükselt (${this.costText(this.colonyUpCost(c.level + 1))})` : 'üs tam'
      const crew = this.units.some((u) => u.alive && u.squad)
      const bits = [this.tutorialAt('fortify') ? `B — ${act}` : '', this.tutorialAt('squad') ? `K — ${crew ? 'ekibi bırak' : 'ekip topla'}` : '', this.tutorialAt('fortify') ? `T — taret (${TURRET_COST} · ⛏ 2)` : '', tail]
      return bits.filter(Boolean).join(' · ')
    }
    return this.tutorialAt('fortify') ? `T — taret (${TURRET_COST} · ⛏ 2) · ${tail}` : tail
  },

  paintBase(this: Game) {
    const hud = must<HTMLElement>('base-hud')
    const planet = this.footPlanet
    const c = this.layer === 'foot' ? this.colonyHere(planet) : null
    hud.classList.toggle('hidden', !c)
    document.body.classList.toggle('base-on', Boolean(c))
    this.domSet('colony-flag', `Koloni ${this.colonyCount()}`)
    must<HTMLElement>('colony-flag').classList.toggle('hidden', this.colonyCount() === 0)
    this.domSet('res-chip', `⛏ ${this.ore} · ◆ ${this.crystal}`)
    must<HTMLElement>('silent-flag').classList.toggle('hidden', !(this.silent && this.layer === 'ship'))
    const raidEl = must<HTMLElement>('raid-flag')
    raidEl.classList.toggle('hidden', !this.raid)
    if (this.raid) this.domSet('raid-flag', `⚠ ${this.colonies[this.raid.planetId]?.planetName ?? ''} ${this.raid.t > 0 ? `· düşman ${Math.ceil(this.raid.t)} sn uzakta` : '· çatışma sürüyor'}`)
    const crew = this.squadSize()
    this.domSet('squad-flag', `Ekip ${crew}`)
    must<HTMLElement>('squad-flag').classList.toggle('hidden', crew === 0)
    const own = c && this.mine(c) && planet && this.coreDistance(c, planet) <= this.coreReach(c) * 2
    document.body.classList.toggle('squad-ready', Boolean(own))
    document.body.classList.toggle('order-ready', this.layer === 'foot' && Boolean((c && this.mine(c)) || crew > 0))
    const sk = skillOf(this.originId)
    const skBtn = document.querySelector<HTMLButtonElement>('#touch-buttons button[data-act="skill"]')
    const skTxt = this.skillCd > 0 ? `${Math.ceil(this.skillCd)} sn` : sk.name
    if (skBtn && skBtn.textContent !== skTxt) skBtn.textContent = skTxt
    this.domSet('skill-chip', this.layer === 'foot' ? (this.skillCd > 0 ? `G · ${sk.name} ${Math.ceil(this.skillCd)} sn` : `G · ${sk.name} hazır`) : '')
    must<HTMLElement>('skill-chip').classList.toggle('hidden', this.layer !== 'foot')
    if (!c) return
    let title: string
    if (!this.mine(c)) title = `${factionName(c.owner)} üssü · sv ${c.level} · düşman`
    else if (c.kind === 'main') title = `Ana üs · sv ${c.level} · rekor dalga ${this.save.bestWave}`
    else title = c.founded ? `Koloni · sv ${c.level}` : `Karakol · kuşatma ${Math.min(c.wave, SIEGE_WAVES)}/${SIEGE_WAVES}`
    this.domSet('base-title', title)
    must<HTMLElement>('base-core-fill').style.width = `${clamp(c.hull / c.hullMax, 0, 1) * 100}%`
    const left = c.queue.length + this.units.filter((u) => u.alive && u.invader).length
    const cap = this.capOf(c)
    let line: string
    if (c.state === 'wave') line = `Dalga ${c.wave + 1} · ${c.attacker ? factionName(c.attacker) : ''} · kalan ${left}`
    else if (this.mine(c)) line = `Sıradaki dalga ${Math.max(0, Math.ceil(c.countdown))} sn`
    else {
      const def = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId).length
      const tur = c.turrets.filter((t) => t.alive).length
      const core = Math.max(0, Math.round((c.hull / c.hullMax) * 100))
      line = c.besieged ? `Kuşatma · savunmacı ${def} · taret ${tur} · çekirdek %${core}` : `Savunmacı ${def} · taret ${tur} · çekirdek %${core} — hepsi düşerse ya da çekirdek yıkılırsa üs çöker`
    }
    if (!this.mine(c)) {
      this.domSet('base-line', line)
      return
    }
    const store = this.mine(c) && c.level < MAX_LEVEL && c === this.homeColony() ? ` · Ganimet deposu ${Math.floor(c.store ?? 0)}/${UPGRADE_COST[c.level + 1]}` : ''
    const d = Game.districtOf(c.level)
    const houses = d.filter((b) => b.kind === 'ev').length
    const extra = [c.level >= 2 ? 'Kışla +2 ekip' : '', c.level >= 3 ? 'Atölye −%15 parça' : '', c.level >= 4 ? 'Gözcü +%25 menzil' : ''].filter(Boolean).join(' · ')
    const mul = this.planetCapMul(c.planetId, c.universe)
    const sizeWord = mul >= 1.3 ? 'büyük gezegen' : mul <= 0.85 ? 'küçük gezegen' : 'orta gezegen'
    this.domSet('base-line', `${line} · Nüfus ${Math.floor(c.pop)}/${cap} (${sizeWord}, sv${c.level})${c.pop >= cap ? ' · dolu' : ''} · Taret ${c.turrets.length}/${turretSlots(c.level)}${store} · ${houses} ev${extra ? ' · ' + extra : ''}`)
  },

  /* ---------- Botlar: diğer türlerin üsleri ---------- */

  botColony(this: Game, planet: { def: PlanetDef }, owner: OriginId, level: number, rnd: () => number, uid: UniId = this.universeId) {
    const R = planet.def.radius
    const dir = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
    if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0)
    dir.normalize()
    const c = this.newColony(planet, owner, false, level, dir, uid)
    c.founded = true
    c.countdown = BOT_WAVE_GAP * (0.5 + rnd())
    c.pop = settlerCap(level, 0) * 0.75
    const count = Math.min(turretSlots(level), level + 1)
    for (let i = 0; i < count; i++) {
      const d = this.offsetDir(dir, (i / count) * Math.PI * 2 + rnd(), 8 + rnd() * 4, R, new Vector3())
      const lvl = Math.max(1, Math.min(TURRET_MAX_LVL, Math.ceil(level / 2)))
      c.turrets.push({ dir: d, root: new Group(), head: new Group(), cool: rnd(), hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind: i % 2 === 1 ? 'hava' : 'kara', lvl })
    }
    this.colonies[planet.def.id] = c
    return c
  },

  seedBotColonies(this: Game) {
    const uid = this.universeId
    if (this.botSeeded.has(uid)) return
    this.botSeeded.add(uid)
    // Ev sistemleri dünya kurulurken tohumlanır (seedWorld); oyuncunun ev sisteminde başta bot yok.
    if (ORIGINS.some((o) => homeSystem(o.id) === uid)) return
    const rnd = makeRng(hashSeed(`bots:${uid}`))
    const others = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId)
    const homeOwner = ORIGINS.find((o) => homeSystem(o.id) === uid && o.id !== this.originId)
    const homePlanet = this.planets.find((p) => p.def.home)
    if (homeOwner && homePlanet && !this.colonies[homePlanet.def.id]) this.botColony(homePlanet, homeOwner.id, 3, rnd)
    const free = () => this.planets.filter((p) => p.def.landable !== false && !p.def.heat && !p.def.home && !this.colonies[p.def.id])
    const count = Math.floor(rnd() * 3)
    for (let i = 0; i < count; i++) {
      const pool = free()
      if (!pool.length) break
      const planet = pool[Math.floor(rnd() * pool.length)]
      this.botColony(planet, others[Math.floor(rnd() * others.length)], 1 + Math.floor(rnd() * 2), rnd)
    }
  },

  /* ---------- Dünya: türler, ev sistemleri, bot genişlemesi ---------- */

  /** Her tür kendi ev sisteminde, ev gezegeninde karakolla başlar. Oyuncunun sistemi oyuncunun. */
  seedWorld(this: Game) {
    for (const o of ORIGINS) {
      const uid = homeSystem(o.id)
      this.botSeeded.add(uid)
      if (o.id === this.originId) continue
      const def = UNIVERSES[uid].planets.find((d) => d.home)
      if (!def || this.colonies[def.id]) continue
      const rnd = makeRng(hashSeed(`world:${uid}`))
      const t = WAR[o.id].tier
      const c = this.botColony({ def }, o.id, t === 'kadim' ? 4 : t === 'gelişmiş' ? 3 : BOT_START_LEVEL, rnd, uid)
      c.countdown = BOT_WAVE_GAP
      c.pop = this.capOf(c)
    }
  },

  seedRival(this: Game) {
    const home = homeSystem(this.originId)
    const links = UNIVERSES[home].holes.filter((h) => h.kind === 'worm' && h.to).map((h) => h.to as UniId)
    const kin = (id: OriginId) => (this.originId === 'tombis' && id === 'kepler452') || (this.originId === 'kepler452' && id === 'tombis')
    const others = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId)
    const pool = others.filter((id) => !kin(id))
    const rival = pool.find((id) => links.includes(homeSystem(id))) ?? pool[0]
    this.rival = rival
    for (const id of others) {
      const r = this.relOf(id)
      r.rel = id === rival ? -40 : Math.max(r.rel, 12)
    }
    const homeDef = UNIVERSES[home].planets.find((d) => d.home)
    const far = (d: PlanetDef) => (homeDef ? Math.hypot(d.x - homeDef.x, d.y - homeDef.y, d.z - homeDef.z) : 0)
    const spots = UNIVERSES[home].planets
      .filter((d) => d.landable !== false && !d.heat && !d.home && !this.colonies[d.id] && d.radius >= 30 && !d.village)
      .sort((a, b) => far(b) - far(a))
    const def = spots[0]
    if (!def || !rival) return
    const c = this.botColony({ def }, rival, 1, makeRng(hashSeed(`rival:${home}`)), home)
    c.pop = 4
    c.ships = 1
    c.tutorialPost = true
    c.countdown = BOT_WAVE_GAP
    this.cleared.add(def.id)
    this.nativesLeft.set(def.id, 0)
    // Rakibin yurdunda, ana üssünden uzak küçük sınır karakolu: solucan deliğinden sonraki ilk işgal (ana üs sonra).
    const rh = homeSystem(rival)
    const rHome = UNIVERSES[rh].planets.find((d) => d.home)
    const rFar = (d: PlanetDef) => (rHome ? Math.hypot(d.x - rHome.x, d.y - rHome.y, d.z - rHome.z) : 0)
    const bSpot = UNIVERSES[rh].planets
      .filter((d) => d.landable !== false && !d.heat && !d.home && !this.colonies[d.id] && d.radius >= 24 && !d.village)
      .sort((a, b) => rFar(b) - rFar(a))[0]
    if (!bSpot) return
    const b = this.botColony({ def: bSpot }, rival, 1, makeRng(hashSeed(`border:${rh}`)), rh)
    b.pop = 4
    b.ships = 1
    b.tutorialPost = true
    b.borderPost = true
    b.countdown = BOT_WAVE_GAP
    this.cleared.add(bSpot.id)
    this.nativesLeft.set(bSpot.id, 0)
  },

  /** Oyuncunun ev gezegeninde başlangıç karakolu (sv 1, bir taret). */
  foundStartOutpost(this: Game, planet: Planet, towardWorld: Vector3) {
    const R = planet.def.radius
    const local = this.toLocal(towardWorld, planet, new Vector3())
    const c = this.newColony(planet, this.originId, true, 1, local)
    c.countdown = 90
    c.store = 0
    this.colonies[planet.def.id] = c
    this.attachColony(c, planet)
    this.addTurret(c, planet, this.offsetDir(local, 0.8, 7, R, new Vector3()))
    this.cleared.add(planet.def.id)
  },

  homeColony(this: Game) {
    const list = Object.values(this.colonies).filter((c) => this.mine(c))
    return list.find((c) => c.kind === 'main') ?? list[0] ?? null
  },

  planetOf(this: Game, c: Colony) {
    if (c.universe !== this.universeId) return null
    return this.planets.find((p) => p.def.id === c.planetId) ?? null
  },

  spawnHomePatrols(this: Game, n: number) {
    const home = this.planets.find((p) => p.def.home)
    const at = home ? home.pos : new Vector3()
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.6
      const r = (home ? home.def.radius : 40) + 110 + Math.random() * 70
      const pos = new Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 30, Math.sin(a) * r).add(at)
      const fleet = this.spawnFleet(1, 0, pos, 'patrol')
      fleet.small = true
      if (home) {
        fleet.around = home
        fleet.offset = pos.clone().sub(home.pos)
      }
    }
  },

  /** Ev sisteminde eğitim gemileri 3-5 arasında tutulur. */
  keepHomePatrols(this: Game, dt: number) {
    // Eğitimden sonra gökyüzünde yalnız gerçek ırkların gemileri olur: ev sisteminde eğitim gemisi yeniden doğmaz,
    // kalanlar çekip gider.
    if (this.tutorialAt('aa')) {
      if (this.testGates !== false) for (const f of this.fleets) if (f.small && f.state !== 'leave' && !this.enemies.some((e) => e.alive)) f.state = 'leave'
      return
    }
    if (!this.isHome() || this.layer !== 'ship') return
    this.homePatrolT -= dt
    const live = this.fleets.filter((f) => f.small).length + this.enemies.filter((e) => e.alive && e.small).length
    this.homePatrols = this.fleets.filter((f) => f.small).length
    if (live >= 1 || this.homePatrolT > 0) return
    this.homePatrolT = 90
    this.spawnHomePatrols(1)
    this.homePatrols++
  },

  nativesLeftOf(this: Game, planet: { def: PlanetDef }) {
    const id = planet.def.id
    if (this.cleared.has(id)) return 0
    const n = this.nativesLeft.get(id)
    if (n !== undefined) return n
    // Kalabalık yerliler: gezegen büyüdükçe daha çok (6–10); hepsi yenilince karakol hemen kurulur.
    const base = clamp(6 + Math.floor(planet.def.radius / 80), 6, 10)
    this.nativesLeft.set(id, base)
    return base
  },

  /** Gemiden yerli kampına ateş: görünen yerli figürü vurulursa bir yerli eksilir. */
  /** Gemiden ateş: odak gezegendeki yerlilere ve üs askerlerine isabet (kalıcı yerliler gemiden de vurulur). */
  hitNatives(this: Game, shot: Shot) {
    if (this.layer !== 'ship') return false
    const planet = this.focusPlanet
    if (!planet || planet.pos.distanceTo(shot.pos) > planet.def.radius + 60) return false
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      const k = local.root.scale.x / Math.max(0.01, local.base)
      vO1.copy(local.root.position).addScaledVector(local.home, 1.1 * k)
      if (distPointSeg(vO1, shot.prev, shot.pos) > 1.4 * k + (shot.kind === 'rocket' ? 1.5 : 0)) continue
      this.hitMark = 0.18
      this.hitLocal(local, shot.dmg, planet, local.home, 'player')
      if (shot.kind === 'rocket' || shot.kind === 'plasma') this.groundBlast(shot, planet)
      return true
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      const k = u.root.scale.x / Math.max(0.01, this.unitBase.get(u) ?? u.root.scale.x)
      vO1.copy(u.root.position).addScaledVector(u.dir, 1.1 * k)
      if (distPointSeg(vO1, shot.prev, shot.pos) > 1.4 * k + (shot.kind === 'rocket' ? 1.5 : 0)) continue
      this.hitMark = 0.18
      this.hitUnit(u, shot.dmg, u.dir, planet, false, 'player')
      this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      if (shot.kind === 'rocket' || shot.kind === 'plasma') this.groundBlast(shot, planet)
      return true
    }
    return false
  },

  /** Merminin içine girdiği gezegen (yüzeyin hemen altı). */
  shotPlanet(this: Game, shot: Shot) {
    for (const p of this.planets) {
      if (p.def.heat) continue
      const d = p.pos.distanceTo(shot.pos)
      if (d < p.def.radius + 0.4 && d > p.def.radius * 0.5) return p
    }
    return null
  },

  /** Yere isabet: füze/plazma büyük patlar, yer alev alır (birkaç saniye yanar); çevredekilere sıçrama hasarı. */
  groundBlast(this: Game, shot: Shot, planet: Planet) {
    const up = vO2.copy(shot.pos).sub(planet.pos).normalize().clone()
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 0.3)
    const big = shot.kind === 'rocket' || shot.kind === 'plasma'
    if (!big) {
      this.fx.flash(at, 0xffd090, 1.6, 0.18)
      this.fx.puff(at, 0x6a6058, 3, 0.8, 0.8, up)
      return
    }
    const col = shot.kind === 'plasma' ? 0x6affb0 : 0xff7a3a
    // Yer patlaması: ışık, ateş topu, yükselen koyu duman (iri moloz yok: yakından kutu gibi görünüyordu).
    this.fx.flash(at, 0xfff0d0, 7, 0.22)
    this.fx.flash(vO6.copy(at).addScaledVector(up, 1.5), shot.kind === 'plasma' ? 0x9affd0 : 0xffb060, 10, 0.45)
    this.fx.puff(at, col, 7, 1.6, 0.6, up, true)
    this.fx.puff(vO6.copy(at).addScaledVector(up, 1), 0x2a2622, 6, 1.8, 1.8, up)
    this.fx.wave(at, shot.kind === 'plasma' ? 0x9affd0 : 0xffb070, 9, 0.5)
    this.audio.boom()
    this.trauma = Math.min(0.6, this.trauma + 0.08)
    const rocket = shot.kind === 'rocket' && shot.friendly
    // Yanıcı başlık: alev 2 sn boyunca çevresindeki askerleri hafifçe yakar.
    const burn = rocket && this.rocketBurn > 0 ? shot.dmg * 0.07 * this.rocketBurn : 0
    this.fires.push({ planet, ldir: this.toLocal(up, planet, new Vector3()), t: 0, life: (burn ? 3.6 : 3.2) + Math.random(), plasma: shot.kind === 'plasma', tick: 0, burn, burnTick: 0.5 })
    // Sıçrama: 6 birim (geniş başlıkla daha geniş) içindeki yerliler ve düşman askerleri.
    if (planet !== this.focusPlanet) return
    const r = 6 * (rocket ? this.rocketBlast : 1)
    if (r > 6) this.fx.wave(at, 0xffd090, r * 1.4, 0.45)
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      const d = local.root.position.distanceTo(at)
      if (d < r) this.hitLocal(local, shot.dmg * 0.6 * (1 - (d / r) * 0.75), planet, up, 'player')
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      const d = u.root.position.distanceTo(at)
      if (d < r) {
        this.hitUnit(u, shot.dmg * 0.6 * (1 - (d / r) * 0.75), up, planet, false, 'player')
        if (u.alive && this.layer === 'ship') this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      }
    }
  },

  updateFires(this: Game, dt: number) {
    for (const f of this.fires) {
      f.t += dt
      if (f.burn && f.t <= BURN_TIME + 0.05 && (this.mode === 'map' || this.mode === 'combat')) {
        f.burnTick = (f.burnTick ?? 0.5) - dt
        if (f.burnTick <= 0) {
          f.burnTick = 0.5
          this.fireBurn(f.planet, this.worldDir(f.ldir, f.planet, new Vector3()), f.burn * 0.5)
        }
      }
      f.tick -= dt
      if (f.tick > 0) continue
      f.tick = 0.09
      const up = this.worldDir(f.ldir, f.planet, vO3)
      const at = vO4.copy(f.planet.pos).addScaledVector(up, f.planet.def.radius + 0.6)
      const k = 1 - f.t / f.life
      this.fx.puff(at, f.plasma ? 0x6affb0 : Math.random() < 0.5 ? 0xff8a2a : 0xffc040, 2, 1.1 * k + 0.3, 0.45, up, true)
      if (Math.random() < 0.5) this.fx.flash(at, f.plasma ? 0x9affd0 : 0xffa040, 2.2 * k + 0.5, 0.12)
      if (Math.random() < 0.35) this.fx.puff(vO5.copy(at).addScaledVector(up, 1.2), 0x2a2622, 1, 1.4, 1.6, up)
    }
    this.fires = this.fires.filter((f) => f.t < f.life)
  },

  /** Yanıcı alev: 5 birim içindeki düşman askerleri ve yerliler hafifçe yanar (sen ve dostların yanmaz). */
  fireBurn(this: Game, planet: Planet, up: Vector3, dmg: number) {
    if (planet !== this.focusPlanet && planet !== this.footPlanet) return
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 0.3)
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      if (local.root.position.distanceTo(at) < 5) this.hitLocal(local, dmg, planet, up, 'player', true)
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      if (u.root.position.distanceTo(at) < 5) this.hitUnit(u, dmg, up, planet, false, 'player')
    }
  },

  updateBaseBurns(this: Game, dt: number) {
    if (!this.baseBurns.length) return
    for (const b of this.baseBurns) {
      b.t -= dt
      b.tick -= dt
      if (Math.random() < dt * 10) this.fx.puff(b.spot.pos, Math.random() < 0.5 ? 0xff8a2a : 0xffc040, 1, 1.1, 0.5, b.spot.up, true)
      if (b.tick > 0) continue
      b.tick = 0.5
      const c = b.spot.c
      if (!this.colonies[c.planetId]) {
        b.t = 0
        continue
      }
      const dmg = b.dps * 0.5
      const tur = b.spot.t
      if (tur) {
        if (!tur.alive) {
          b.t = 0
          continue
        }
        tur.hull -= dmg
        this.floatDamage(b.spot.pos, Math.max(1, Math.round(dmg)))
        if (tur.hull <= 0) {
          this.destroyTurret(c, tur, b.spot.planet)
          this.fx.explosion(b.spot.pos, 0xff8a3a, 1.5, b.spot.up)
          b.t = 0
        }
      } else {
        // Yanma da yörünge tabanının (%30) altına indiremez.
        const real = dmg * coreArmor(c.level) * 0.5
        if (c.hull - real <= c.hullMax * 0.3) {
          b.t = 0
          continue
        }
        this.damageOutpost(c, b.spot.planet, dmg * 0.5, b.spot.pos, b.spot.up)
      }
    }
    this.baseBurns = this.baseBurns.filter((b) => b.t > 0)
  },

  igniteBase(this: Game, spot: { c: Colony; planet: Planet; pos: Vector3; up: Vector3; t?: Turret }, shot: Shot) {
    if (shot.kind !== 'rocket' || this.rocketBurn <= 0) return
    const dps = shot.dmg * 0.07 * this.rocketBurn
    const old = this.baseBurns.find((b) => b.spot.c === spot.c && b.spot.t === spot.t)
    if (old) {
      old.t = BURN_TIME
      old.dps = Math.max(old.dps, dps)
    } else this.baseBurns.push({ spot, t: BURN_TIME, dps, tick: 0.5 })
  },

  hitOutpost(this: Game, shot: Shot) {
    if (this.layer !== 'ship') return false
    for (const spot of this.turretSpots) {
      if (!spot.t.alive || !this.colonies[spot.c.planetId]) continue
      if (distPointSeg(spot.pos, shot.prev, shot.pos) < 2.8) {
        if (!this.breakPeace(spot.c.owner)) return true
        this.baseFocus = { id: spot.c.planetId, t: 14 }
        spot.t.hull -= shot.dmg
        this.floatDamage(spot.pos, Math.max(1, Math.round(shot.dmg)))
        if (spot.t.hull > 0) this.igniteBase(spot, shot)
        this.hitMark = 0.18
        this.sparks.burst(spot.pos, 0xffb15a, 8, 7, 0.9, spot.up)
        if (spot.t.hull <= 0) {
          this.destroyTurret(spot.c, spot.t, spot.planet)
          this.fx.explosion(spot.pos, 0xff8a3a, 1.5, spot.up)
          this.feed('◈', `${spot.t.kind === 'hava' ? 'Hava savunma' : 'Kara'} tareti yörüngeden düşürüldü`, 'good')
          if (spot.t.kind === 'hava') this.questEvent('aaDown')
        }
        return true
      }
    }
    for (const spot of this.coreSpots) {
      if (!this.colonies[spot.c.planetId]) continue
      if (distPointSeg(spot.pos, shot.prev, shot.pos) < 4.6) {
        if (!this.breakPeace(spot.c.owner)) return true
        this.baseFocus = { id: spot.c.planetId, t: 14 }
        this.callDefense(spot.c, this.playerThreat())
        // Yörüngeden bombardıman çekirdeği en fazla %30'a kadar indirir: üssü almak için inmek gerekir.
        const floor = spot.c.hullMax * 0.3
        const real = shot.dmg * coreArmor(spot.c.level) * 0.5
        if (spot.c.hull - real <= floor) {
          spot.c.hull = Math.min(spot.c.hull, floor)
          this.sparks.burst(spot.pos, 0x9adfff, 6, 5, 0.6, spot.up)
          if (this.coreFloorT <= 0) {
            this.coreFloorT = 8
            this.toast('Çekirdeğin kalkanı tuttu: yörüngeden ancak bu kadar zayıflar. Ele geçirmek için in ve ekibinle saldır.')
          }
          this.paintCoreBar(spot.c)
          return true
        }
        this.damageOutpost(spot.c, spot.planet, shot.dmg * 0.5, spot.pos, spot.up)
        if (this.colonies[spot.c.planetId]) this.igniteBase({ c: spot.c, planet: spot.planet, pos: spot.pos, up: spot.up }, shot)
        return true
      }
    }
    return false
  },

  damageOutpost(this: Game, c: Colony, planet: Planet, dmg: number, at: Vector3, up: Vector3) {
    const real = dmg * coreArmor(c.level)
    c.hull -= real
    this.floatDamage(at, Math.max(1, Math.round(real)))
    this.hitMark = 0.18
    this.paintCoreBar(c)
    if (c.hull > 0) return
    vO2.copy(at).addScaledVector(up, 10)
    this.spawnBoom(at, 2.4, 0xffa060)
    this.audio.boom()
    this.dropLoot(vO2, 30 + c.level * 25, 6)
    this.baseLost(c, planet, null)
  },

  /** Hava savunma tareti: menzildeki hedefe (oyuncu gemisi ya da düşman filo) ateş eder. */
  aaRange(this: Game, t: Turret) {
    return AA_RANGE * (1 + 0.2 * ((t.lvl ?? 1) - 1))
  },

  /** Kendi hava savunman: gezegene yaklaşan düşman filolarını vurur (filoyu küçültür, sonunda düşürür). */
  updateOwnAA(this: Game, dt: number) {
    for (const c of Object.values(this.colonies)) {
      if (!c || c.universe !== this.universeId || !this.mine(c)) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      for (const t of c.turrets) {
        // Kara taretleri de alçaktan geçen düşman gemilerine ateş eder (sen gemideyken de): menzili kısa, vuruşu hafif.
        if (!t.alive) continue
        const ground = t.kind !== 'hava'
        t.cool = Math.max(0, t.cool - dt)
        if (t.cool > 0) continue
        const up = this.worldDir(t.dir, planet, vO1)
        const pos = this.surfacePos(up, planet, 2.6, vO2)
        const range = ground ? 150 : this.aaRange(t)
        let target: Fleet | null = null
        let bd = range
        for (const f of this.fleets) {
          if (f.drone || (!f.bomber && (!f.faction || !this.hostileToPlayer(f.faction) || f.state === 'leave'))) continue
          if (ground && f.pos.distanceTo(planet.pos) - planet.def.radius > 120) continue
          const d = f.pos.distanceTo(pos)
          if (d < bd) {
            bd = d
            target = f
          }
        }
        // Tepende dönüp seni tarayan gemiler de hedef (en yakını vurulur).
        const st = this.strafe
        let sTarget: NonNullable<Game['strafe']>['ships'][number] | null = null
        if (st && st.planet === planet && this.hostileToPlayer(st.owner)) {
          for (const sh of st.ships) {
            const d = sh.root.position.distanceTo(pos)
            if (d < bd) {
              bd = d
              sTarget = sh
            }
          }
        }
        if (sTarget && st) {
          const lvl = t.lvl ?? 1
          t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
          this.tracers.fire(pos, sTarget.root.position, 0x6af0ff, 0.25, 0.2)
          this.fx.flash(sTarget.root.position, 0x6af0ff, 2.2, 0.18)
          if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
          const hp = ((sTarget.root.userData.aa as number | undefined) ?? 0) + (ground ? 6 : 10) * turretLvlMul(lvl)
          sTarget.root.userData.aa = hp
          if (hp >= 40) {
            const at = sTarget.root.position.clone()
            this.fx.explosion(at, 0xff8a3a, 1.4)
            this.audio.boom()
            sTarget.root.removeFromParent()
            this.disposeMats(sTarget.root)
            st.ships.splice(st.ships.indexOf(sTarget), 1)
            // Mürettebatı (payı kadar) yere düşer.
            const share = st.crew ? Math.round(st.crew / (st.ships.length + 1)) : 2
            if (st.crew) st.crew = Math.max(0, st.crew - share)
            this.crewFall(at, st.owner, Math.max(1, share))
            this.feed('◈', `Hava savunman tependeki ${factionName(st.owner)} gemisini düşürdü`, 'good')
            if (!st.ships.length) this.strafe = null
          }
          continue
        }
        // Seninle it dalaşına girmiş (peşindeki) gemiler de hedef: üssünün üstüne çekersen taretler onları vurur.
        let eTarget: Enemy | null = null
        if (this.enemies.length && (!this.combatFaction || this.hostileToPlayer(this.combatFaction))) {
          for (const e of this.enemies) {
            if (!e.alive) continue
            if (ground && e.pos.distanceTo(planet.pos) - planet.def.radius > 120) continue
            const d = e.pos.distanceTo(pos)
            if (d < bd) {
              bd = d
              eTarget = e
            }
          }
        }
        if (eTarget) {
          const lvl = t.lvl ?? 1
          t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
          this.tracers.fire(pos, eTarget.pos, ground ? 0xffc36a : 0x6af0ff, 0.25, 0.2)
          this.fx.flash(eTarget.pos, 0x6af0ff, 2.2, 0.18)
          if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
          this.hurtEnemy(eTarget, (ground ? 9 : 16) * turretLvlMul(lvl))
          continue
        }
        if (!target) continue
        const lvl = t.lvl ?? 1
        t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
        this.tracers.fire(pos, target.pos, ground ? 0xffc36a : 0x6af0ff, 0.25, 0.2)
        this.fx.flash(target.pos, 0x6af0ff, 2.2, 0.18)
        if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
        const hp = ((target.root.userData.aa as number | undefined) ?? 0) + (ground ? 6 : 10) * turretLvlMul(lvl)
        target.root.userData.aa = hp
        if (hp >= 45) {
          target.root.userData.aa = 0
          target.count--
          this.fx.explosion(target.pos, 0xff8a3a, 1.4)
          if (target.faction) this.crewFall(target.pos, target.faction, 2)
          this.feed('◈', `Hava savunman bir ${target.faction ? factionName(target.faction) : 'düşman'} gemisini düşürdü`, 'good')
          if (target.count <= 0) {
            this.removeFleet(target)
            this.questEvent('aaKill')
          }
        }
      }
    }
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    rescueStranded(planet: Planet): void;
    buildEscorts(): void;
    clearEscorts(): void;
    escortBaseSpot(dt: number): {
        pos: Vector3;
        up: Vector3;
    } | null;
    setEscortOrder(o: 'takip' | 'saldir' | 'koru'): void;
    updateEscorts(dt: number): void;
    raiseGarrison(c: Colony, planet: Planet): number;
    groundFoe(u: Unit, R: number): Unit | null;
    botHit(u: Unit, dmg: number, planet: Planet): void;
    startGroundWar(v: Colony, by: OriginId, s?: Sortie, at?: Vector3): boolean;
    endGroundWar(): void;
    gwInvaders(by: OriginId): Unit[];
    groundWarAbstract(w: NonNullable<Game['groundWar']>): void;
    updateGroundWar(dt: number): void;
    stashGround(): void;
    strandUnits(list: Unit[], planet: Planet): void;
    unstrandHere(planet: Planet, foe: Colony | null): number;
    updateOwnGround(planet: Planet, alt: number, dt: number): void;
    updateShipGround(dt: number): void;
    onLandColony(planet: Planet): void;
    onBoardColony(): void;
    footPrompt(): string;
    nearMonument(planet: Planet, reach: number): boolean;
    nearMemorial(): boolean;
    playMemorial(): boolean;
    footPromptFull(): string;
    paintBase(): void;
    botColony(planet: {
        def: PlanetDef;
    }, owner: OriginId, level: number, rnd: () => number, uid?: UniId): Colony;
    seedBotColonies(): void;
    seedWorld(): void;
    seedRival(): void;
    foundStartOutpost(planet: Planet, towardWorld: Vector3): void;
    homeColony(): Colony;
    planetOf(c: Colony): Planet;
    spawnHomePatrols(n: number): void;
    keepHomePatrols(dt: number): void;
    nativesLeftOf(planet: {
        def: PlanetDef;
    }): number;
    hitNatives(shot: Shot): boolean;
    shotPlanet(shot: Shot): Planet;
    groundBlast(shot: Shot, planet: Planet): void;
    updateFires(dt: number): void;
    fireBurn(planet: Planet, up: Vector3, dmg: number): void;
    updateBaseBurns(dt: number): void;
    igniteBase(spot: {
        c: Colony;
        planet: Planet;
        pos: Vector3;
        up: Vector3;
        t?: Turret;
    }, shot: Shot): void;
    hitOutpost(shot: Shot): boolean;
    damageOutpost(c: Colony, planet: Planet, dmg: number, at: Vector3, up: Vector3): void;
    aaRange(t: Turret): number;
    updateOwnAA(dt: number): void;
  }
}
