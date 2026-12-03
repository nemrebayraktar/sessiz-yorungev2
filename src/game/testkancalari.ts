// Test kancaları (window.__sessiz) (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { MeshStandardMaterial, Mesh, Quaternion, Vector3 } from 'three'
import { type Rig } from '../meshes'
import { ORIGINS, UNIVERSES, WEAPONS, homeSystem, type OriginId, type UniId, type WeaponId } from '../origins'
import { SETTLER, INVADER, coreHullMax, popGrowth, settlerCap, isHero, POSTURES, type Posture, postureOrder, TRAIN_COST, TRAIN_TIME, WORKER_RATE, type TurretKind, type Colony, type ColonyOrder, type SquadOrder, type SettlerKind, type Unit } from '../colony'
import { buildCreature } from '../creatures'
import { CHARACTER } from '../races'
import { readGame } from '../savegame'
import { planetLook, planetYield } from '../planets'
import { QUESTS } from '../story'
import { CHERUB_LOOK, GARIBAN_BOSS_LOOK, GARIBAN_LOOK, factionName, nativeLook } from '../species'
import { skillOf } from '../skills'
import { SLOTS, nextOptions } from '../parts'
import { stance, type Choice } from '../diplomacy'
import { type UpId, type FleetState, type CamMode, type Sortie, type ShotKind, type Shot, type THREEGroup, vA, vB, qA, vO1, AXIS_X, AXIS_Y, clamp, quatFromForward, shipForward, shipRight, shipUp, must } from './shared'

export const testkancalariMethods = {
  /** Kışlada asker eğit (sv2+): enerji + maden, kısa süre. */
  trainSoldier(this: Game, c: Colony) {
    if (!this.mine(c)) return false
    if (c.level < 2) {
      this.toast('Kışla seviye 2 üste açılır. Üssü yükselt (B).')
      return false
    }
    // Sınır nüfus: kuyruk + mevcut nüfus tavanı geçemez (üssü yükselt ya da ekibe asker al).
    const cap = this.capOf(c)
    if (Math.floor(c.pop) + (c.trainQ ?? 0) >= cap) {
      this.toast(`Nüfus dolu (${Math.floor(c.pop)}/${cap}). Üssü yükselt (B) ya da askerleri ekibine al (K); sonra yeniden eğit.`)
      return false
    }
    if (!this.canPay(TRAIN_COST)) {
      this.toast(`Asker eğitimi: ${this.costText(TRAIN_COST)}.`)
      return false
    }
    this.energy -= TRAIN_COST.energy
    this.ore -= TRAIN_COST.ore
    c.trainQ = (c.trainQ ?? 0) + 1
    if (!c.trainT || c.trainT <= 0) c.trainT = TRAIN_TIME
    this.audio.ui()
    this.toast(`${c.planetName} kışlası: asker eğitiliyor (${Math.ceil(c.trainT / (c.posture === 'saldiri' ? 2 : 1))} sn).`)
    this.questEvent('train')
    return true
  },

  setPosture(this: Game, c: Colony, p: Posture) {
    if (!this.mine(c)) return
    c.posture = p
    c.order = postureOrder(p)
    const info = POSTURES.find((x) => x.id === p)
    this.toast(`${c.planetName}: ${info?.name}. ${info?.blurb ?? ''}`)
    this.audio.ui()
    this.questEvent('order')
    // Yüklü üste işçi/asker dengesi yeniden kurulur: fazla işçiler askere döner (ve tersi) bir sonraki doğumda.
    if (this.standingOn(c.planetId)) {
      const plan = this.colonyPlan(c)
      const ws = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && u.kind === 'worker')
      for (const w of ws.slice(plan.workers)) this.retype(w, 'settler')
      const ss = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && u.kind === 'settler')
      for (const x of ss.slice(0, Math.max(0, plan.workers - ws.length))) this.retype(x, 'worker')
    }
    this.renderOrders()
  },

  /** Birimin işini değiştir (işçi ↔ asker): aynı yerde yeni gövde. */
  retype(this: Game, u: Unit, kind: SettlerKind) {
    const c = this.colonies[u.colonyId]
    const planet = this.footPlanet
    if (!c || !planet) return
    u.alive = false
    this.flash.forget(u.root)
    this.mapRoot.remove(u.root)
    this.disposeMats(u.root)
    this.makeUnit(kind, c.owner, false, c, planet, u.dir.clone())
  },

  accrueIncome(this: Game, dt: number) {
    this.workerHaul.t += dt
    if (this.workerHaul.t > 20) {
      this.workerHaul.t = 0
      const h = this.workerHaul
      if (h.ore + h.crystal > 0) this.feed('⛏', `İşçiler taşıdı: +${h.ore} maden${h.crystal ? ` · +${h.crystal} kristal` : ''}`, 'good')
      h.ore = 0
      h.crystal = 0
    }
    let rate = 0
    for (const c of Object.values(this.colonies)) {
      // Nüfus, gezegen yüklü olmasa da seviyeye göre büyür.
      // Sınırın üstündeki nüfus (gelen asker, sığınan mürettebat) silinmez; yalnız büyüme sınırda durur.
      if (c.pop < (c.tutorialPost ? 5 : this.capOf(c))) c.pop = Math.min(c.tutorialPost ? 5 : this.capOf(c), c.pop + popGrowth(c.level) * dt)
      this.trainTick(c, dt)
      if (!this.mine(c)) continue
      if (c.kind === 'main') rate += 0.08 + 0.05 * c.level
      else if (c.founded) rate += 0.14 + 0.02 * c.turrets.length
    }
    // Koloniler gezegenlerinin kaynağını üretir (dakikada bir, seviyeyle artar).
    this.resAcc += dt
    if (this.resAcc >= 60) {
      this.resAcc = 0
      let ore = 0
      let cry = 0
      for (const c of Object.values(this.colonies)) {
        if (!c || !this.mine(c) || !c.founded) continue
        const def = UNIVERSES[c.universe]?.planets.find((p) => p.id === c.planetId)
        if (!def) continue
        const y = planetYield(planetLook(def, c.universe))
        ore += y.ore * c.level
        cry += y.crystal * Math.ceil(c.level / 2)
        // Uzaktaki koloninin işçileri de çalışır (yanındaysan işçiler yatakları gerçekten taşır).
        if (!this.standingOn(c.planetId)) {
          const w = this.colonyPlan(c).workers
          ore += Math.round(w * WORKER_RATE.ore)
          cry += Math.round(w * WORKER_RATE.crystal)
        }
      }
      if (ore + cry > 0) {
        this.ore += ore
        this.crystal += cry
        this.feed('⛏', `Kolonilerin üretti: +${ore} maden${cry ? ` · +${cry} kristal` : ''}`, 'good')
      }
    }
    // Eşzamanlı dünya: her ırk kendi saatinde.
    this.botClocks(dt)
    if (rate <= 0) return
    this.incomeAcc += rate * dt
    if (this.incomeAcc >= 1) {
      const whole = Math.floor(this.incomeAcc)
      this.incomeAcc -= whole
      this.energy += whole
    }
  },

  expose(this: Game) {
    const game = this
    const api = {
      get mode() {
        return game.mode
      },
      get forceAim() {
        return game.forceAim
      },
      set forceAim(v: boolean) {
        game.forceAim = v
      },
      get autoFire() {
        return game.autoFire
      },
      set autoFire(v: boolean) {
        game.autoFire = v
      },
      snap: () => ({
        mode: game.mode,
        fading: game.fading,
        pos: [game.pos.x, game.pos.y, game.pos.z],
        speed: game.vel.length(),
        vis: game.vis,
        hull: game.hull,
        shield: game.shield,
        energy: game.energy,
        score: game.score,
        best: game.best,
        fleets: game.fleets.length,
        enemies: game.enemies.length,
        alive: game.enemies.filter((e) => e.alive).length,
        fragments: game.frags.filter((f) => f.alive).length,
        tf: game.tf,
        cam: game.camMode,
        fps: game.fps,
        fights: game.fights,
        kills: game.kills,
        introT: game.introT,
        intro: game.dom.introText.textContent,
        upgrades: { ...game.up },
        easy: game.save.settings.easy,
        origin: game.originId,
        universe: game.universeId,
        silent: game.silent,
        cursorToggles: game.cursorToggleN,
        stunned: game.enemies.filter((e) => e.alive && e.stun > 0).length,
        well: game.wellLife,
        enemyWells: game.enemyWells.filter((well) => well.alive).length,
        attacks: game.enemies.map((enemy) => enemy.attack),
        humans: game.enemies.filter((e) => e.human).length,
        layer: game.layer,
        footId: game.footPlanet?.def.id ?? null,
        homeId: game.homePlanetId(),
        shipReady: game.shipReady(),
        weapon: game.weapon,
        owned: [...game.owned],
        home: homeSystem(game.originId),
        atHome: game.universeId === homeSystem(game.originId),
        heat: game.heat,
        regen: game.regenRate(),
        threat: game.threatMul(),
        net: document.getElementById('netmap')?.textContent ?? '',
        ys: game.planets.map((p) => Math.round(p.pos.y)),
        power: game.powerT,
        footAlt: game.footAlt,
        planets: game.planets.map((p) => ({ id: p.def.id, kind: p.def.kind, name: p.def.name, landable: p.def.landable !== false && !p.def.heat })),
        worms: game.holes.filter((h) => h.kind === 'worm').map((h) => h.to),
        pois: game.pois.length,
        giants: game.enemies.filter((e) => e.alive && e.giant).length,
        giantHull: Math.max(0, ...game.enemies.filter((e) => e.giant).map((e) => e.hullMax)),
        normalHull: Math.max(0, ...game.enemies.filter((e) => !e.giant).map((e) => e.hullMax), 0),
        bars: game.enemies.filter((e) => e.giant && e.bar).length,
        gates: game.enemyGates.filter((g) => g.alive).length,
        colonies: Object.values(game.colonies).map((c) => ({
          id: c.planetId,
          kind: c.kind,
          level: c.level,
          hull: c.hull,
          hullMax: c.hullMax,
          wave: c.wave,
          state: c.state,
          founded: c.founded,
          turrets: c.turrets.length,
          countdown: c.countdown,
        })),
        invaders: game.units.filter((i) => i.alive && i.invader).length,
        settlers: game.units.filter((i) => i.alive && !i.invader).length,
        pops: Object.values(game.colonies).map((c) => ({ id: c.planetId, owner: c.owner, level: c.level, pop: c.pop, cap: this.capOf(c) })),
        walkerLook: game.walkerLook,
        locals: game.locals.filter((l) => l.alive).length,
        queued: Object.values(game.colonies).reduce((n, c) => n + c.queue.length, 0),
        bestWave: game.save.bestWave,
        skirmish: game.skirmish,
        enemyHulls: game.enemies.map((e) => (e.alive ? Math.round(e.hull + e.shield) : -1)),
        enemiesAlive: game.enemies.filter((e) => e.alive).length,
        smallEnemies: game.enemies.filter((e) => e.alive && e.small).length,
        loot: game.loot.filter((l) => l.alive).length,
        smallFleets: game.fleets.filter((f) => f.small).length,
        fleetCount: game.fleets.length,
        homeColony: (() => {
          const c = game.homeColony()
          return c ? { id: c.planetId, universe: c.universe, level: c.level, store: c.store ?? 0, kind: c.kind, pop: c.pop } : null
        })(),
        startPlanet: game.planets.find((p) => p.def.home)?.def.id ?? null,
        distHome: (() => {
          const p = game.planets.find((x) => x.def.home)
          return p ? p.pos.distanceTo(game.pos) - p.def.radius : -1
        })(),
        properTime: game.properTime,
      }),
      worldColonies: () =>
        Object.values(game.colonies).map((c) => ({
          id: c.planetId,
          owner: c.owner,
          universe: c.universe,
          level: c.level,
          hull: c.hull,
          hullMax: c.hullMax,
          kind: c.kind,
          mine: game.mine(c),
          home: Boolean(UNIVERSES[c.universe].planets.find((d) => d.id === c.planetId)?.home),
          tutorial: Boolean(c.tutorialPost),
          pop: c.pop,
        })),
      homeOf: (id: OriginId) => homeSystem(id),
      origins: () => ORIGINS.map((o) => o.id),
      botTick: (n = 1, adv = 40) => {
        for (let i = 0; i < n; i++) {
          game.botEvent()
          // Seferler gerçek: hamleler arasında yol ve çatışma süresi geçer.
          for (let k = 0; k < adv * 4; k++) game.updateWar(0.25, 0.25)
        }
        return Object.values(game.colonies).filter((c) => !game.mine(c)).length
      },
      warAdvance: (sec: number, step = 0.25) => {
        for (let k = 0; k < sec / step; k++) game.updateWar(step, step)
        return game.sorties.length
      },
      warInfo: () => ({
        sorties: game.sorties.map((x) => ({ id: x.id, by: x.by, kind: x.kind, uid: x.uid, target: x.target, targetUid: x.targetUid, ships: x.ships, troops: x.troops, land: x.land ?? null, flee: x.flee ?? null, chase: x.chase ?? null, fleet: x.fleetId ?? null, air: x.air ?? 0, airCrew: x.airCrew ?? 0 })),
        brawls: game.brawls.map((b) => ({ id: b.id, kind: b.kind, planet: b.planetId, uid: b.uid, a: { fac: b.a.fac, n: b.a.n }, b: b.b ? { fac: b.b.fac, n: b.b.n, sid: b.b.sid } : null, view: Boolean(b.view) })),
        gw: game.groundWar ? { planet: game.groundWar.planetId, by: game.groundWar.by, n: game.groundWar.n, reserve: game.groundWar.reserve, landed: game.groundWar.landed, sid: game.groundWar.sid ?? null } : null,
      }),
      colonyOf: (id: string) => {
        const c = game.colonies[id]
        return c ? { owner: c.owner, pop: Math.floor(c.pop), ships: game.shipsOf(c), level: c.level, turrets: c.turrets.filter((t) => t.alive).length, hull: c.hull, universe: c.universe, def: game.defenseOf(c) } : null
      },
      setColony: (id: string, v: { pop?: number; ships?: number; owner?: string }) => {
        const c = game.colonies[id]
        if (!c) return false
        if (v.owner) game.transferColony(c, v.owner as OriginId)
        if (v.pop != null) c.pop = v.pop
        if (v.ships != null) c.ships = v.ships
        return true
      },
      killSortie: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        if (x) x.ships = 0
        return Boolean(x)
      },
      natives: (id: string) => {
        const info = game.defInfoPub(id)
        return info ? { left: game.nativesLeftOf(info), aga: game.agaLeftOf(id), cleared: game.cleared.has(id) } : null
      },
      planetsOf: (uid: string) => UNIVERSES[uid as UniId].planets.map((d) => ({ id: d.id, name: d.name, landable: d.landable !== false && !d.heat, home: Boolean(d.home), colony: game.colonies[d.id]?.owner ?? null })),
      launch: (fromId: string, kind: 'found' | 'raid' | 'back', target: string, troops: number, ships: number) => {
        const c = game.colonies[fromId]
        const info = game.defInfoPub(target)
        if (!c || !info) return null
        return game.launchSortie(c, kind, target, info.uid, troops, ships)?.id ?? null
      },
      sortiePos: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        return x ? [x.pos.x, x.pos.y, x.pos.z] : null
      },
      fleetsInfo: () => game.fleets.map((f) => ({ id: f.id, fac: f.faction ?? null, count: f.count, crew: f.crew ?? null, sortie: f.sortie ?? null, state: f.state, d: Math.round(f.pos.distanceTo(game.pos)) })),
      spawnSortie: (o: { by: string; uid: string; at: number[]; ships: number; troops: number; target: string; kind?: 'found' | 'raid' | 'back' }) => {
        const info = game.defInfoPub(o.target)
        const s: Sortie = { id: ++game.warSeq, by: o.by as OriginId, kind: o.kind ?? 'found', from: '', target: o.target, targetUid: info?.uid ?? (o.uid as UniId), uid: o.uid as UniId, pos: new Vector3(o.at[0], o.at[1], o.at[2]), ships: o.ships, troops: o.troops, start: o.ships }
        game.sorties.push(s)
        return s.id
      },
      onlyTurret: (kind: string) => {
        for (const c of Object.values(game.colonies)) if (c && game.mine(c)) for (const t of c.turrets) if ((t.kind ?? 'kara') !== kind) t.alive = false
        return true
      },
      enemyHp: () => ({ n: game.enemies.filter((e) => e.alive).length, hp: Math.round(game.enemies.reduce((a, e) => a + (e.alive ? Math.max(0, e.hull) + Math.max(0, e.shield) : 0), 0)) }),
      fleetNearMe: (fac: string, n: number, off = 30) => {
        // Gezegenden dışarı doğru (gezegenin içine düşmesin).
        const pl = game.focusPlanet
        const out = pl ? game.pos.clone().sub(pl.pos).normalize() : new Vector3(1, 0, 0)
        const at = game.pos.clone().addScaledVector(out, off)
        const f = game.spawnFleet(n, 1, at, 'patrol')
        f.faction = fac as OriginId
        f.talked = true
        f.crew = n * 3
        f.funded = true
        f.center.copy(at)
        return f.id
      },
      raceFleet: (fac: string, n: number, at: number[], crew?: number) => {
        const f = game.spawnFleet(n, 1, new Vector3(at[0], at[1], at[2]), 'patrol')
        f.faction = fac as OriginId
        f.talked = true
        f.crew = crew ?? n * 3
        f.funded = true
        f.center.set(at[0], at[1], at[2])
        return f.id
      },
      setRelTo: (fac: string, v: number) => {
        game.relOf(fac as OriginId).rel = v
        game.relOf(fac as OriginId).known = true
      },
      pactedPub: (a: string, b: string) => game.pacted(a as OriginId, b as OriginId),
      nativeLookId: (id: string) => {
        const info = game.defInfoPub(id)
        return info ? nativeLook(info.def).id : null
      },
      skillInfo: () => ({ id: skillOf(game.originId).id, cd: game.skillCd }),
      useSkillNow: () => {
        const planet = game.footPlanet
        if (!planet) return false
        game.skillCd = 0
        game.useSkillPub(planet)
        return true
      },
      layoutOnly: (u: string) => game.layoutUniverse(u as UniId),
      callDefense: (id: string, threat: number) => {
        const c = game.colonies[id]
        if (!c) return null
        game.defTReset()
        const before = game.sorties.length
        game.callDefense(c, threat)
        return game.sorties.slice(before).map((x) => ({ from: x.from, troops: x.troops, relief: Boolean(x.relief) }))
      },
      isHomeBase: (id: string) => (game.colonies[id] ? game.isHomeBase(game.colonies[id]) : null),
      strafeInfo: () => (game.strafe ? { n: game.strafe.ships.length, owner: game.strafe.owner, crew: game.strafe.crew ?? 0 } : null),
      stepAA: (n: number, dt = 1 / 30) => {
        for (let i = 0; i < n; i++) game.updateOwnAAPub(dt)
        return game.strafe ? game.strafe.ships.length : 0
      },
      forceTurret: (kind: string) => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const at = game.offsetDir(core, Math.random() * Math.PI * 2, 12, planet.def.radius, new Vector3())
        game.addTurret(c, planet, game.toLocal(at, planet, new Vector3()), kind as TurretKind)
        return c.turrets.map((t) => t.kind ?? 'kara')
      },
      aaDebug: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return null
        return {
          uni: c.universe === game.universeId,
          mine: game.mine(c),
          strafe: game.strafe ? { same: game.strafe.planet === game.planetOfPub(c), hostile: game.hostileToPlayer(game.strafe.owner), d: game.strafe.ships.map((sh) => Math.round(sh.root.position.distanceTo(planet.pos) - planet.def.radius)), aa: game.strafe.ships.map((sh) => sh.root.userData.aa ?? 0) } : null,
          turrets: c.turrets.map((t) => ({ k: t.kind, alive: t.alive, cool: Math.round(t.cool * 10) / 10 })),
        }
      },
      rivalInfo: () => ({
        rival: game.rival,
        hostile: ORIGINS.map((o) => o.id).filter((id) => id !== game.originId && game.hostileToPlayerPub(id)),
        post: Object.values(game.colonies).filter((c) => c.tutorialPost).map((c) => ({ id: c.planetId, owner: c.owner, uni: c.universe, pop: Math.floor(c.pop), turrets: c.turrets.map((t) => t.kind ?? 'kara') })),
      }),
      questTargetId: () => game.questTargetColonyPub()?.planetId ?? null,
      botWarNow: (a: string, b: string) => {
        game.warDeclared(a as OriginId, b as OriginId, 'test')
        return game.atWarBots(a as OriginId, b as OriginId)
      },
      campaignOf: (f: string) => {
        const c = game.warCampaign(f as OriginId)
        return c ? { foe: c.foe, target: c.target.planetId, home: game.isHomeBase(c.target), finish: c.finish } : null
      },
      assaultInfo: () => ({ n: game.units.filter((u) => u.alive && u.assault).length, defs: game.units.filter((u) => u.alive && !u.invader && !u.squad && !u.assault).length, shipGround: game.shipGround, layer: game.layer }),
      perfInfo: () => {
        let n = 0
        game.scene.traverse(() => n++)
        return { objs: n, units: game.units.length, alive: game.units.filter((u) => u.alive).length, fleets: game.fleets.length, enemies: game.enemies.length, shots: game.shots?.length ?? -1, brawls: game.brawls.length, heap: Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6) }
      },
      // ---------- Geliştirici modu (devmode.ts) ----------
      devRaces: () =>
        ORIGINS.filter((o) => o.id !== game.originId).map((o) => {
          const r = game.relOf(o.id)
          return {
            id: o.id,
            name: factionName(o.id),
            rel: Math.round(r.rel),
            stance: stance(r),
            ally: r.ally,
            trade: r.trade,
            known: r.known,
            extinct: game.extinct.has(o.id),
            bases: Object.values(game.colonies).filter((c) => c.owner === o.id).length,
            power: Math.round(game.partyPower(o.id)),
            free: game.freeTroops(o.id),
            kind: CHARACTER[o.id].kind,
          }
        }),
      devMe: () => ({ id: game.originId, power: Math.round(game.partyPower(game.originId)), free: game.freeTroops(game.originId), uni: game.universeId, layer: game.layer, squad: game.squad.length + game.units.filter((u) => u.alive && u.squad).length }),
      devUniverses: () => Object.values(UNIVERSES).map((u) => ({ id: u.id, name: u.name, planets: u.planets.filter((d) => d.landable !== false && !d.heat).map((d) => ({ id: d.id, name: d.name, owner: game.colonies[d.id]?.owner ?? null })) })),
      devRevealAll: () => {
        for (const o of ORIGINS) {
          if (o.id === game.originId) continue
          game.relOf(o.id).known = true
          game.raceSeen.add(o.id)
        }
        return true
      },
      /** Portal: bedava parça, her yerde geliştirme ekranı. */
      devFreeShop: (on: boolean) => {
        game.devFree = on
        return on
      },
      devOpenUpgrade: () => {
        game.devFree = true
        if (game.mode === 'pause') game.resume()
        if (game.mode !== 'map') return false
        game.openUpgrades()
        return (game.mode as string) === 'upgrade'
      },
      /** Bütün yuvaları 5. kademeye çıkar (pick 0: her kademede ilk seçenek, 1: ikinci). */
      devMaxShip: (pick: number) => {
        const was = game.devFree
        game.devFree = true
        for (const sl of SLOTS) {
          while (game.up[sl.id] < 5) {
            const opts = nextOptions(game.originId, sl.id, game.up[sl.id])
            const part = opts[Math.min(pick, opts.length - 1)]
            if (!part || !game.buy(sl.id, part.id)) break
          }
        }
        game.devFree = was
        game.hull = game.hullMax
        game.shield = game.shieldMax
        return { ...game.up }
      },
      devResetShip: () => {
        for (const sl of SLOTS) game.up[sl.id] = 1
        game.parts = []
        game.applyUpgradeStats()
        game.hull = game.hullMax
        game.shield = game.shieldMax
        game.refreshShipLook()
        if (game.mode === 'upgrade') game.renderUpgrades()
        return { ...game.up }
      },
      devAllWeapons: () => {
        game.owned = WEAPONS.map((w) => w.id)
        game.refreshHud()
        return game.owned.length
      },
      /** Herkesle aynı duruma geç: barış, ticaret, müttefik ya da savaş. */
      devAllStance: (kind: string) => {
        for (const o of ORIGINS) {
          if (o.id === game.originId || game.extinct.has(o.id)) continue
          if (kind === 'savaş') api.devWar(o.id)
          else if (kind === 'müttefik') api.devAlly(o.id)
          else if (kind === 'ticaret') api.devTrade(o.id)
          else {
            const r = game.relOf(o.id)
            r.ally = false
            r.trade = false
            api.devRel(o.id, 15)
          }
        }
        return kind
      },
      devRel: (f: string, v: number) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = clamp(v, -100, 100)
        if (r.rel < 25) r.trade = false
        if (r.rel < 55) r.ally = false
        if (r.rel >= 25 && v >= 25) r.trade = r.trade || false
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ilişkisi ${Math.round(r.rel)}`)
        return r.rel
      },
      devTrade: (f: string) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = Math.max(r.rel, 30)
        r.trade = true
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ile ticaret`)
      },
      devAlly: (f: string) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = Math.max(r.rel, 70)
        r.trade = true
        r.ally = true
        r.trust = Math.max(r.trust, 60)
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} müttefikin oldu`)
      },
      devWar: (f: string) => {
        game.declareWarOn(game.originId, f as OriginId, 'geliştirici')
        game.callAllies(f as OriginId, game.originId, 'geliştirici', true)
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ile savaş`)
      },
      devCallMe: (f: string, foe?: string) => {
        const me = game.originId
        const r = game.relOf(f as OriginId)
        if (!r.ally) {
          r.known = true
          r.rel = Math.max(r.rel, 70)
          r.trade = true
          r.ally = true
        }
        const enemy = (foe ?? ORIGINS.map((o) => o.id).find((x) => x !== me && x !== f && !game.extinct.has(x) && !game.alliedWith(x, f as OriginId) && !game.relOf(x).ally)) as OriginId | undefined
        if (!enemy) return 0
        game.declareWarOn(enemy, f as OriginId, 'geliştirici')
        return game.callAllies(f as OriginId, enemy, 'geliştirici', true)
      },
      devAskMe: (f: string, troops = 10, need = 3) => {
        const me = game.originId
        const r = game.relOf(f as OriginId)
        if (!r.ally) {
          r.known = true
          r.rel = Math.max(r.rel, 70)
          r.trade = true
          r.ally = true
        }
        let foe = game.mainFoe(f as OriginId)
        if (!foe) {
          foe = ORIGINS.map((o) => o.id).find((x) => x !== me && x !== f && !game.extinct.has(x) && !game.alliedWith(x, f as OriginId)) ?? null
          if (foe) game.declareWarOn(foe, f as OriginId, 'geliştirici')
        }
        return game.requestLoan(f as OriginId, me, troops, need, foe)?.id ?? null
      },
      devRacePop: (f: string, n: number) => {
        // Üs tavanını (gezegen büyüklüğü × seviye) aşmaz.
        for (const c of Object.values(game.colonies)) if (c.owner === f && !c.tutorialPost) {
          if (n > 0) game.addPop(c, n)
          else c.pop = Math.max(1, c.pop + n)
        }
        return game.freeTroops(f as OriginId)
      },
      /** Üs tavanı ayrıntısı: gezegen büyüklük çarpanı, seviye, tavan, nüfus, kamp. */
      capMul: (id: string, sys: string) => game.planetCapMul(id, sys as UniId),
      capInfo: (id: string) => {
        const c = game.colonies[id]
        if (!c) return null
        const def = UNIVERSES[c.universe]?.planets.find((p) => p.id === id)
        return { cap: game.capOf(c), pop: c.pop, level: c.level, mul: game.planetCapMul(id, c.universe), radius: def?.radius ?? 0, mine: game.mine(c), camp: game.stranded.filter((s) => s.planetId === id).reduce((a, s) => a + s.crew.length, 0) }
      },
      devMyPop: (n: number) => {
        const mine = Object.values(game.colonies).filter((c) => game.mine(c))
        const here = mine.find((c) => game.standingOn(c.planetId)) ?? mine.find((c) => game.isHomeBase(c)) ?? mine[0]
        if (!here) return 0
        if (n > 0) game.addPop(here, n)
        else here.pop = Math.max(1, here.pop + n)
        return here.pop
      },
      devSquad: (n: number) => {
        if (game.layer === 'foot' && game.footPlanet) {
          const w = game.pos.clone().sub(game.footPlanet.pos).normalize()
          for (let i = 0; i < n; i++) {
            const dir = game.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, game.footPlanet.def.radius, new Vector3())
            const u = game.makeUnit('settler', game.originId, false, null, game.footPlanet, dir)
            u.squad = true
          }
        } else for (let i = 0; i < n; i++) game.squad.push({ kind: 'settler', hull: 28, hullMax: 28 })
        return game.squad.length + game.units.filter((u) => u.alive && u.squad).length
      },
      devBotPact: (a: string, b: string, on: boolean) => {
        const k = a < b ? `${a}|${b}` : `${b}|${a}`
        if (on) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        } else game.shiftRel(a as OriginId, b as OriginId, -80, 'geliştirici')
      },
      devBotWar: (a: string, b: string) => game.declareWarOn(a as OriginId, b as OriginId, 'geliştirici'),
      devBotLoan: (borrower: string, lender: string, troops = 10, need = 3) => {
        const k = borrower < lender ? `${borrower}|${lender}` : `${lender}|${borrower}`
        if (!game.botPacts.has(k)) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        }
        return game.requestLoan(borrower as OriginId, lender as OriginId, troops, need)?.id ?? null
      },
      devJournal: () => [...game.diploJournal],
      devResume: () => {
        if (game.mode === 'pause') game.resume()
      },
      /** Paneli açarken fare kilidini bırak ama oyunu duraklatma. */
      devUnlock: () => {
        game.suppressPause = true
        game.input.exitLock()
        window.setTimeout(() => (game.suppressPause = false), 50)
      },
      stanceGuide: (f: string, full = false) => game.stanceGuide(f as OriginId, full),
      askRes: (f: string, roll?: number) => game.askResources(f as OriginId, roll),
      resCdClear: () => game.resCd.clear(),
      killEnemies: (n: number) => {
        let k = 0
        for (const e of game.enemies) if (e.alive && k < n) {
          game.hurtEnemy(e, 1e6)
          k++
        }
        return game.enemies.filter((e) => e.alive).length
      },
      hurtAllEnemies: (frac: number) => {
        for (const e of game.enemies) if (e.alive) {
          e.shield = 0
          e.hull = Math.max(1, e.hullMax * frac)
        }
      },
      fleeInfo: () => ({ routed: game.routed, total: game.enemies.length, alive: game.enemies.filter((e) => e.alive).length, fleeing: game.enemies.filter((e) => e.alive && e.fleeing).length, escaped: game.enemies.filter((e) => e.escaped).length, near: Math.round(Math.min(1e4, ...game.enemies.filter((e) => e.alive).map((e) => e.pos.distanceTo(game.pos)))), skirmish: game.skirmish, mode: game.mode }),
      /** Nişan sınaması: ilk canlı düşmana göre `deg` derece sapık bakışla atış nereye gider (sapma derecesi). */
      aimProbe: (deg: number, easy: boolean) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return null
        const was = game.save.settings.easy
        game.save.settings.easy = easy
        game.lockOn = false
        game.pickedTarget = null
        const to = new Vector3().subVectors(e.pos, game.pos).normalize()
        const side = new Vector3().crossVectors(to, new Vector3(0, 1, 0)).normalize()
        const fwd = to.clone().applyAxisAngle(side, (deg * Math.PI) / 180)
        const out = game.shotAssist(fwd.clone())
        game.save.settings.easy = was
        const shot = out ? out.clone() : fwd
        return { assisted: Boolean(out), offDeg: Math.round((shot.angleTo(fwd) * 180) / Math.PI * 10) / 10 }
      },
      /** Kilitliyken (F) bakış `deg` derece saparsa atış hedefin önüne gider mi. */
      lockAimProbe: (deg: number, weapon: string) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return null
        const was = game.save.settings.easy
        const w = game.weapon
        game.save.settings.easy = false
        game.weapon = weapon as WeaponId
        game.pickedTarget = e
        game.lockOn = true
        // Öne alma ölçümü bozmasın: hedef ve sen durağan.
        const ev = e.vel.clone()
        const mv = game.vel.clone()
        e.vel.set(0, 0, 0)
        game.vel.set(0, 0, 0)
        const to = new Vector3().subVectors(e.pos, game.pos).normalize()
        const side = new Vector3().crossVectors(to, new Vector3(0, 1, 0)).normalize()
        const fwd = to.clone().applyAxisAngle(side, (deg * Math.PI) / 180)
        const out = game.shotAssist(fwd.clone())
        e.vel.copy(ev)
        game.vel.copy(mv)
        game.save.settings.easy = was
        game.weapon = w
        const shot = out ? out.clone() : fwd
        return { assisted: Boolean(out), toTarget: Math.round((shot.angleTo(to) * 180) / Math.PI * 10) / 10 }
      },
      /** Güdümlü roket: hedef `d` uzakta, yana `side` hızla kayıyor; roket bakışın `deg` derece yanına atılır. Vurdu mu. */
      lockRocketProbe: (d: number, side: number, deg: number, lock: boolean) => {
        const alive = game.enemies.filter((x) => x.alive)
        const e = alive[0]
        if (!e) return null
        for (const o of alive.slice(1)) o.pos.copy(game.pos).add(new Vector3(0, 500, 0))
        const easy = game.save.settings.easy
        game.save.settings.easy = false
        e.shield = 0
        e.hull = e.hullMax = 999
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize()
        e.pos.copy(game.pos).addScaledVector(fwd, d)
        e.vel.copy(right).multiplyScalar(side)
        game.pickedTarget = e
        game.lockOn = lock
        const keepVel = game.vel.clone()
        game.vel.set(0, 0, 0)
        for (const x of game.shots) if (x.friendly) game.killShot(x)
        const dir = fwd.clone().applyAxisAngle(new Vector3(0, 1, 0), (deg * Math.PI) / 180)
        game.spawnShot(true, game.pos.clone(), dir, 10, 'rocket', 1, null)
        const h0 = e.hull
        for (let i = 0; i < 240; i++) {
          e.pos.addScaledVector(e.vel, 1 / 60)
          game.updateShots(1 / 60)
          if (!game.shots.some((x) => x.alive && x.friendly)) break
        }
        game.vel.copy(keepVel)
        game.save.settings.easy = easy
        return { hit: e.hull < h0 }
      },
      /** Haritadaki filonun gemi yerleri; çatışmayı başlatır; ilk karedeki düşman yerleri. */
      engagePeek: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return null
        game.fleetLook(f)
        f.root.updateMatrixWorld(true)
        const ships = f.root.children.map((c) => c.getWorldPosition(new Vector3()))
        const before = game.enemies.length
        game.beginCombat(f)
        const foes = game.enemies.slice(before).map((e) => e.pos.clone())
        const gap = foes.slice(0, ships.length).map((p, i) => p.distanceTo(ships[i]))
        return { ships: ships.length, foes: foes.length, maxGap: Math.round(Math.max(0, ...gap) * 10) / 10, minToMe: Math.round(Math.min(...foes.map((p) => p.distanceTo(game.pos)))) }
      },
      /** Görsel sınama: ilk düşmanı önüne `d` uzağa koy, sana çaprazdan baksın, dursun. */
      placeFoeAhead: (d: number) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return false
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize()
        e.pos.copy(game.pos).addScaledVector(fwd, d).addScaledVector(right, d * 0.4).add(new Vector3(0, d * 0.12, 0))
        e.vel.set(0, 0, 0)
        e.stun = 30
        quatFromForward(e.quat, right.clone().multiplyScalar(-1).addScaledVector(fwd, -0.8).normalize())
        e.root.position.copy(e.pos)
        e.root.quaternion.copy(e.quat)
        for (const o of game.enemies) if (o !== e) o.stun = 30
        return true
      },
      /** Her ırkın gemisindeki pilot: ayrıntılı modelin parça sayısı, kubbe/kanopi ve kafanın gövdenin üstünde kalması. */
      pilotAudit: () => {
        const count = (root: THREEGroup) => {
          const lod = root.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
          if (!lod) return { meshes: 0, levels: 0 }
          let n = 0
          lod.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
          return { meshes: n, levels: lod.levels.length }
        }
        const out: Record<string, { meshes: number; levels: number }> = {}
        for (const o of ORIGINS) {
          const v = game.raceShipVisual(o.id)
          out[o.id] = count(v.root)
          v.root.traverse((x) => (x as Mesh).geometry?.dispose())
        }
        return out
      },
      /** Pilot yeri: kabin mi kubbe mi (yarım küre cam + halka). */
      seatKind: (kind: string) => {
        const v = game.raceShipVisual(kind as OriginId)
        const seat = v.root.getObjectByName('pilot-seat')
        let domes = 0
        let rims = 0
        seat?.traverse((o) => {
          const g = (o as Mesh).geometry as { type?: string; parameters?: { thetaLength?: number } } | undefined
          if (g?.type === 'SphereGeometry' && (g.parameters?.thetaLength ?? 0) < 3 && o.parent === seat) domes++
          if (g?.type === 'TorusGeometry' && o.parent === seat) rims++
        })
        const can = v.root.getObjectByName('canopy')
        const out = { cab: Boolean(seat?.getObjectByName('cab')), domes, rims, pilot: Boolean(seat?.getObjectByName('pilot-lod')), canopyShown: can ? can.visible : false }
        v.root.traverse((x) => (x as Mesh).geometry?.dispose())
        return out
      },
      /** Yer birliklerinin hızı ve oyuncunun yürüyüş hızı. */
      paceInfo: () => ({ player: 9.5, settler: SETTLER.settler.speed, worker: SETTLER.worker.speed, guard: SETTLER.guard.speed, archer: SETTLER.archer.speed, runner: INVADER.runner.speed, brute: INVADER.brute.speed }),
      /** Gerçek döngüde yürüyüş: kendi üssünde bir işçi yatağa gider; t saniyede aldığı yol. */
      walkProbe: (secs: number) => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const R = planet.def.radius
        // Çekirdekten 40 birim uzakta yük taşıyan bir işçi: çekirdeğe yürür.
        const core = game.worldDir(c.dir, planet, new Vector3())
        const w = game.makeUnit('worker', c.owner, false, c, planet, game.offsetDir(core, 1.1, 40, R, new Vector3()))
        w.job = 'back'
        w.carry = 'ore'
        const start = w.dir.clone()
        let dist = 0
        let prev = w.dir.clone()
        const n = Math.round(secs * 60)
        for (let i = 0; i < n; i++) {
          game.clockT += 1 / 60
          game.updatePlanets(1 / 60)
          game.updateFoot(1 / 60)
          dist += game.arc(prev, w.dir, R)
          prev.copy(w.dir)
        }
        return { dist, perSec: dist / secs, from: game.arc(start, w.dir, R) }
      },
      /** Yaralı savunmacı çekirdeğe çekilir: kendi üssünde, çekirdekten gap uzakta canı %20 bir savunmacı ve yanında
       *  bir istilacı; t sn sonra çekirdeğe uzaklık ve can. */
      retreatProbe: (gap: number, secs: number) => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const R = planet.def.radius
        const dir = game.offsetDir(core, 0.3, gap, R, new Vector3())
        const d = game.makeUnit('guard', c.owner, false, c, planet, dir)
        d.hull = d.hullMax * 0.2
        const foeDir = game.offsetDir(dir, 2, 3, R, new Vector3())
        const foe = game.makeUnit('brute', 'mars' === c.owner ? 'proxima' : 'mars', true, c, planet, foeDir)
        foe.hull = 9999
        foe.hullMax = 9999
        foe.spec = { ...foe.spec, dmg: 0 }
        const n = Math.round(secs * 60)
        let minGap = 999
        for (let i = 0; i < n; i++) {
          game.updateUnits(planet, c, 1 / 60)
          minGap = Math.min(minGap, game.arc(d.dir, core, R))
        }
        const out = { start: gap, end: game.arc(d.dir, core, R), minGap, hullFrac: d.hull / d.hullMax, alive: d.alive }
        foe.alive = false
        foe.root.removeFromParent()
        return out
      },
      escortPilots: () =>
        game.escorts.map((e) => {
          const lod = e.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
          let n = 0
          lod?.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
          return n
        }),
      rebuildEscorts: () => {
        game.buildEscorts()
        return game.escorts.length
      },
      /** İlk düşman gemisinin pilotu: ayrıntılı modeldeki parça sayısı. */
      pilotDetail: () => {
        const e = game.enemies.find((x) => x.alive)
        const lod = e?.root.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
        if (!lod) return null
        let n = 0
        lod.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
        return { meshes: n, levels: lod.levels.length }
      },
      /** Füze sınaması: oyuncu `speed` hızla uçarken düşman güdümlü füzesinin ilk hızı ve tavanı. */
      missileProbe: (speed: number, kind = 'homing') => {
        const keep = game.vel.clone()
        game.vel.set(0, 0, -speed)
        const from = game.pos.clone().add(new Vector3(0, 0, 60))
        game.spawnShot(false, from, new Vector3(0, 0, -1), 1, kind as ShotKind)
        const shot = game.shots.filter((x) => x.alive && !x.friendly && x.kind === kind).sort((a, b) => a.age - b.age)[0]
        const r = shot ? { sp: Math.round(shot.vel.length()), cap: Math.round(shot.cap ?? 0) } : null
        if (shot) game.killShot(shot)
        game.vel.copy(keep)
        return r
      },
      rocketInfo: () => ({ range: game.rocketRange, blast: game.rocketBlast, burn: game.rocketBurn, up: game.up.rocket }),
      /** Roketi gezegenden uzağa ateşle, sönene kadar uçur: dünyada ve gemiye göre gittiği yol. */
      rocketFly: (speed: number) => {
        const keep = game.vel.clone()
        const lock = game.lockOn
        game.lockOn = false
        const easy = game.save.settings.easy
        game.save.settings.easy = false
        let near = game.planets[0]
        for (const p of game.planets) if (p.pos.distanceTo(game.pos) < near.pos.distanceTo(game.pos)) near = p
        const dir = game.pos.clone().sub(near.pos).normalize()
        game.vel.copy(dir).multiplyScalar(speed)
        for (const x of game.shots) if (x.friendly) game.killShot(x)
        game.spawnShot(true, game.pos.clone(), dir, 1, 'rocket', 1, game.vel)
        const shot = game.shots.find((x) => x.alive && x.friendly && x.kind === 'rocket')
        let world = 0
        let rel = 0
        if (shot) {
          const start = shot.pos.clone()
          let t = 0
          for (let i = 0; i < 600 && shot.alive; i++) {
            game.updateShots(1 / 60)
            t += 1 / 60
            if (shot.alive) {
              world = shot.pos.distanceTo(start)
              rel = world - speed * t
            }
          }
          game.killShot(shot)
        }
        game.vel.copy(keep)
        game.lockOn = lock
        game.save.settings.easy = easy
        return { world: Math.round(world), rel: Math.round(rel) }
      },
      /** Savaşta: ilk canlı düşmana doğrudan roket, ikinci düşmanı `d` uzağına koy; canlar ve yanma döner. */
      rocketSplash: (d: number, dmg: number) => {
        const alive = game.enemies.filter((e) => e.alive)
        if (alive.length < 2) return null
        const [a, b] = alive
        for (const e of alive) {
          e.shield = 0
          e.hull = e.hullMax = 400
          e.vel.set(0, 0, 0)
          e.stun = 5
        }
        b.pos.copy(a.pos).add(new Vector3(d, 0, 0))
        for (const e of alive.slice(2)) e.pos.copy(a.pos).add(new Vector3(0, 300, 0))
        const from = a.pos.clone().add(new Vector3(0, 0, 8))
        game.spawnShot(true, from, new Vector3(0, 0, -1), dmg, 'rocket', 1, null)
        for (let i = 0; i < 10; i++) game.updateShots(1 / 60)
        return { a: Math.round(a.hull), b: Math.round(b.hull), burnA: a.burnT ?? 0, burnB: b.burnT ?? 0 }
      },
      enemyHulls: () => game.enemies.filter((e) => e.alive).slice(0, 2).map((e) => ({ hull: Math.round(e.hull), burn: Math.round((e.burnT ?? 0) * 10) / 10 })),
      /** Oyuncu roketi: geminin ileri hızı eklenir. */
      myRocketProbe: (speed: number) => {
        const keep = game.vel.clone()
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        game.vel.copy(fwd).multiplyScalar(speed)
        game.spawnShot(true, game.pos.clone(), fwd, 1, 'rocket', 1, game.vel)
        const shot = game.shots.filter((x) => x.alive && x.friendly && x.kind === 'rocket').sort((a, b) => a.age - b.age)[0]
        const r = shot ? Math.round(shot.vel.length()) : null
        if (shot) game.killShot(shot)
        game.vel.copy(keep)
        return r
      },
      drainDeposits: (pid: string) => {
        const pl = game.planets.find((x) => x.def.id === pid)
        if (pl) for (const d of pl.deposits) d.left = 0
        return Boolean(pl)
      },
      /** Bulunduğun gezegendeki işçilerin çekirdeğe uzaklığı (yay birimi). */
      workerSpread: (pid: string) => {
        const pl = game.planets.find((x) => x.def.id === pid)
        const c = game.colonies[pid]
        if (!pl || !c) return null
        const core = game.worldDir(c.dir, pl, new Vector3())
        const ws = game.units.filter((u) => u.alive && u.kind === 'worker' && u.faction === c.owner)
        return { n: ws.length, posture: c.posture, arcs: ws.map((u) => Math.round(game.arc(u.dir, core, pl.def.radius))) }
      },
      breakPeaceNow: (f: string) => {
        const pl = game.layer === 'foot' ? game.footPlanet : game.focusPlanet
        const here = pl ? game.colonyHere(pl) : null
        const info = { layer: game.layer, planet: pl?.def.id ?? null, owner: here?.owner ?? null, stance: stance(game.relOf(f as OriginId)), ships: here ? game.shipsOf(here) : 0, pop: here?.pop ?? 0 }
        game.breakPeace(f as OriginId)
        return info
      },
      feedLog: () => [...game.feedLog],
      closeEncounter: () => game.closeEncounter(),
      /** Filoya doğru dost mermisi (ateş = çatışma). */
      shootAtFleet: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return false
        const d = new Vector3().subVectors(f.pos, game.pos).normalize()
        game.spawnShot(true, game.pos.clone(), d, 9, 'laser')
        return true
      },
      /** Filoyu oyuncunun yanına koy (uzaklık, durum). */
      fleetTo: (id: number, off: number, state?: string) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return false
        const pl = game.focusPlanet
        const out = pl ? game.pos.clone().sub(pl.pos).normalize() : new Vector3(1, 0, 0)
        f.pos.copy(game.pos).addScaledVector(out, off)
        f.root.position.copy(f.pos)
        f.center.copy(f.pos)
        if (state) f.state = state as FleetState
        f.lastKnown.copy(game.pos)
        f.talked = false
        f.hailT = undefined
        return true
      },
      fleetMeta: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        return f ? { state: f.state, talked: Boolean(f.talked), hailT: f.hailT ?? null, fac: f.faction ?? null, seats: (() => { let n = 0; f.root.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n })() } : null
      },
      escortSeats: () => game.escorts.map((e) => { let n = 0; e.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n }),
      enemySeats: () => game.enemies.filter((e) => e.alive).map((e) => { let n = 0; e.root.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n }),
      /** Oyuncuyu (gemi) şu kadar uzağa taşı: savaştan kopma sınaması. */
      moveAway: (d: number) => {
        const c = new Vector3()
        let k = 0
        for (const e of game.enemies) if (e.alive) { c.add(e.pos); k++ }
        if (!k) return false
        c.multiplyScalar(1 / k)
        const dir = new Vector3().subVectors(game.pos, c).normalize()
        game.pos.copy(c).addScaledVector(dir, d)
        return true
      },
      foeWinning: () => game.foeWinning,
      /** Fotoğraf: düşman gemilerini önüne diz (yan dönük), donmuş halde. */
      posePilots: (dist = 9) => {
        // Güneşe sırtını dön (parlama fotoğrafı yıkamasın).
        quatFromForward(game.quat, game.pos.clone().normalize())
        game.vel.set(0, 0, 0)
        const fwd = new Vector3()
        const right = new Vector3()
        shipForward(game.quat, fwd)
        shipRight(game.quat, right)
        let i = 0
        for (const e of game.enemies) {
          if (!e.alive) continue
          e.pos.copy(game.pos).addScaledVector(fwd, dist + i * 3).addScaledVector(right, (i - 1) * 4)
          e.vel.set(0, 0, 0)
          e.stun = 999
          quatFromForward(e.quat, right.clone().multiplyScalar(i % 2 ? 1 : -1).addScaledVector(fwd, -0.5).normalize())
          e.root.position.copy(e.pos)
          e.root.quaternion.copy(e.quat)
          i++
        }
        return i
      },
      fleeHavenName: () => game.fleeHaven()?.def.name ?? null,
      /** Yerdeki düşman kahramanı yeteneğini hemen dener (kapı denetimi dahil). */
      foeSkillTry: () => {
        const pl = game.footPlanet
        if (!pl) return 'no-planet'
        const c = game.colonyHere(pl)
        if (!c) return 'no-colony'
        const hero = game.units.find((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind))
        if (!hero) return 'no-hero'
        game.pos.copy(hero.root.position)
        game.foeGroundT = 0
        const n = game.feedLog.length
        game.foeSkillGround(pl, c, 0.016)
        return game.feedLog.slice(n).join(' | ') || 'none'
      },
      killFleet: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (f) game.removeFleet(f)
        return Boolean(f)
      },
      huntersOf: (f: string) => game.units.filter((u) => u.alive && u.faction === f && u.hunter).length,
      devOpenDiplo: () => {
        must<HTMLElement>('diplo').classList.remove('hidden')
        game.renderDiplo()
      },
      sonicNow: () => game.sonic(),
      damageSortie: (id: number, lose: number) => {
        const x = game.sorties.find((q) => q.id === id)
        if (!x) return null
        x.start = Math.max(x.start, x.ships)
        x.ships = Math.max(1, x.ships - lose)
        const fl = x.fleetId ? game.fleets.find((q) => q.id === x.fleetId) : undefined
        if (fl) fl.count = x.ships
        return { ships: x.ships, start: x.start, kind: x.kind }
      },
      sortieOf: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        return x ? { id: x.id, by: x.by, kind: x.kind, uid: x.uid, target: x.target, ships: x.ships, start: x.start, troops: x.troops, rested: Boolean(x.rested), hold: x.hold ?? 0 } : null
      },
      sonicInfo: () => ({ dodge: game.dodgeT, t: game.sonicT, cd: game.sonicCd, speed: Math.round(game.vel.length()), cap: Math.round(game.speedCapPub()), fov: Math.round(game.camera.fov) }),
      ally: () => ({
        calls: game.warCalls.map((c) => ({ ...c })),
        contracts: game.contracts.map((k) => ({ ...k, won: [...k.won] })),
        clock: game.allyClock,
      }),
      relBetween: (a: string, b: string) => game.relBetween(a as OriginId, b as OriginId),
      setRelBetween: (a: string, b: string, v: number) => {
        if (a === game.originId || b === game.originId) game.relOf((a === game.originId ? b : a) as OriginId).rel = v
        else game.botRel.set(a < b ? `${a}|${b}` : `${b}|${a}`, v)
      },
      setPact: (a: string, b: string, on: boolean) => {
        if (a === game.originId || b === game.originId) {
          const r = game.relOf((a === game.originId ? b : a) as OriginId)
          r.known = true
          if (on) {
            r.rel = Math.max(r.rel, 70)
            r.trade = true
            r.ally = true
            r.trust = Math.max(r.trust, 60)
          } else {
            r.ally = false
            r.trade = false
          }
          return
        }
        const k = a < b ? `${a}|${b}` : `${b}|${a}`
        if (on) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        } else game.botPacts.delete(k)
      },
      alliedWith: (a: string, b: string) => game.alliedWith(a as OriginId, b as OriginId),
      atWarWith: (a: string, b: string) => game.atWarWith(a as OriginId, b as OriginId),
      declareWar: (a: string, b: string) => game.declareWarOn(a as OriginId, b as OriginId, 'test'),
      callAllies: (victim: string, aggressor: string) => game.callAllies(victim as OriginId, aggressor as OriginId, 'test', true),
      answerCall: (id: number, yes: boolean) => game.answerCall(id, yes),
      requestLoan: (b: string, l: string, troops: number, need: number, foe?: string) => game.requestLoan(b as OriginId, l as OriginId, troops, need, (foe ?? game.mainFoe(b as OriginId)) as OriginId | null)?.id ?? null,
      answerLoan: (id: number, what: 'accept' | 'refuse' | 'pay' | 'give', pid?: string) => game.answerLoan(id, what, pid ?? ''),
      askTroops: (l: string, troops: number, need: number) => game.askTroops(l as OriginId, troops, need)?.id ?? null,
      leaveAlliance: (f: string) => game.leaveAlliance(f as OriginId),
      noteConquest: (by: string, pid: string) => game.noteConquest(by as OriginId, pid),
      freeTroops: (f: string) => game.freeTroops(f as OriginId),
      partyPower: (f: string) => Math.round(game.partyPower(f as OriginId)),
      allyClockAdd: (sec: number) => {
        game.allyClock += sec
        return game.allyClock
      },
      contractTexts: () => game.contracts.map((k) => game.contractText(k)),
      diploHtml: () => {
        game.renderDiplo()
        return document.getElementById('diplo-list')?.textContent ?? ''
      },
      allyRestHere: () => (game.footPlanet ? game.allyRest(game.footPlanet) : false),
      shipHull: () => ({ hull: Math.round(game.hull), max: game.hullMax }),
      powerOf: (f: string) => Math.round(game.botPower(f as OriginId)),
      worldAdvance: (sec: number, step = 0.5) => {
        for (let k = 0; k < sec / step; k++) {
          game.properTime += step
          game.botClocksPub(step)
          game.updateWar(step, step)
        }
        return Object.values(game.colonies).length
      },
      raceStats: () => {
        const out: Record<string, { colonies: number; systems: number; turrets: number; pop: number; hist: number; extinct: boolean }> = {}
        for (const o of ORIGINS) {
          const cs = Object.values(game.colonies).filter((c) => c.owner === o.id)
          out[o.id] = { colonies: cs.length, systems: new Set(cs.map((c) => c.universe)).size, turrets: cs.reduce((n, c) => n + c.turrets.length, 0), pop: Math.round(cs.reduce((n, c) => n + c.pop, 0)), hist: (game.raceHistory[o.id] ?? []).length, extinct: game.extinct.has(o.id) }
        }
        return out
      },
      raceHistoryOf: (f: string) => game.raceHistory[f as OriginId] ?? [],
      wipeRace: (f: string) => {
        for (const c of Object.values(game.colonies)) if (c.owner === f) delete game.colonies[c.planetId]
        game.sorties = game.sorties.filter((x) => x.by !== f)
        game.checkExtinctPub()
        return game.extinct.has(f as OriginId)
      },
      catalogText: (f: string) => game.raceCatalog(f as OriginId),
      warSave: () => JSON.stringify(game.warSnapshotPub()),
      warLoad: (j: string) => game.warRestorePub(JSON.parse(j)),
      brawlUnits: () => game.units.filter((u) => u.alive && u.brawl).map((u) => ({ b: u.brawl, side: u.side, fac: u.faction, raider: Boolean(u.raider) })),
      addTime: (sec: number) => {
        game.properTime += sec
      },
      collectLoot: (v: number) => game.collectLoot(v),
      lootPositions: () => game.loot.filter((l) => l.alive).map((l) => l.pos.distanceTo(game.pos)),
      stepMap: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n; i++) game.updateMap(dt)
        return game.mode
      },
      shootOutpost: (id: string, dmg: number) => {
        game.updateOutpostGuns(0)
        const spot = game.coreSpots.find((s) => s.c.planetId === id)
        if (!spot) return null
        game.damageOutpost(spot.c, spot.planet, dmg, spot.pos, spot.up)
        const c = game.colonies[id]
        return c ? { hull: c.hull, hullMax: c.hullMax, alive: true } : { hull: 0, hullMax: 0, alive: false }
      },
      flyTo: (id: string, alt = 30) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        const c = game.colonies[id]
        const up = c ? game.worldDir(c.dir, planet, new Vector3()) : new Vector3(0, 1, 0)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, vA.copy(planet.pos).sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        return true
      },
      razedLocked: (id: string) => game.razedLocked(id),
      gotoLoot: () => {
        const l = game.loot.find((x) => x.alive)
        if (!l) return false
        game.pos.copy(l.pos).add(new Vector3(0, 0, 20))
        game.vel.set(0, 0, 0)
        return true
      },
      colonyPop: (id: string) => {
        const c = game.colonies[id]
        return c ? { pop: c.pop, cap: this.capOf(c), level: c.level, store: c.store ?? 0 } : null
      },
      locals: () => game.locals.filter((l) => l.alive).length,
      localsNear: () => {
        const pl = game.footPlanet ?? game.focusPlanet
        if (!pl) return null
        const me = game.pos.clone().sub(pl.pos).normalize()
        return { planet: pl.def.id, layer: game.layer, d: game.locals.filter((l) => l.alive).map((l) => Math.round(Math.acos(Math.max(-1, Math.min(1, l.home.dot(me)))) * pl.def.radius)) }
      },
      memorialNear: () => ({ near: game.nearMemorial(), playing: game.memorialPlaying, prompt: game.dom.prompt.textContent, btn: !document.getElementById('memorial-play')?.classList.contains('hidden') }),
      memorialPlay: () => game.playMemorial(),
      monumentShown: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const mon = planet?.mesh.getObjectByName('monument')
        let vis = Boolean(mon)
        for (let o = mon ?? null; o; o = o.parent) if (!o.visible) vis = false
        return vis
      },
      goMemorial: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const up0 = planet?.village?.userData.monument as Vector3 | undefined
        if (!planet || !up0) return false
        const up = game.worldDir(up0, planet, new Vector3())
        const side = new Vector3(0, 1, 0).cross(up).normalize()
        const at = up.clone().applyAxisAngle(side, 9 / planet.def.radius).normalize()
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(planet.pos).addScaledVector(at, planet.def.radius + 20)
        game.vel.set(0, 0, 0)
        game.land()
        return true
      },
      localForms: () => ({ forms: [...new Set(game.locals.filter((l) => l.alive).map((l) => l.root.userData.form as string))], n: game.locals.filter((l) => l.alive).length }),
      monumentTex: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const mon = planet?.mesh.getObjectByName('monument')
        let loaded = 0
        mon?.traverse((o) => {
          const m = (o as Mesh).material as MeshStandardMaterial | undefined
          if (m?.map?.image && (m.map.image as HTMLImageElement).width > 0 && (o as Mesh).geometry?.type === 'PlaneGeometry') loaded++
        })
        return { loaded: loaded / 2 }
      },
      monumentView: (alt = 6, back = 16) => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const up0 = planet?.village?.userData.monument as Vector3 | undefined
        if (!planet || !up0) return null
        const up = game.worldDir(up0, planet, new Vector3())
        const mon = planet.mesh.getObjectByName('monument')
        const face = new Vector3(0, 0, 1)
        if (mon) mon.getWorldQuaternion(new Quaternion()).copy(mon.getWorldQuaternion(new Quaternion()))
        if (mon) face.applyQuaternion(mon.getWorldQuaternion(new Quaternion())).normalize()
        const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 3)
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(at).addScaledVector(face, back).addScaledVector(up, alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, at.clone().sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        return true
      },
      flyOverCamp: (id: string, alt = 80, off = 0) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        const camp = game.worldDir(game.campOf(planet, new Vector3()), planet, new Vector3())
        if (off > 0) game.offsetDir(camp.clone(), 0.7, off, planet.def.radius, camp)
        game.pos.copy(planet.pos).addScaledVector(camp, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, vA.copy(planet.pos).sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        return true
      },
      planetPos: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? { x: planet.pos.x, y: planet.pos.y, z: planet.pos.z, r: planet.def.radius, landable: planet.def.landable !== false && !planet.def.heat } : null
      },
      stepWorld: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n && game.mode === 'map'; i++) {
          game.clockT += dt
          game.updateMap(dt)
          game.updateBaseBurns(dt)
          if (game.fires.length) game.updateFires(dt)
        }
        return { alive: game.enemies.filter((e) => e.alive).length, fleets: game.fleets.length, layer: game.layer }
      },
      fallInfo: () => {
        const f = game.fall
        return f ? { on: true, giant: f.giant, stage: f.stage, t: f.t, stageT: f.stageT, vig: Boolean(f.vig), vigI: f.vigI, events: f.events.length, dust: Boolean(f.dust), years: f.years } : { on: false }
      },
      openMap: () => {
        game.openMap()
        game.mapTab('sys')
      },
      closeMap: () => must<HTMLElement>('starmap').classList.add('hidden'),
      chaserGap: () => {
        const planet = game.footPlanet
        const list = game.units.filter((u) => u.alive && u.chaser)
        if (!planet || !list.length) return -1
        const me = game.pos.clone().sub(planet.pos).normalize()
        return list.reduce((m, u) => m + game.arc(u.dir, me, planet.def.radius), 0) / list.length
      },
      freePlanet: () => game.planets.find((p) => !p.def.heat && p.def.landable !== false && !p.def.home && !game.colonies[p.def.id])?.def.id ?? null,
      finSkip: (on: boolean) => {
        game.finSkipTest = on
      },
      finJump: (i: number, frac = 0.5) => {
        const f = game.fall
        if (!f) return false
        f.stage = 1
        f.stageT = game.finVigStart(i) + game.finVigDur(i) * frac
        return true
      },
      finDurs: () => Array.from({ length: game.fall?.events.length ?? 0 }, (_, i) => game.finVigDur(i)),
      pursuit: (n: number, fac: string, crew?: number) => {
        const planet = game.footPlanet
        if (!planet) return false
        const r = game.relOf(fac as OriginId)
        r.rel = -80
        r.known = true
        game.followDown(planet, { faction: fac as OriginId, n, crew: crew ?? n * 3, threat: 1 })
        return true
      },
      partyInfo: () => ({
        parties: game.parties.map((p) => ({ phase: p.phase, crew: p.crew, live: p.live, planet: p.planetId, pilot: (p.root.getObjectByName('pilot-lod')?.visible ?? null) as boolean | null })),
        lifts: game.lifts.length,
        air: game.strafe ? game.strafe.ships.length : 0,
        pursuitAir: Boolean(game.strafe?.pursuit),
        chasers: game.units.filter((u) => u.alive && u.chaser).length,
        crewFleets: game.fleets.filter((f) => f.crew !== undefined).map((f) => ({ n: f.count, crew: f.crew, state: f.state, fac: f.faction })),
        combatCrew: game.enemies.some((e) => e.alive) ? game.combatCrew : null,
      }),
      killChasers: (k: number) => {
        let n = 0
        for (const u of game.units) if (u.alive && u.chaser && n < k) {
          u.alive = false
          n++
        }
        return n
      },
      fallStart: (giant: boolean) => {
        const h = game.holes.find((x) => x.kind === 'hole' && (giant ? x.rs > 100 : x.rs <= 100))
        if (!h) return false
        vO1.set(1, 0.2, 0.4).normalize()
        game.pos.copy(h.pos).addScaledVector(vO1, h.rs * (giant ? 1.2 : 1.4))
        game.startFall(h)
        return Boolean(game.fall)
      },
      pacts: () => [...game.botPacts],
      restart: () => game.startRun(),
      sfx: () => ({ ...Object.fromEntries(game.audio.sampleCount), oink: game.audio.oinkCount }),
      stonesN: () => game.stones.length,
      orbitAgas: () => game.orbitAgaInfo(),
      tracersLive: () => game.tracers.live(),
      unitsDbg: () => ({ shipGround: game.shipGround, focus: game.focusPlanet?.def.id ?? null, n: game.units.filter((u) => u.alive).length, pos: game.units.filter((u) => u.alive).slice(0, 4).map((u) => [Math.round(u.root.position.x * 10) / 10, Math.round(u.root.position.y * 10) / 10, Math.round(u.root.position.z * 10) / 10]) }),
      fireDown: (kind: string) => {
        const planet = game.focusPlanet ?? game.planets[0]
        const d = planet.pos.clone().sub(game.pos).normalize()
        game.spawnShot(true, game.pos.clone(), d, 30, kind as ShotKind)
        return game.pos.distanceTo(planet.pos) - planet.def.radius
      },
      firesN: () => game.fires.length,
      avluMix: () => ({ ...game.avluMixNow, near: game.avluHole, duck: game.audio.musicDuck }),
      nearHole: (k: number) => {
        // Dev deliğe ufkun k katı uzaklığa git (kaçamayacağın kadar yakına değil).
        const h = game.holes.find((x) => x.kind === 'hole' && x.rs > 100)
        if (!h) return false
        game.pos.copy(h.pos).add(new Vector3(1, 0.2, 0.4).normalize().multiplyScalar(h.rs * k))
        game.vel.set(0, 0, 0)
        return true
      },
      holesHere: () => game.holes.filter((h) => h.kind === 'hole').map((h) => h.rs),
      forceGroundWar: (id: string, by: string) => {
        const c = game.colonies[id]
        return c ? game.startGroundWar(c, by as OriginId) : false
      },
      groundWarInfo: () => {
        const w = game.groundWar
        const c = w ? game.colonies[w.planetId] : null
        return { on: Boolean(w), landed: Boolean(w?.landed), drop: Boolean(w?.drop), invaders: game.units.filter((u) => u.alive && u.invader).length, defenders: c ? game.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId && u.kind !== 'worker').length : 0 }
      },
      garrisonKinds: () => {
        const by: Record<string, number> = {}
        for (const u of game.units) if (u.alive) by[u.kind] = (by[u.kind] ?? 0) + 1
        return by
      },
      workerJobs: () => game.units.filter((u) => u.alive && u.kind === 'worker').map((u) => u.job ?? ''),
      botStock: () => ({ ...game.botStock }),
      catalogQueue: () => game.catalogQueue.map((x) => x.fac),
      storyText: () => (document.getElementById('story')?.classList.contains('hidden') ? '' : document.getElementById('story-eyebrow')?.textContent ?? ''),
      duelTest: (a: string, b: string) => {
        // İki ırkın filosu yan yana: birbirine girerler.
        const at = game.pos.clone().add(new Vector3(0, 0, -180))
        for (const [fac, x] of [[a, -30], [b, 30]] as const) {
          game.spawnFleet(3, 1, at.clone().add(new Vector3(x, 0, 0)), 'patrol')
          const f = game.fleets[game.fleets.length - 1]
          f.faction = fac as OriginId
          f.talked = true
        }
        return game.fleets.filter((f) => f.faction === a || f.faction === b).map((f) => f.count)
      },
      fleetCounts: (a: string, b: string) => game.fleets.filter((f) => f.faction === a || f.faction === b).map((f) => `${f.faction}:${f.count}`),
      storyShot: () => !document.getElementById('story-shot')?.classList.contains('hidden'),
      encShot: () => !document.getElementById('enc-shot')?.classList.contains('hidden'),
      hoverLocal: (alt: number) => {
        const planet = game.focusPlanet
        const l = game.locals.find((x) => x.alive && !x.boss && !x.friendly)
        if (!planet || !l) return false
        game.pos.copy(planet.pos).addScaledVector(l.home, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        return true
      },
      flashLive: () => game.flash.liveCount(),
      engageDrone: () => {
        const f = game.fleets.find((x) => x.drone)
        if (!f) return false
        f.pos.copy(game.pos).addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 25)
        game.beginCombat(f)
        return true
      },
      fireTracer: () => game.tracers.fire(game.pos, game.pos.clone().add(new Vector3(0, 0, -40)), 0xffffff, 0.1, 0.2),
      raceSeen: () => [...game.raceSeen],
      nativeOf: (id: string) => {
        const p = game.planets.find((x) => x.def.id === id)
        return p ? nativeLook(p.def).id : null
      },
      villagePlanets: () => game.planets.filter((p) => p.def.village && !p.def.home).map((p) => ({ id: p.def.id, village: p.def.village, native: nativeLook(p.def).id })),
      hudHidden: () => [...document.querySelectorAll('.tut-hide')].map((e) => e.id || e.className),
      showStoryNow: () => game.showStory('Katalog · Deneme', 'deneme', 'Anladım', 'gariban'),
      readingOpen: () => game.readingOpen(),
      wing: () => (game.strafe ? game.strafe.ships.length : 0),
      setSilent: (on: boolean) => {
        game.silent = on
      },
      wingDbg: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        return { planet: planet?.def.id, c: Boolean(c), mine: c ? game.mine(c) : null, hostile: c ? game.hostileToPlayer(c.owner) : null, silent: game.silent, vis: game.vis, t: game.strafeT, g: c ? game.wingOf(c) : null }
      },
      clockT: () => game.clockT,
      hitAga: (dmg: number) => {
        const l = game.locals.find((x) => x.alive && x.boss)
        if (!l || !game.footPlanet) return null
        game.hitLocal(l, dmg, game.footPlanet, undefined, 'player')
        return { hull: l.hull, screamed: Boolean(l.screamed), alive: l.alive }
      },
      abandonNow: () => game.abandonColony(),
      giantHole: () => {
        const h = game.holes.find((x) => x.kind === 'hole' && x.rs > 100)
        return h ? { rs: h.rs, gm: h.gm, worms: game.holes.filter((x) => x.kind === 'worm').map((w) => Math.round(w.pos.distanceTo(h.pos))) } : null
      },
      ownWeapons: (ids: WeaponId[]) => {
        game.owned = [...ids]
        game.cmdKey = ''
      },
      gender: (g: 'm' | 'f') => game.setGender(g),
      diploLog: () => game.diploLog.slice(-10),
      localsDebug: () => game.locals.map((l) => ({ boss: Boolean(l.boss), alive: l.alive, hull: l.hull, friendly: l.friendly, d: Math.round(l.root.position.distanceTo(game.pos) * 100) / 100 })),
      steerProbe: (mouseY: number, frames: number, easy: boolean) => {
        const was = game.save.settings.easy
        game.save.settings.easy = easy
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        const fwd = new Vector3()
        const up0 = new Vector3()
        const up1 = new Vector3()
        let maxRoll = 0
        let camFlip = 0
        shipUp(game.quat, up0)
        for (let i = 0; i < frames; i++) {
          game.input.mouseY = mouseY
          game.steer(1 / 60)
          game.input.mouseY = 0
          game.updateCamera(1 / 60)
          shipForward(game.quat, fwd)
          shipUp(game.quat, up1)
          // yuvarlanma değişimi: önceki "yukarı"nın ileri eksen etrafındaki dönüşü
          const a = up0.clone().addScaledVector(fwd, -up0.dot(fwd))
          if (a.lengthSq() > 1e-8) {
            a.normalize()
            const roll = Math.acos(Math.max(-1, Math.min(1, a.dot(up1)))) * 57.3
            maxRoll = Math.max(maxRoll, roll)
          }
          if (game.camera.up.dot(up1) < 0) camFlip++
          up0.copy(up1)
        }
        game.save.settings.easy = was
        shipForward(game.quat, fwd)
        return { maxRollDegPerFrame: Math.round(maxRoll * 100) / 100, cameraUpsideDownFrames: camFlip, noseY: Math.round(fwd.y * 1000) / 1000 }
      },
      routeNextGate: () => (game.route ? game.nextGate(game.universeId, game.route.system) : null),
      hops: (goal: UniId, from?: UniId) => game.hopsTo(goal, from ?? game.universeId),
      cruise: () => Math.round(game.openCap()),
      gates: () => Object.fromEntries((Object.keys(UNIVERSES) as UniId[]).map((id) => [id, UNIVERSES[id].holes.filter((h) => h.kind === 'worm').map((h) => h.to)])),
      radarMode: () => game.radarMode,
      toggleRadar: () => game.toggleRadar(),
      routeHome: () => game.routeHome(),
      villageLife: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const rigs = (planet?.village?.userData.rigs as Rig[] | undefined) ?? []
        return { rigs: rigs.length, visible: rigs.filter((r) => r.root.visible).length }
      },
      shipGap: () => {
        const planet = game.footPlanet
        if (!planet) return null
        return { surface: game.parkedShip.distanceTo(planet.pos) - planet.def.radius, walker: game.parkedShip.distanceTo(game.pos), visual: game.visual.root.position.distanceTo(game.parkedShip) }
      },
      fleetAlt: () => {
        const planet = game.footPlanet
        if (!planet) return null
        return game.fleets.map((f) => f.pos.distanceTo(planet.pos) - planet.def.radius)
      },
      skyOnCamera: () => game.sky.position.distanceTo(game.camera.position) < 1e-6,
      mapLimit: () => game.mapLimit,
      landOnId: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        // Yerliler kalıcı ve kamplarında yaşar: test, kampın yakınına iner (gerçek oyunda nereye inersen oraya).
        const pop = game.ensurePop(planet)
        const up = new Vector3(0, 1, 0)
        if (pop.some((l) => l.alive)) game.offsetDir(game.worldDir(pop[0].camp, planet, new Vector3()), 0.5, 12, planet.def.radius, up)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 14)
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      giveEnergy: (n: number) => {
        game.energy += n
        game.ore += Math.round(n / 20)
        game.crystal += Math.round(n / 100)
      },
      setLevel: (level: number, fillPop = true) => {
        const c = game.colonyHere()
        const planet = game.footPlanet
        if (!c || !planet) return false
        c.level = level
        c.hullMax = coreHullMax(level)
        c.hull = c.hullMax
        if (fillPop) c.pop = settlerCap(level, c.turrets.length)
        game.attachColony(c, planet)
        return true
      },
      botColonies: () =>
        Object.values(game.colonies)
          .filter((c) => !game.mine(c))
          .map((c) => ({ id: c.planetId, owner: c.owner, level: c.level, turrets: c.turrets.length, universe: c.universe })),
      conquer: () => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c || game.mine(c)) return false
        const R = planet.def.radius
        for (let i = 0; i < 400 && game.colonyHere(); i++) {
          const core = game.worldDir(c.dir, planet, new Vector3())
          const d = game.offsetDir(core, 0.7, 4.6, R, new Vector3())
          game.pos.copy(planet.pos).addScaledVector(d, R + game.footAlt)
          game.footForward.copy(core).addScaledVector(d, -d.dot(core)).normalize()
          game.hull = 100
          game.shield = 52
          game.punchCd = 0
          game.input.mouseDown = true
          game.updateFoot(1 / 60)
          game.input.mouseDown = false
        }
        return !game.colonyHere()
      },
      foundBase: () => game.foundBase(),
      squadAction: () => game.squadAction(),
      landHere: () => game.land(),
      landBase: () => game.land(true),
      squadInfo: () => {
        const ground = game.units.filter((u) => u.alive && u.squad)
        const c = game.colonyHere()
        return {
          ship: game.squad.length,
          ground: ground.length,
          heroes: (game.layer === 'ship' ? game.squad.map((m) => m.kind) : ground.map((u) => u.kind)).filter((k) => isHero(k)).length,
          escorts: game.escorts.length,
          escortGap: game.escorts.length ? Math.round(Math.max(...game.escorts.map((e) => e.position.distanceTo(game.pos)))) : 0,
          invader: ground.some((u) => u.invader),
          colony: c ? { owner: c.owner, mine: game.mine(c), pop: c.pop, cap: game.capOf(c), hull: c.hull, besieged: Boolean(c.besieged), turrets: c.turrets.filter((t) => t.alive).length, units: game.units.filter((u) => u.alive && u.colonyId === c.planetId && !u.invader).length } : null,
          locals: game.locals.filter((l) => l.alive).length,
          ready: document.body.classList.contains('squad-ready'),
          chip: document.getElementById('squad-flag')?.textContent ?? '',
        }
      },
      toShip: () => {
        const planet = game.footPlanet
        if (!planet) return false
        const d = new Vector3().copy(game.parkedShip).sub(planet.pos).normalize()
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + game.footAlt)
        return true
      },
      toCore: (gap = 5) => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return false
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 0.7, gap, planet.def.radius, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + game.footAlt)
        return true
      },
      killLocals: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        let n = 0
        for (const l of game.locals) {
          if (!l.alive || l.friendly) continue
          game.hitLocal(l, 9999, planet, undefined, 'player')
          n++
        }
        return n
      },
      weakenDefenders: () => {
        const c = game.colonyHere()
        if (!c) return 0
        let n = 0
        for (const u of game.units) {
          if (u.alive && !u.invader && u.colonyId === c.planetId) {
            u.hull = 1
            u.cool = Math.max(u.cool, 1.5)
            n++
          }
        }
        for (const t of c.turrets) if (t.alive) {
          t.hull = 1
          t.cool = Math.max(t.cool, 1.5)
        }
        // Yedek nüfus da tükenir (kademeli savunmalı yurtlarda testin ekibi yetişebilsin).
        if (!game.mine(c)) c.pop = Math.min(c.pop, n)
        return n
      },
      questInfo: () => ({ idx: game.questIdx, id: game.quest().id, title: document.getElementById('q-title')?.textContent ?? '', route: game.route, mark: !document.getElementById('quest-mark')?.classList.contains('hidden') }),
      questSet: (i: number) => game.questStart(i, true),
      airtime: () => {
        if (game.layer !== 'foot') return -1
        for (let i = 0; i < 30; i++) game.updateFoot(1 / 60)
        game.jumpBuf = 99
        let n = 0
        game.updateFoot(1 / 60)
        while (!game.grounded && n < 3600) {
          game.updateFoot(1 / 60)
          n++
        }
        return n / 60
      },
      walkInto: () => {
        // En yakın yapının merkezine doğru 6 sn yürü; sonunda yapının çarpışma dairesinin dışında mıyız?
        const planet = game.footPlanet
        if (!planet || !planet.features.length) return null
        const f = planet.features[0]
        const R = planet.def.radius
        const w = f.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const start = w.clone()
        game.slideAway(start, w, f.r * R + 12, R)
        game.pos.copy(planet.pos).addScaledVector(start, R + game.footAlt)
        for (let i = 0; i < 360; i++) {
          const d = game.pos.clone().sub(planet.pos).normalize()
          const want = w.clone().addScaledVector(d, -w.dot(d)).normalize()
          game.footView.copy(want)
          game.footForward.copy(want)
          game.input.stickY = 1
          game.updateFoot(1 / 60)
        }
        game.input.stickY = 0
        const d = game.pos.clone().sub(planet.pos).normalize()
        return { gap: (d.angleTo(w) - f.r) * R, r: f.r * R }
      },
      nativeShot: (id: string) => {
        // Gemiden kalıcı bir yerliye ateş (Ağa değil; bir atışta düşen sıradan yerli).
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return null
        game.setFocus(planet)
        const local = game.locals.find((l) => l.alive && !l.boss && !l.friendly)
        if (!local) return { before: game.nativesLeftOf(planet), after: -1 }
        const before = game.nativesLeftOf(planet)
        const at = local.root.position.clone().addScaledVector(local.home, 1)
        const from = at.clone().addScaledVector(local.home, 30)
        game.pos.copy(from).addScaledVector(local.home, 4)
        game.spawnShot(true, from, local.home.clone().negate(), 20, 'laser')
        for (let i = 0; i < 20; i++) game.updateShots(1 / 60)
        return { before, after: game.nativesLeftOf(planet) }
      },
      nativesLeft: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? game.nativesLeftOf(planet) : -1
      },
      camProbe: (frames: number, turn: number) => {
        // Gemi hızla döner; kamera-gemi uzaklığı ve kare başına kamera sıçraması ölçülür.
        game.camMode = 'chase'
        let maxJump = 0
        let minD = 1e9
        let maxD = 0
        const prev = game.camera.position.clone()
        for (let i = 0; i < frames; i++) {
          const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn * (i % 40 < 20 ? 1 : -1))
          game.quat.premultiply(q)
          game.updateCamera(1 / 60)
          const d = game.camera.position.distanceTo(game.pos)
          minD = Math.min(minD, d)
          maxD = Math.max(maxD, d)
          if (i > 0) maxJump = Math.max(maxJump, game.camera.position.distanceTo(prev))
          prev.copy(game.camera.position)
        }
        return { maxJump, minD, maxD }
      },
      toWorm: () => {
        const worm = game.holes.find((h) => h.kind === 'worm' && h.to)
        if (!worm) return null
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.transitionLock = 0
        game.pos.copy(worm.pos)
        return game.hazards()
      },
      shipMark: () => !document.getElementById('ship-mark')?.classList.contains('hidden'),
      routeInfo: () => game.route,
      talkedRecently: (fac: string) => game.talkedRecently(fac as OriginId),
      rollProbe: (frames: number) => {
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        const up0 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        game.input.keys.add('KeyQ')
        for (let i = 0; i < frames; i++) game.steer(1 / 60)
        game.input.keys.delete('KeyQ')
        const up1 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        for (let i = 0; i < 120; i++) game.steer(1 / 60)
        const up2 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        return { rolled: up0.angleTo(up1), drift: up1.angleTo(up2) }
      },
      cockpitLag: () => {
        game.camMode = 'cockpit'
        game.mode = 'map'
        game.layer = 'ship'
        game.vel.set(0, 0, -150)
        game.pos.add(new Vector3(0, 0, -2.5))
        game.updateCamera(1 / 60)
        const want = game.pos.clone().addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 0.22).addScaledVector(new Vector3(0, 1, 0).applyQuaternion(game.quat), 0.36)
        game.vel.set(0, 0, 0)
        return game.camera.position.distanceTo(want)
      },
      unitTilt: () => {
        let worst = 1
        for (const u of game.units) {
          if (!u.alive) continue
          const up = new Vector3(0, 1, 0).applyQuaternion(u.root.quaternion)
          worst = Math.min(worst, up.dot(u.dir))
        }
        return worst
      },
      parkedAlt: () => {
        const planet = game.footPlanet
        if (!planet) return -1
        return game.parkedShip.distanceTo(planet.pos) - planet.def.radius
      },
      clickNearShip: () => {
        game.input.mouseDown = true
        game.clickWas = false
        game.tryPunch()
        game.input.mouseDown = false
        return game.mode
      },
      depositAudit: () => {
        const bad: string[] = []
        let total = 0
        for (const uid of Object.keys(UNIVERSES) as UniId[]) {
          game.layoutUniverse(uid)
          for (const p of game.planets) {
            if (p.def.landable === false || p.def.heat) continue
            total++
            if (p.deposits.length < 2) bad.push(`${uid}/${p.def.name}(${p.look.biome}):${p.deposits.length}`)
          }
        }
        return { total, bad }
      },
      depositInfo: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? { n: planet.deposits.length, beams: planet.deposits.filter((d) => d.obj.getObjectByName('beam')).length } : null
      },
      objective: () => {
        const o = game.objectiveSpot()
        return o ? { local: o.local, d: o.pos.distanceTo(game.pos) } : null
      },
      depMark: () => !document.getElementById('dep-mark')?.classList.contains('hidden'),
      fxCount: () => game.fx.count,
      fxMade: () => game.fx.made,
      perf: () => {
        let objs = 0
        game.scene.traverse(() => objs++)
        const info = game.renderer.info
        return { objs, geo: info.memory.geometries, tex: info.memory.textures, calls: info.render.calls, fx: game.fx.count, pr: game.pr, fps: Math.round(game.fps) }
      },
      dodgeTest: () => {
        game.mode = 'map'
        game.layer = 'ship'
        game.dodgeCd = 0
        game.dodge()
        const h0 = game.hull + game.shield
        game.hurtPlayer(30)
        return { dodgeT: game.dodgeT, lost: h0 - (game.hull + game.shield) }
      },
      cycleTarget: () => {
        game.cycleTarget()
        return Boolean(game.pickedTarget)
      },
      escortOrder: (o: string) => {
        game.setEscortOrder(o as 'takip' | 'saldir' | 'koru')
        return game.escortOrder
      },
      musicState: () => ({ music: Boolean(game.audio.music), on: game.audio.musicOn }),
      district: (id: string) => {
        const c = game.colonies[id]
        if (!c?.root) return null
        return c.root.children.filter((o) => o.name.startsWith('bina-')).map((o) => o.name)
      },
      baseMark: () => !document.getElementById('base-mark')?.classList.contains('hidden'),
      flyOver: (id: string, arc: number, alt = 40) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 1.1, arc, planet.def.radius, new Vector3())
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        return true
      },
      coreBlocks: () => {
        const c = game.colonyHere()
        return ((c?.core?.userData.blocks as unknown[]) ?? []).length
      },
      walkToCore: () => {
        // Çekirdeğe doğru 8 sn yürü: anıtın gerçek sınırında durmalı (cam kulenin içine girmemeli).
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const R = planet.def.radius
        const blocks = (c.core?.userData.blocks as { dir: Vector3; r: number }[]) ?? []
        const big = blocks[0]
        if (!big) return null
        const w = big.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const start = w.clone()
        game.slideAway(start, w, big.r + 14, R)
        game.pos.copy(planet.pos).addScaledVector(start, R + game.footAlt)
        for (let i = 0; i < 480; i++) {
          const d = game.pos.clone().sub(planet.pos).normalize()
          const want = w.clone().addScaledVector(d, -w.dot(d)).normalize()
          game.footView.copy(want)
          game.footForward.copy(want)
          game.input.stickY = 1
          game.updateFoot(1 / 60)
        }
        game.input.stickY = 0
        const d = game.pos.clone().sub(planet.pos).normalize()
        return { gap: d.angleTo(w) * R - big.r, r: big.r }
      },
      plazaCap: () => {
        const c = game.colonyHere()
        return Boolean(c?.core?.getObjectByName('plaza-cap')) && Boolean(c?.core?.getObjectByName('plaza-skirt'))
      },
      warWith: (fac: string) => {
        const r = game.relOf(fac as OriginId)
        r.known = true
        r.rel = -70
        r.cool = 0
        game.openDiplo()
        return [...document.querySelectorAll('#diplo-list button')].map((b) => b.textContent)
      },
      hurtShip: (dmg: number) => {
        game.hurtPlayer(dmg)
        return game.shipShake
      },
      vitals: () => ({ hp: game.hp, hpMax: game.hpMax, hull: game.hull, hullMax: game.hullMax, label: document.getElementById('hull-lbl')?.textContent ?? '' }),
      setHp: (n: number) => {
        game.hp = n
      },
      repairNow: () => game.repairShip(),
      footHurtNow: (n: number) => game.footHurt(n),
      footHealNow: (sec: number) => {
        game.hitCd = 0
        for (let i = 0; i < sec * 10; i++) game.footHeal(0.1, 0)
        return game.hp
      },
      god: (on: boolean) => {
        game.god = on
      },
      setHullFrac: (k: number) => {
        game.hull = game.hullMax * k
      },
      solar: () => ({ gain: game.solarGain, heat: game.heat }),
      solarCharge: (seconds: number, altK: number) => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        const sun = game.planets.find((p) => p.def.heat)
        if (!sun) return null
        game.pos.copy(sun.pos).add(new Vector3(0, sun.def.radius * (1 + altK), 0))
        game.vel.set(0, 0, 0)
        game.hull = game.hullMax
        game.shield = game.shieldMax
        const e0 = game.energy
        for (let i = 0; i < Math.round(seconds * 60) && game.hull > 15; i++) game.applyHeat(1 / 60)
        return { gained: game.energy - e0, hull: game.hull, shield: game.shield, heat: game.heat }
      },
      coreGap: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return -1
        return game.arc(game.worldDir(c.dir, planet, new Vector3()), game.pos.clone().sub(planet.pos).normalize(), planet.def.radius)
      },
      villageVisible: (id: string) => Boolean(game.planets.find((p) => p.def.id === id)?.village?.visible),
      partCost: (tier: number) => game.partCost(tier),
      forceRaid: () => {
        game.raidT = 0
        game.raidTick(0.016)
        return game.raid ? { ...game.raid } : null
      },
      raidInfo: () => (game.raid ? { ...game.raid } : null),
      spawnTrainers: (n: number) => {
        game.spawnHomePatrols(n)
        game.homePatrols += n
      },
      homeSmallFleets: () => game.fleets.filter((f) => f.small).length,
      roles: () => game.enemies.filter((e) => e.alive).map((e) => e.role ?? (e.giant ? 'dev' : 'normal')),
      cockpitFire: () => {
        game.camMode = 'cockpit'
        game.applyPresentation()
        game.firePrimary()
        return [...game.ckFire]
      },
      beaconCount: () => document.querySelectorAll('#beacons > *').length,
      tutorial: (gates: boolean, brief: boolean) => {
        game.testGates = gates
        game.testBrief = brief
        // Eski testler gemide başlar: eğitim kapıları kapalıysa evdeki yaya başlangıçtan gemiye bin.
        if (!gates && game.layer === 'foot' && game.mode === 'map') {
          game.board()
          game.fading = false
        }
      },
      briefingOn: () => game.briefing,
      briefDbg: () => ({ p: game.briefPending, t: game.briefT, guide: game.save.settings.guide, tb: game.testBrief, mode: game.mode, enc: Boolean(game.encounter), fading: game.fading, en: game.enemies.filter((e) => e.alive).length, photo: game.photo }),
      closeBriefing: () => game.closeBriefing(),
      noTalk: (on: boolean) => {
        game.noTalk = on
      },
      clearFleetsNow: () => {
        game.clearFleets()
        game.encounter = null
        document.getElementById('encounter')?.classList.add('hidden')
      },
      toDeposit: () => {
        const planet = game.footPlanet
        const d = planet?.deposits.find((x) => x.left > 0)
        if (!planet || !d) return null
        // Yatağın biraz yanına koy (dünya yönü = yerel yön × gezegen dönüşü).
        const w = d.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const side = new Vector3(0, 1, 0).cross(w)
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
        w.addScaledVector(side.normalize(), 1.5 / planet.def.radius).normalize()
        game.pos.copy(planet.pos).addScaledVector(w, planet.def.radius + game.footAlt)
        return { kind: d.kind, left: d.left, near: Boolean(game.nearDeposit(planet)) }
      },
      mineHit: () => {
        const planet = game.footPlanet
        if (!planet) return null
        const ok = game.mineDeposit(planet)
        return { ok, ore: game.ore, crystal: game.crystal }
      },
      envoyInfo: () => {
        const f = game.fleets.find((x) => x.envoy)
        return f ? { fac: f.faction ?? null, state: f.state, dist: Math.round(f.pos.distanceTo(game.pos)), stance: f.faction ? stance(game.relOf(f.faction)) : null, hailT: f.hailT ?? null } : null
      },
      /** Elçiyi yanına getir, I ile konuş. */
      talkEnvoy: () => {
        const f = game.fleets.find((x) => x.envoy)
        if (!f) return false
        f.pos.copy(game.pos).add(new Vector3(0, 0, -12))
        game.openEncounter(f)
        return Boolean(game.encounter)
      },
      liftPilots: () => game.lifts.map((l) => (l.root.getObjectByName('pilot-lod')?.visible ?? null) as boolean | null),
      warAll: () => {
        for (const o of ORIGINS) if (o.id !== game.originId) game.relOf(o.id).rel = -80
      },
      encounterNow: (fac: string) => {
        if (game.layer !== 'ship') game.board()
        shipForward(game.quat, vA)
        const f = game.spawnFleet(2, 0.6, game.pos.clone().addScaledVector(vA, 20), 'hunt')
        f.faction = fac as OriginId
        game.openEncounter(f)
        return Boolean(game.encounter)
      },
      encounterPick: (c: string) => {
        game.encounterChoose(c as Choice)
        return { open: Boolean(game.encounter), mode: game.mode, fights: game.enemies.filter((e) => e.alive).length }
      },
      relOf: (fac: string) => ({ ...game.relOf(fac as OriginId), stance: stance(game.relOf(fac as OriginId)) }),
      diploOpen: () => {
        game.openDiplo()
        return document.querySelectorAll('#diplo-list .diplo-card').length
      },
      vassalTry: (fac: string, mine: number) => {
        // Test: oyuncuya sahte koloni sayısı vermek yerine ilişkiyi doğrudan dener.
        const r = game.relOf(fac as OriginId)
        r.known = true
        r.cool = 0
        r.rel = 40
        const real = game.colonyCount
        game.colonyCount = () => mine
        game.renderDiplo()
        const btn = [...document.querySelectorAll<HTMLButtonElement>('#diplo-list button')].find((b) => b.textContent?.startsWith('Sömürge yap'))
        const rnd = Math.random
        Math.random = () => 0
        btn?.click()
        Math.random = rnd
        game.colonyCount = real
        return { found: Boolean(btn), disabled: btn?.disabled ?? null, vassal: Boolean(r.vassal), stance: stance(r) }
      },
      diploTick: (sec: number) => {
        game.tickDiplo(sec)
        return { energy: game.energy, ore: game.ore }
      },
      photo: (on: boolean) => {
        if (on) game.openPhoto()
        else game.closePhoto()
        return { photo: game.photo, body: document.body.classList.contains('photo') }
      },
      questGo: (id: string) => game.questStart(QUESTS.findIndex((q) => q.id === id), true),
      questIds: () => QUESTS.map((q) => q.id),
      setRes: (energy: number, ore: number, crystal: number) => {
        game.energy = energy
        game.ore = ore
        game.crystal = crystal
      },
      partsInfo: () => ({ up: { ...game.up }, parts: [...game.parts], hullMax: game.hullMax, shieldMax: game.shieldMax, weaponMul: game.weaponMul, engineMul: game.engineMul, stealthMul: game.stealthMul, ore: game.ore, crystal: game.crystal, energy: game.energy, fx: Boolean(game.visual?.root.getObjectByName('parts-fx')) }),
      buyPart: (slot: string, pick: number) => {
        const opts = nextOptions(game.originId, slot as UpId, game.up[slot as UpId])
        const part = opts[Math.min(pick, opts.length - 1)]
        return part ? game.buy(slot as UpId, part.id) : false
      },
      openUpgradesNow: () => {
        game.mode = 'upgrade'
        game.renderUpgrades()
      },
      useSkill: () => {
        if (game.footPlanet) game.useSkill(game.footPlanet)
        return { cd: game.skillCd, t: game.skillT }
      },
      skillReset: () => {
        game.skillCd = 0
      },
      colonyOrder: (o: string) => game.setColonyOrder(o as ColonyOrder),
      squadOrder: (o: string) => game.setSquadOrder(o as SquadOrder),
      groundInfo: () => ({
        hunters: game.units.filter((u) => u.alive && u.hunter).length,
        guards: game.units.filter((u) => u.alive && u.guard).length,
        strafe: Boolean(game.strafe),
        squad: game.units.filter((u) => u.alive && u.squad).map((u) => ({ kind: u.kind, d: game.footPlanet ? game.arc(u.dir, game.pos.clone().sub(game.footPlanet.pos).normalize(), game.footPlanet.def.radius) : -1 })),
      }),
      strafeNow: () => {
        game.strafeT = 0
        return true
      },
      questNowText: () => document.getElementById('q-now')?.textContent ?? '',
      skillBannerText: () => (document.getElementById('skill-banner')?.classList.contains('hidden') ? '' : document.getElementById('skill-banner')?.textContent ?? ''),
      fleetMeet: (fac: string) => {
        // Bu ırkın bir filosunu yanına getir (karşılaşma ya da doğrudan savaş).
        game.spawnFleet(3, 1, game.pos.clone().add(new Vector3(0, 0, -60)), 'hunt')
        const f = game.fleets[game.fleets.length - 1]
        if (f) {
          f.faction = fac as OriginId
          f.talked = false
          f.scout = false
        }
        return Boolean(f)
      },
      encounterOpen: () => Boolean(game.encounter),
      ordersOpen: (v: boolean) => game.toggleOrders(v),
      ordersHtml: () => game.dom.orderList.innerHTML.length,
      orderSpots: () => {
        const planet = game.footPlanet
        const c = game.colonyHere(planet)
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const R = planet.def.radius
        return game.units.filter((u) => u.alive && !u.invader && !u.squad && u.colonyId === c.planetId).map((u) => ({ d: game.arc(u.dir, core, R), g: u.goal ? game.arc(u.goal, core, R) : -1 }))
      },
      capOf: () => Object.values(game.colonies).map((c) => (c ? { id: c.planetId, cap: game.capOf(c), base: settlerCap(c.level, c.turrets.length) } : null)),
      spawnScout: () => {
        const f = game.spawnScout()
        return { id: f.id, faction: f.faction, dist: f.pos.distanceTo(game.pos) }
      },
      fallTest: (id: string, alt: number, n = 4) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return null
        const at = planet.pos.clone().add(new Vector3(0, planet.def.radius + alt, 0))
        let live = 0
        for (let k = 0; k < 5 && !live; k++) live = game.crewFall(at, 'mars', n)
        return { live, fallen: game.fallen.length }
      },
      invaders: () => game.units.filter((u) => u.alive && u.invader).map((u) => ({ hull: u.hull, max: u.hullMax, faction: u.faction })),
      dfInfo: () => ({ on: game.darkForestOn, cine: Boolean(game.cine), title: document.getElementById('cine-title')?.textContent ?? '', cap: document.getElementById('cine-cap')?.textContent ?? '' }),
      darkForestNow: () => game.darkForest(),
      setDarkForest: (on: boolean) => {
        game.darkForestOn = on
      },
      scanReport: () => ({ shown: !document.getElementById('scan-panel')?.classList.contains('hidden'), text: document.getElementById('scan-panel')?.textContent ?? '', exposed: game.exposedT, vis: game.vis }),
      lockToggle: () => {
        game.toggleLock()
        return { lock: game.lockOn, target: Boolean(game.pickedTarget?.alive) }
      },
      speedNow: () => ({ speed: game.vel.length(), fwd: game.vel.dot(new Vector3(0, 0, -1).applyQuaternion(game.quat)) }),
      wellMerge: () => {
        const e = game.enemies.find((x) => x.alive)
        const slot = game.enemyWells.find((w) => !w.alive) ?? game.enemyWells[0]
        if (!e || !slot) return null
        game.wellPos.copy(game.pos).add(new Vector3(0, 0, -60))
        game.wellLife = 4.6
        game.wellMesh.visible = true
        game.wellMesh.position.copy(game.wellPos)
        slot.owner = e
        slot.pos.copy(game.wellPos).add(new Vector3(6, 0, 0))
        slot.life = 3
        slot.size = 1
        slot.alive = true
        slot.mesh.visible = true
        const before = slot.size ?? 1
        for (let i = 0; i < 10; i++) game.updateWell(1 / 60)
        return { before, after: slot.size ?? 1, life: slot.life, alive: slot.alive }
      },
      launchNow: () => {
        game.launchT = 0
        const n0 = game.fleets.length
        game.botLaunch(0.01)
        return { added: game.fleets.length - n0, factions: game.fleets.map((f) => f.faction ?? '') }
      },
      crew: (want?: number | null) => {
        if (want !== undefined) game.squadWant = want
        return { cap: game.crewCap(), want: game.squadWant }
      },
      cmdStrip: () => ({ shown: !document.getElementById('cmd-strip')?.classList.contains('hidden'), text: document.getElementById('cmd-strip')?.textContent ?? '', buttons: document.querySelectorAll('#cmd-strip button').length }),
      escortAiInfo: () => game.escortAi.map((a) => ({ target: Boolean(a.target?.alive), side: a.side })),
      garibanInfo: () => ({ planet2: game.questPlanet2, fleets: game.fleets.filter((f) => f.gariban).map((f) => ({ planet: f.gariban, count: f.count, dist: f.pos.distanceTo(game.pos) })), fight: game.garibanFight }),
      flyToGariban: (gap: number) => {
        const f = game.fleets.find((x) => x.gariban)
        if (!f) return false
        vA.subVectors(game.pos, f.pos).normalize()
        game.pos.copy(f.pos).addScaledVector(vA, gap)
        game.vel.set(0, 0, 0)
        return true
      },
      scoutInfo: () => game.fleets.filter((f) => f.scout).map((f) => ({ state: f.state, dist: f.pos.distanceTo(game.pos), revealed: f.revealed })),
      flyToScout: (gap: number) => {
        const f = game.fleets.find((x) => x.scout)
        if (!f) return false
        vA.subVectors(game.pos, f.pos).normalize()
        game.pos.copy(f.pos).addScaledVector(vA, gap)
        game.vel.set(0, 0, 0)
        game.vis = 0
        return true
      },
      homeId: () => game.homePlanetId(),
      footKids: () => (game.footPlanet ? game.footPlanet.mesh.children.map((c) => `${c.name || c.type}:${c.visible}:${c.children.length}`) : []),
      hideKid: (i: number) => {
        const c = game.footPlanet?.mesh.children[i]
        if (c) c.visible = false
      },
      counts: () => ({ floats: game.floats.length, booms: game.booms.length, units: game.units.length, alive: game.units.filter((u) => u.alive).length, feed: game.feedItems.length, dom: document.querySelectorAll('*').length, scene: game.scene.children.length, map: game.mapRoot.children.length }),
      skipRender: (on: boolean) => {
        game.skipRender = on
      },
      gpuInfo: () => ({ ...game.renderer.info.memory, programs: game.renderer.info.programs?.length ?? 0 }),
      sceneCount: () => {
        let n = 0
        game.scene.traverse(() => n++)
        return { objects: n, units: game.units.length, alive: game.units.filter((u) => u.alive).length, locals: game.locals.length }
      },
      selLook: (which: 'cherub' | 'gariban' | 'boss' | null) => {
        if (game.selOverride) game.selOverride.root.removeFromParent()
        game.selOverride = which ? buildCreature(which === 'cherub' ? CHERUB_LOOK : which === 'boss' ? GARIBAN_BOSS_LOOK : GARIBAN_LOOK) : null
        if (game.selOverride) game.scene.add(game.selOverride.root)
      },
      selAttack: (p: number, yaw = 0) => {
        game.selAttackP = p
        game.selYaw = yaw
        game.selSpin = 0
        game.selDrag = true
      },
      walkQuest: (n: number) => {
        game.input.stickY = 1
        for (let i = 0; i < n; i++) {
          game.updateFoot(1 / 60)
          game.questTick(1 / 60)
        }
        game.input.stickY = 0
        return { id: game.quest().id, walk: game.questWalk }
      },
      setStick: (x: number, y: number) => {
        game.input.stickX = x
        game.input.stickY = y
      },
      shipFwd: () => {
        const v = new Vector3(0, 0, -1).applyQuaternion(game.quat)
        return [v.x, v.y, v.z]
      },
      loreOn: () => document.getElementById('lore-card')?.classList.contains('on') ?? false,
      discovered: () => game.discovered.map((d) => d.id),
      feedCount: () => game.feedItems.length,
      hitmarkOn: () => document.getElementById('hitmark')?.classList.contains('on') ?? false,
      weakenCore: (hull: number) => {
        const c = game.colonyHere()
        if (!c) return false
        c.hull = Math.min(c.hull, hull)
        return true
      },
      wildPlanet: () => {
        const p = game.planets.find((x) => x.def.landable !== false && !x.def.heat && !game.colonies[x.def.id] && !game.cleared.has(x.def.id) && !x.def.home)
        return p ? p.def.id : null
      },
      placeTurret: () => game.placeTurret(),
      baseAction: () => game.baseAction(),
      callWave: () => game.callWave(),
      selProbeOff: () => {
        return 0
      },
      selProbe: () => {
        const rig = game.selCreatures[game.originId]
        const a = rig ? rig.root.position.clone().project(game.camera) : null
        const b = game.visual.root.position.clone().project(game.camera)
        return { cam: game.camera.position.toArray(), fov: game.camera.fov, view: game.camera.view, creature: a && [a.x, a.y, a.z], ship: [b.x, b.y, b.z], shipPos: game.visual.root.position.toArray(), shipScale: game.visual.root.scale.x, vis: game.visual.root.visible }
      },
      screenOf: () => {
        const v = game.pos.clone().project(game.camera)
        return { x: v.x, y: v.y }
      },
      stepGround: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n; i++) {
          game.clockT += dt
          game.updatePlanets(dt)
          if (game.layer === 'foot') game.updateFoot(dt)
          // Gerçek döngüdeki gibi: nüfus büyümesi ve koloni geliri accrueIncome'da işler.
          game.accrueIncome(dt)
        }
        return { hull: game.hull, shield: game.shield, alive: game.units.filter((x) => x.alive && game.hostileToPlayer(x.faction)).length }
      },
      faceNearest: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        let best: Vector3 | null = null
        let bd = 1e9
        for (const i of game.units) {
          if (!i.alive || !game.hostileToPlayer(i.faction)) continue
          const d = i.root.position.distanceTo(game.pos)
          if (d < bd) {
            bd = d
            best = i.dir
          }
        }
        if (!best) return 0
        vA.copy(game.pos).sub(planet.pos).normalize()
        game.footForward.copy(best).addScaledVector(vA, -vA.dot(best))
        if (game.footForward.lengthSq() < 1e-9) return bd
        game.footForward.normalize()
        return bd
      },
      approachLocal: (gap = 2) => {
        const planet = game.footPlanet
        const l = game.locals.find((x) => x.alive)
        if (!planet || !l) return false
        const R = planet.def.radius
        const side = new Vector3().crossVectors(l.home, AXIS_X)
        if (side.lengthSq() < 1e-6) side.crossVectors(l.home, AXIS_Y)
        side.normalize()
        const phi = gap / R
        const d = l.home.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, Math.sin(phi)).normalize()
        game.pos.copy(planet.pos).addScaledVector(d, R + game.footAlt)
        game.footForward.copy(l.home).addScaledVector(d, -d.dot(l.home)).normalize()
        return true
      },
      punch: () => {
        game.punchCd = 0
        game.input.mouseDown = true
        game.updateFoot(1 / 60)
        game.input.mouseDown = false
        return game.units.filter((x) => x.alive && game.hostileToPlayer(x.faction)).length
      },
      groundOverlap: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        const pts: { p: Vector3; r: number }[] = [{ p: game.pos.clone(), r: 0.8 }]
        for (const l of game.locals) if (l.alive) pts.push({ p: l.root.position.clone(), r: 0.8 })
        for (const i of game.units) if (i.alive) pts.push({ p: i.root.position.clone(), r: i.spec.radius })
        let worst = 0
        for (let a = 0; a < pts.length; a++) {
          for (let b = a + 1; b < pts.length; b++) {
            const gap = pts[a].p.distanceTo(pts[b].p)
            worst = Math.max(worst, pts[a].r + pts[b].r - gap)
          }
        }
        return worst
      },
      landOn: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        // Yerliler kalıcı ve kamplarında yaşar: test, kampın yakınına iner (gerçek oyunda nereye inersen oraya).
        const pop = game.ensurePop(planet)
        const up = new Vector3(0, 1, 0)
        if (pop.some((l) => l.alive)) game.offsetDir(game.worldDir(pop[0].camp, planet, new Vector3()), 0.5, 12, planet.def.radius, up)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 14)
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      board: () => game.board(),
      measureHop: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return 0
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.pos.copy(planet.pos).add(new Vector3(0, planet.def.radius + 14, 0))
        game.vel.set(0, 0, 0)
        if (!game.land()) return 0
        game.jumpBuf = planet.def.jump
        let peak = game.footAlt
        for (let i = 0; i < 480; i++) {
          game.updateFoot(1 / 60)
          peak = Math.max(peak, game.footAlt)
          if (i > 8 && game.grounded) break
        }
        return peak
      },
      walk: (sec: number) => {
        const planet = game.footPlanet
        if (!planet) return { angle: 0, alt: 0 }
        const start = game.pos.clone().sub(planet.pos).normalize()
        game.input.keys.add('KeyW')
        const steps = Math.max(1, Math.round(sec * 60))
        for (let i = 0; i < steps; i++) game.updateFoot(1 / 60)
        game.input.keys.delete('KeyW')
        const end = game.pos.clone().sub(planet.pos).normalize()
        const dot = clamp(start.dot(end), -1, 1)
        return { angle: Math.acos(dot), alt: game.pos.distanceTo(planet.pos) - planet.def.radius, pois: game.pois.length }
      },
      setVitals: (hull: number, shield: number, cd1: number, cd2: number) => {
        game.hull = hull
        game.shield = shield
        game.cd1 = cd1
        game.cd2 = cd2
      },
      cycle: () => game.cycleWeapon(),
      setMobile: (on: boolean) => {
        game.mobileCam = on
      },
      simChase: () => {
        game.mode = 'map'
        game.layer = 'ship'
        game.camMode = 'chase'
        game.holdPose = true
        game.pos.set(30, 16, 40)
        game.vel.set(0, 0, -200)
        quatFromForward(game.quat, vA.set(0, 0, -1))
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        const step = (n: number) => {
          for (let i = 0; i < n; i++) {
            game.pos.addScaledVector(game.vel, 1 / 60)
            game.visual.root.position.copy(game.pos)
            game.updateCamera(1 / 60)
          }
        }
        step(50)
        qA.setFromAxisAngle(AXIS_Y, 1.5)
        game.quat.multiply(qA)
        game.vel.set(0, 0, -1).applyQuaternion(game.quat).multiplyScalar(200)
        step(36)
        game.camera.updateMatrixWorld(true)
        const ndc = game.pos.clone().project(game.camera)
        return { x: ndc.x, y: ndc.y, z: ndc.z, dist: game.camera.position.distanceTo(game.pos) }
      },
      simGiant: () => {
        const giant = game.enemies.find((e) => e.alive && e.giant)
        if (!giant) return null
        game.camMode = 'chase'
        game.layer = 'ship'
        shipForward(game.quat, vA)
        giant.pos.copy(game.pos).addScaledVector(vA, 7)
        giant.root.position.copy(giant.pos)
        game.vel.copy(vA).multiplyScalar(150)
        game.snapCamera = true
        for (let i = 0; i < 36; i++) {
          game.pos.addScaledVector(game.vel, 1 / 60)
          giant.pos.addScaledVector(game.vel, 1 / 60)
          giant.root.position.copy(giant.pos)
          game.visual.root.position.copy(game.pos)
          game.updateCamera(1 / 60)
        }
        game.camera.updateMatrixWorld(true)
        const ndc = game.pos.clone().project(game.camera)
        return { x: ndc.x, y: ndc.y, z: ndc.z, dist: game.camera.position.distanceTo(game.pos) }
      },
      strike: (where: 'body' | 'weak') => {
        const pool = game.enemies.filter((e) => e.alive && e.giant)
        const e = where === 'weak' ? pool[0] : pool[1]
        if (!e) return 0
        for (const s of game.shots) if (s.alive) game.killShot(s)
        const before = e.hull + e.shield
        const shot = game.shots.find((s) => !s.alive && s.friendly)
        if (!shot) return 0
        shot.alive = true
        shot.kind = 'laser'
        shot.dmg = 12
        shot.hops = 1
        shot.age = 0.12
        shot.vel.set(0, 0, 0)
        if (where === 'weak' && e.weak) {
          e.root.position.copy(e.pos)
          e.root.updateWorldMatrix(true, true)
          e.weak.getWorldPosition(shot.pos)
        } else shot.pos.copy(e.pos)
        shot.prev.copy(shot.pos)
        shot.mesh.visible = false
        game.updateShots(0.016)
        return before - (e.hull + e.shield)
      },
      dropEnemyGate: () => {
        const enemy = game.enemies.find((item) => item.alive && item.attack === 'gate') ?? game.enemies.find((item) => item.alive)
        if (!enemy) return null
        game.openEnemyGate(enemy)
        const gate = game.enemyGates.find((item) => item.alive)
        if (!gate) return null
        return { to: gate.to, x: gate.pos.x, y: gate.pos.y, z: gate.pos.z }
      },
      swallowGate: () => {
        const gate = game.enemyGates.find((item) => item.alive && item.owner?.alive)
        if (!gate?.owner) return false
        gate.owner.pos.copy(gate.pos)
        const owner = gate.owner
        game.updateGates(0.05)
        return !owner.alive
      },
      enterGate: () => {
        const gate = game.enemyGates.find((item) => item.alive)
        if (!gate) return false
        game.pos.copy(gate.pos)
        game.vel.set(0, 0, 0)
        game.holdPose = false
        game.updateGates(0.05)
        return gate.to
      },
      framePlanet: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        vA.set(0.15, 0.92, 0.35).normalize()
        game.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius + (kind === 'large' ? 78 : 26))
        game.vel.set(0, 0, 0)
        vB.subVectors(planet.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        return true
      },
      frameWorm: () => {
        const worm = game.holes.find((h) => h.kind === 'worm')
        if (!worm) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        game.pos.copy(worm.pos).add(new Vector3(0, 8, 28))
        game.vel.set(0, 0, 0)
        vB.subVectors(worm.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return worm.to ?? null
      },
      grant: (n: number) => {
        game.addScore(n)
        return [...game.owned]
      },
      heatPulse: (seconds: number) => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        const sun = game.planets.find((p) => p.def.heat)
        if (!sun) return null
        game.pos.copy(sun.pos).add(new Vector3(0, sun.def.radius + 70, 0))
        game.vel.set(0, 0, 0)
        game.hull = 100
        game.shield = 60
        const before = game.hull + game.shield
        const steps = Math.round(seconds * 60)
        for (let i = 0; i < steps; i++) game.applyHeat(1 / 60)
        return { loss: before - (game.hull + game.shield), hull: game.hull, shield: game.shield, heat: game.heat }
      },
      landId: (id: string) => {
        game.layoutUniverse(game.universeId)
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.pos.copy(planet.pos).add(new Vector3(0, planet.def.radius + 20, 8))
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      frameBase: (id: string, arc = 40, alt = 12) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.holdPose = true
        game.camMode = 'chase'
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 1.1, arc, planet.def.radius, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        vB.copy(planet.pos).addScaledVector(core, planet.def.radius).sub(game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        return true
      },
      frameBody: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        vA.set(0.2, 0.72, 0.55).normalize()
        game.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius * 1.85)
        game.vel.set(0, 0, 0)
        vB.subVectors(planet.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return true
      },
      frameSolar: () => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        const earth = game.planets.find((p) => p.def.id === 'dunya')
        const focus = earth ? earth.pos : new Vector3()
        game.pos.copy(focus).add(new Vector3(-900, 1400, 1300))
        game.vel.set(0, 0, 0)
        vB.copy(focus).sub(game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return true
      },
      rig: () => ({
        legL: game.walkerRig.legL.rotation.x,
        legR: game.walkerRig.legR.rotation.x,
        armL: game.walkerRig.armL.rotation.x,
        armR: game.walkerRig.armR.rotation.x,
      }),
      snapCam: () => {
        game.snapCamera = true
        game.updateCamera(1)
      },
      faceDot: () => {
        const forward = new Vector3(0, 0, 1).applyQuaternion(game.walker.quaternion)
        return forward.dot(game.footForward.clone().normalize())
      },
      behind: () => {
        const back = game.footForward.clone().negate().normalize()
        const off = game.camera.position.clone().sub(game.walker.position).normalize()
        return off.dot(back)
      },
      anchorY: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? planet.pos.y : null
      },
      spinPlanets: (steps: number) => {
        const before = game.planets.find((p) => p.def.kind === 'small')
        const y0 = before ? before.anchor.y : 0
        const p0 = before ? before.pos.clone() : new Vector3()
        for (let i = 0; i < steps; i++) {
          game.clockT += 1 / 60
          game.updatePlanets(1 / 60)
        }
        const after = game.planets.find((p) => p.def.kind === 'small')
        return { y: after?.pos.y ?? 0, y0, drift: after ? after.pos.distanceTo(p0) : 0, anchor: y0 }
      },
      beacons: () => document.querySelectorAll('#beacons .beacon').length,
      setRoute: (id: string) => {
        game.route = { kind: 'planet', id, system: game.universeId }
        game.paintRoute()
        return game.routeLine.visible
      },
      routeOn: () => game.routeLine.visible,
      /** Galaksi rotası: hedef sistem; döner: bu sistemde seçilen kapı. */
      routeSystem: (sys: string) => {
        game.route = { kind: 'worm', id: sys, system: sys as UniId }
        game.gateChoice = null
        return game.routeGate()
      },
      /** Bu sistemdeki bir kapının yanına (gap birim) koy. */
      nearGate: (to: string, gap = 40) => {
        const h = game.holes.find((x) => x.kind === 'worm' && x.to === to)
        if (!h) return false
        game.pos.copy(h.pos).add(new Vector3(gap, 0, 0))
        game.vel.set(0, 0, 0)
        game.gateChoice = null
        return true
      },
      gateDists: () => game.holes.filter((x) => x.kind === 'worm').map((x) => ({ to: x.to, d: Math.round(x.pos.distanceTo(game.pos)) })),
      /** Kapının içine gir (hazards bir kez). */
      enterGateTo: (to: string) => {
        const h = game.holes.find((x) => x.kind === 'worm' && x.to === to)
        if (!h) return null
        game.pos.copy(h.pos).add(new Vector3(3, 0, 0))
        game.transitionLock = 0
        return game.hazards()
      },
      cursorPanel: () => game.cursorPanelOpen(),
      questMini: () => document.getElementById('quest')?.classList.contains('mini') ?? false,
      waypointNow: () => {
        const w = game.waypoint()
        return w ? { x: w.x, y: w.y, z: w.z } : null
      },
      punchPose: () => {
        game.punchT = 0.18
        game.poseWalker()
        return game.walkerRig.armR.rotation.x
      },
      ambushNow: () => {
        const before = game.fleets.length
        game.raiseAmbush()
        return game.fleets.length > before
      },
      showTouch: (on: boolean) => {
        document.body.classList.toggle('force-touch', on)
      },
      pressAct: (name: 'land' | 'jump' | 'punch' | 'weapon', on: boolean) => {
        if (name === 'land') game.input.touchLand = on
        if (name === 'jump') game.input.touchJump = on
        if (name === 'punch') game.input.touchPunch = on
        if (name === 'weapon') game.input.touchWeapon = on
      },
      pick: (id: OriginId) => {
        game.showShip(id)
        if (game.mode === 'select') game.renderSelect()
      },
      confirm: () => game.startRun(),
      cast: (slot: 1 | 2) => game.tryAbility(slot),
      jump: (id: UniId) => game.transit(id),
      ownerWell: () => {
        const e = game.enemies.find((x) => x.alive && x.attack === 'well') ?? game.enemies.find((x) => x.alive)
        if (!e) return null
        game.openEnemyWell(e)
        const well = game.enemyWells.find((w) => w.owner === e)
        return { found: Boolean(well), dist: well ? well.pos.distanceTo(e.pos) : -1, giant: e.giant }
      },
      ownerNear: (gap: number) => {
        const well = game.enemyWells.find((w) => w.alive && w.owner?.alive)
        if (!well || !well.owner) return null
        well.owner.pos.copy(well.pos).add(new Vector3(gap, 0, 0))
        well.owner.vel.set(0, 0, 0)
        return true
      },
      stepCombat: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n && game.mode === 'combat'; i++) {
          game.clockT += dt
          game.updateCombat(dt)
        }
        return game.mode
      },
      ownerAlive: () => game.enemies.some((x) => x.alive && x.attack === 'well'),
      dropEnemyWell: () => {
        const enemy = game.enemies.find((item) => item.alive)
        if (!enemy) return false
        const slot = game.enemyWells.find((well) => !well.alive) ?? game.enemyWells[0]
        slot.owner = enemy
        slot.pos.copy(enemy.pos)
        slot.life = 3.4
        slot.alive = true
        slot.mesh.visible = true
        slot.mesh.position.copy(slot.pos)
        return true
      },
      parkPlayerInOwnWell: () => {
        game.wellPos.copy(game.pos)
        game.wellLife = 4.6
        game.wellMesh.visible = true
        game.wellMesh.position.copy(game.wellPos)
      },
      skipIntro: () => game.skipIntro(),
      start: () => game.startRun(),
      setIntroTime: (t: number) => {
        game.mode = 'intro'
        game.introT = 0
        game.lineShown = -1
        game.bangPlayed = true
        game.resetIntroParticles()
        game.diskMat.uniforms.uAlpha.value = 0
        while (game.introT < t - 0.001) game.updateIntro(Math.min(0.05, t - game.introT))
        game.applyPresentation()
      },
      place: (x: number, y: number, z: number) => {
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.holdPose = true
        game.mode = 'map'
        game.pos.set(x, y, z)
        game.vel.set(0, 0, 0)
        game.faceOrigin()
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.mapRoot.visible = true
        game.combatRoot.visible = false
        game.hideControls()
        game.dom.toast.textContent = ''
        game.dom.prompt.textContent = ''
        game.toastT = 0
        game.applyPresentation()
      },
      hold: (on: boolean) => {
        game.holdPose = on
      },
      faceOrigin: () => game.faceOrigin(),
      setVis: (v: number) => {
        game.vis = v
      },
      engage: () => {
        if (game.mode !== 'map') {
          game.mode = 'map'
          game.applyPresentation()
        }
        if (game.layer !== 'ship') game.board()
        shipForward(game.quat, vA)
        const fleet = game.spawnFleet(3, 2, game.pos.clone().addScaledVector(vA, 60), 'hunt')
        game.beginCombat(fleet)
      },
      engageAs: (fac: string, count = 5) => {
        if (game.layer !== 'ship') game.board()
        game.fadeToken++
        game.fading = false
        game.layer = 'ship'
        game.footPlanet = null
        game.mode = 'map'
        shipForward(game.quat, vA)
        const fleet = game.spawnFleet(count, 2, game.pos.clone().addScaledVector(vA, 60), 'hunt')
        fleet.faction = fac as OriginId
        game.beginCombat(fleet)
        return game.enemies.filter((e) => e.alive).map((e) => e.attack)
      },
      wellAtPlayer: () => {
        const e = game.enemies.find((x) => x.alive)
        const slot = game.enemyWells.find((w) => !w.alive) ?? game.enemyWells[0]
        if (!e || !slot) return false
        slot.owner = e
        slot.pos.copy(game.pos)
        slot.life = 3
        slot.alive = true
        slot.mesh.visible = true
        game.updateWell(1 / 60)
        return true
      },
      colonyPlan: (id: string) => {
        const c = game.colonies[id]
        return c ? game.colonyPlan(c) : null
      },
      unitKinds: () => game.units.filter((u) => u.alive && !u.invader).map((u) => `${u.kind}:${u.job ?? ''}`),
      workerDbg: () => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const w = game.units.find((u) => u.alive && u.kind === 'worker')
        const deps = planet.deposits.filter((d) => d.left > 0).map((d) => Math.round(game.arc(game.worldDir(d.dir, planet, new Vector3()), core, planet.def.radius))).sort((a, b) => a - b).slice(0, 5)
        return { deps, w: w ? { job: w.job, key: w.depKey, toCore: Math.round(game.arc(w.dir, core, planet.def.radius)) } : null }
      },
      posture: (id: string, p: string) => {
        const c = game.colonies[id]
        if (c) game.setPosture(c, p as Posture)
      },
      train: (id: string) => {
        const c = game.colonies[id]
        return c ? game.trainSoldier(c) : false
      },
      trainInfo: (id: string) => {
        const c = game.colonies[id]
        return c ? { q: c.trainQ ?? 0, t: c.trainT ?? 0, trained: c.trained ?? 0, pop: c.pop } : null
      },
      placeTurretKind: (kind: string) => {
        game.placeTurret(kind as TurretKind)
        const c = game.colonyHere()
        return c ? c.turrets.map((t) => `${t.kind ?? 'kara'}${t.lvl ?? 1}`) : []
      },
      commandText: () => {
        game.orderOpen = true
        game.renderOrders()
        const h = document.getElementById('order-list')?.textContent ?? ''
        game.orderOpen = false
        return h
      },
      bombersNow: () => {
        game.bomberT = 0.01
        game.bomberTick(0.02)
        return game.fleets.filter((f) => f.bomber && !f.drone).length
      },
      bombers: () => game.fleets.filter((f) => f.bomber && !f.drone).map((f) => f.count),
      airInfo: () => ({ stage: game.airStage, drones: game.fleets.filter((f) => f.drone).length, kills: game.droneKills, enemies: game.enemies.filter((e) => e.alive && e.drone).length }),
      airStage: (n: number) => {
        game.airStage = n
        if (n > 0) for (const f of game.fleets.filter((x) => x.drone)) game.removeFleet(f)
      },
      aaDbg: () => {
        const c = game.homeColony()
        const planet = c ? game.planetOf(c) : null
        if (!c || !planet) return null
        const t = c.turrets.find((x) => x.kind === 'hava')
        const f = game.fleets.find((x) => x.bomber)
        if (!t || !f) return { t: Boolean(t), f: Boolean(f), mode: game.mode, uni: game.universeId, cu: c.universe }
        const pos = game.surfacePos(game.worldDir(t.dir, planet, new Vector3()), planet, 2.6, new Vector3())
        return { d: Math.round(pos.distanceTo(f.pos)), range: game.aaRange(t), cool: t.cool, alive: t.alive, mode: game.mode, aa: f.root.userData.aa }
      },
      questFlag: (k: string) => game.questFlags.has(k),
      enemyAA: () => {
        // Hedef: en yakın düşman üssü; hava taretleri ve konumları.
        const list = Object.values(game.colonies).filter((c) => c && !game.mine(c) && c.universe === game.universeId)
        return list.map((c) => ({ id: c.planetId, aa: c.turrets.filter((t) => t.alive && t.kind === 'hava').length, kara: c.turrets.filter((t) => t.alive && t.kind !== 'hava').length }))
      },
      flyOverEnemy: (id: string, alt = 40) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        if (game.layer !== 'ship') game.board()
        game.mode = 'map'
        game.layer = 'ship'
        const up = game.worldDir(c.dir, planet, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        game.updateOutpostGuns(0)
        return true
      },
      /** Yörüngeden çekirdeğe sahte roket: önce/sonra can ve yanan parça sayısı. */
      rocketCore: (dmg: number) => {
        game.updateOutpostGuns(0)
        const spot = game.coreSpots.find((x) => game.colonies[x.c.planetId])
        if (!spot) return null
        const before = spot.c.hull
        const shot = { alive: true, friendly: true, pos: spot.pos.clone().addScaledVector(spot.up, -0.5), prev: spot.pos.clone().addScaledVector(spot.up, 3), vel: new Vector3(), age: 0, dmg, kind: 'rocket' as const, hops: 1, mesh: new Mesh() }
        game.hitOutpost(shot as unknown as Shot)
        return { id: spot.c.planetId, before: Math.round(before), after: Math.round(spot.c.hull), burns: game.baseBurns.length }
      },
      coreHull: (id: string) => Math.round(game.colonies[id]?.hull ?? -1),
      /** Yerdeki düşman askerinin yanına roket: patlama + (yanıcıysa) alev. */
      rocketGround: (dmg: number) => {
        const planet = game.focusPlanet ?? game.footPlanet
        if (!planet) return null
        const u = game.units.find((x) => x.alive && game.hostileToPlayer(x.faction) && x.root.position.distanceTo(planet.pos) < planet.def.radius + 5)
        if (!u) return null
        u.hull = Math.max(u.hull, 400)
        const up = u.root.position.clone().sub(planet.pos).normalize()
        const shot = { alive: true, friendly: true, pos: planet.pos.clone().addScaledVector(up, planet.def.radius), prev: new Vector3(), vel: new Vector3(), age: 0, dmg, kind: 'rocket' as const, hops: 1, mesh: new Mesh() }
        const h0 = u.hull
        game.groundBlast(shot as unknown as Shot, planet)
        const h1 = u.hull
        return { h0: Math.round(h0), h1: Math.round(h1), idx: game.units.indexOf(u), fires: game.fires.filter((f) => f.burn).length }
      },
      unitHp: (i: number) => (game.units[i]?.alive ? Math.round(game.units[i].hull) : -1),
      shootAA: () => {
        // Hava tareti noktasından geçen sahte bir mermi: yörüngeden isabet.
        game.updateOutpostGuns(0)
        const spot = game.turretSpots.find((x) => x.t.alive && x.t.kind === 'hava')
        if (!spot) return null
        const shot = { alive: true, friendly: true, pos: spot.pos.clone().addScaledVector(spot.up, -0.5), prev: spot.pos.clone().addScaledVector(spot.up, 3), vel: new Vector3(), age: 0, dmg: 400, kind: 'bolt' as const, hops: 1, mesh: new Mesh() }
        return game.hitOutpost(shot as unknown as Shot)
      },
      planetCard: () => {
        game.cardT = 0
        game.paintPlanetCard(0.1)
        const el = document.getElementById('planet-card')
        return el && !el.classList.contains('hidden') ? el.textContent : null
      },
      oppNow: () => {
        game.oppT = 0
        game.spawnOpp()
        return game.opp ? game.opp.pos.distanceTo(game.pos) : -1
      },
      oppGrab: () => {
        if (!game.opp) return null
        const e0 = game.energy
        game.pos.copy(game.opp.pos)
        game.oppTick(0.016)
        return { gained: game.energy - e0, left: Boolean(game.opp) }
      },
      razeNearestEnemy: () => {
        const c = Object.values(game.colonies).find((x) => x && !game.mine(x) && x.universe === game.universeId)
        const planet = c ? game.planetOf(c) : null
        if (!c || !planet) return null
        const before = game.captured
        game.damageOutpost(c, planet, 1e6, planet.pos.clone(), new Vector3(0, 1, 0))
        return { before, after: game.captured }
      },
      saveNow: () => game.saveGame(true),
      loadNow: () => {
        const g = readGame()
        if (!g) return false
        game.showShip(g.origin as OriginId)
        game.resetRun()
        game.applySaved(g)
        game.mode = 'map'
        return true
      },
      continueVisible: () => !document.getElementById('btn-continue')?.classList.contains('hidden'),
      stateSig: () => ({
        energy: Math.round(game.energy),
        ore: game.ore,
        crystal: game.crystal,
        quest: game.questIdx,
        colonies: Object.values(game.colonies).filter((c) => c && game.mine(c)).map((c) => `${c.planetId}:${c.level}:${c.turrets.length}`).sort().join(','),
        up: JSON.stringify(game.up),
        universe: game.universeId,
      }),
      strandAt: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.stranded.push({ planetId: id, universe: game.universeId, dir: new Vector3(0, 1, 0), crew: [{ kind: 'guard', hull: 40, hullMax: 70 }, { kind: 'settler', hull: 18, hullMax: 18 }] })
        return true
      },
      squadCount: () => game.squadSize(),
      boardingOpen: () => game.openBoarding(),
      makeSquad: (n: number) => {
        const planet = game.footPlanet
        if (!planet) return 0
        const w = game.pos.clone().sub(planet.pos).normalize()
        for (let i = 0; i < n; i++) {
          const dir = game.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, planet.def.radius, new Vector3())
          const u = game.makeUnit('settler', game.originId, false, null, planet, dir)
          u.squad = true
        }
        return game.units.filter((u) => u.alive && u.squad).length
      },
      strandedOn: (id: string) => game.stranded.filter((x) => x.planetId === id).reduce((n, x) => n + x.crew.length, 0),
      escortSpotNow: (id: string) => {
        game.baseFocus = { id, t: 14 }
        game.updateOutpostGuns(0)
        const sp = game.escortBaseSpot(0)
        return sp ? sp.pos.distanceTo(game.pos) : null
      },
      trainCmd: (id: string) => {
        const c = game.colonies[id]
        return c ? game.trainCommander(c) : false
      },
      coreTour: () => {
        game.tourDone = false
        return game.coreTour()
      },
      cineOn: () => Boolean(game.cine),
      cineSkip: () => {
        game.cineTap = true
      },
      setPitch: (p: number) => {
        game.lookPitch = p
        game.lookPitchT = p
      },
      flashTest: () => {
        const w = game.walker
        let m: MeshStandardMaterial | null = null
        w.traverse((o) => {
          const mm = (o as Mesh).material as MeshStandardMaterial | undefined
          if (!m && mm && mm.isMeshStandardMaterial) m = mm
        })
        if (!m) return null
        const before = (m as MeshStandardMaterial).emissive.getHex()
        game.flash.flash(w, 0xff3a2a, 0.2)
        game.clearGround()
        return { before, after: (m as MeshStandardMaterial).emissive.getHex() }
      },
      engageNearest: () => {
        const near = game.nearestFleet(10000)
        if (!near) return false
        const small = Boolean(near.fleet.small)
        // Temas: filo oyuncunun önüne alınır (gerçek oyunda filo yaklaşınca başlar).
        near.fleet.pos.copy(game.pos).addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 30)
        game.beginCombat(near.fleet)
        return small
      },
      damage: (n: number) => game.hurtPlayer(n),
      wipe: () => {
        for (const e of game.enemies) if (e.alive) game.hurtEnemy(e, 9999)
      },
      setCam: (m: CamMode) => {
        game.camMode = m
        game.snapCamera = true
        game.applyPresentation()
      },
      arrange: () => {
        const spots = [
          [0, 2, -34],
          [-14, 5, -46],
          [13, -2, -40],
        ]
        const base = game.pos.clone()
        game.enemies.forEach((e, i) => {
          const s = spots[i % spots.length]
          e.pos.set(s[0], s[1] - 0.4, s[2] - 18).add(base)
          e.vel.set(0, 0, 0)
          e.alive = true
          e.root.visible = true
        })
        game.pos.copy(base)
        game.vel.set(0, 0, -6)
        game.quat.identity()
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.enemies.forEach((e) => {
          quatFromForward(e.quat, vA.set(0, 0, 1))
          e.root.position.copy(e.pos)
          e.root.quaternion.copy(e.quat)
        })
        game.holdPose = true
        game.snapCamera = true
      },
      volley: () => {
        shipForward(game.quat, vA)
        for (let i = 0; i < 4; i++) {
          vB.copy(game.pos).addScaledVector(vA, 6 + i * 6)
          game.spawnShot(true, vB, vA, 15)
        }
      },
    }
    ;(window as unknown as { __sessiz: typeof api }).__sessiz = api
  },

  faceOrigin(this: Game) {
    if (this.pos.lengthSq() < 1) return
    vA.copy(this.pos).negate().normalize()
    quatFromForward(this.quat, vA)
    this.visual.root.quaternion.copy(this.quat)
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    trainSoldier(c: Colony): boolean;
    setPosture(c: Colony, p: Posture): void;
    retype(u: Unit, kind: SettlerKind): void;
    accrueIncome(dt: number): void;
    expose(): void;
    faceOrigin(): void;
  }
}
