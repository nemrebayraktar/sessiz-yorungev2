// Kaçış, yeniden başlatma, kayıt, geliştirme ekranı (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { AdditiveBlending, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Matrix4, MeshStandardMaterial, OctahedronGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, TorusGeometry, SRGBColorSpace, TextureLoader, PlaneGeometry, Vector3, WebGLRenderTarget } from 'three'
import { buildDwelling, buildShip, type Rig } from '../meshes'
import { ORIGINS, UNIVERSES, WEAPONS, homeSystem, originById, signatureWeapon, starterWeapons, type OriginId, type PlanetDef, type UniId, type WeaponId } from '../origins'
import { LOOT_TO_OUTPOST, MAX_LEVEL, TURRET_COST, UPGRADE_COST, coreHullMax, isHero, type Colony, type SettlerKind } from '../colony'
import { FEET, buildCreature } from '../creatures'
import { WAR } from '../races'
import { SAVE_VERSION, readGame, writeGame, type SavedColony, type SavedGame, type V3 } from '../savegame'
import { SHIP_STYLE } from '../ships'
import { GARIBAN_BOSS_LOOK, GARIBAN_LOOK, KEY_BOSS_LOOK, factionName, nativeLook, originLook } from '../species'
import { skillOf } from '../skills'
import { SLOTS, nextOptions, partById, sumMods, tierCost, type Cost, type Part } from '../parts'
import { stance } from '../diplomacy'
import { hashSeed } from '../worldgen'
import { clearRun, writeSave } from '../persist'
import { LINES, type UpId, type Fleet, ROCKET_RANGE, type THREEGroup, type Planet, vA, vB, vC, vO1, WORLD_UP, AXIS_Y, clamp, fmt, quatFromForward, shipForward } from './shared'

export const kayitMethods = {
  toggleCam(this: Game) {
    this.camMode = this.camMode === 'chase' ? 'cockpit' : 'chase'
    this.snapCamera = true
    this.audio.ui()
  },

  canFlee(this: Game) {
    if (this.combatTime < 3) return false
    let min = Infinity
    for (const e of this.enemies) if (e.alive) min = Math.min(min, e.pos.distanceTo(this.pos))
    return this.pos.length() > 175 && min > 105
  },

  /** Filo yakalayınca savaş olduğun yerde başlar: sahne, kamera ve mod değişmez. */
  beginCombat(this: Game, fleet: Fleet) {
    if (this.fading || this.mode !== 'map' || this.layer !== 'ship') return
    const fresh = !this.enemies.some((e) => e.alive)
    if (fresh) {
      this.clearCombat()
      this.combatTime = 0
      this.combatCount = 0
      this.combatThreat = 0
    }
    if (fresh) this.combatCrew = null
    if (fleet.sortie) this.releaseSortie(fleet)
    if (fleet.crew !== undefined) this.combatCrew = (this.combatCrew ?? 0) + fleet.crew
    this.combatCount += fleet.count
    this.combatThreat = Math.max(this.combatThreat, fleet.threat)
    const at = fleet.pos.clone()
    // Haritadaki gemilerin gerçek yerleri ve yönü: savaş gemileri tam oradan doğup savaş yerlerine dağılır.
    fleet.root.position.copy(fleet.pos)
    fleet.root.updateMatrixWorld(true)
    const from = fleet.root.children.map((ch) => ({ pos: ch.getWorldPosition(new Vector3()), quat: fleet.root.quaternion.clone() }))
    const fvel = fleet.vel.clone()
    if (fleet.scout) this.scoutFight = true
    this.garibanFight = Boolean(fleet.gariban)
    const small = Boolean(fleet.small)
    if (small) this.homePatrols = Math.max(0, this.homePatrols - 1)
    this.removeFleet(fleet)
    this.tipsOn = false
    this.skirmish = true
    this.ending = false
    const before = this.enemies.length
    if (!small) this.meetRace(fleet.faction, 'Filoları sana saldırdı.')
    this.spawnEnemies(fleet.count, fleet.threat, at, small, fleet.faction, from, fvel)
    if (!this.tipDodge && this.save.settings.guide) {
      this.tipDodge = true
      window.setTimeout(() => this.feed('ℹ', 'Mermi geliyorsa R: kaçınma taklası. Kaçmak için B: tam itki. Tab hedef değiştirir, F kilitlenir.', 'info'), 1500)
    }
    if (fleet.drone) for (const e of this.enemies.slice(before)) e.drone = true
    if (fleet.faction && !small) this.feed('⚔', `${factionName(fleet.faction)}: ${WAR[fleet.faction].tactic}`, 'bad')
    this.audio.warning()
    this.toast(
      small
        ? 'Küçük bir uzaylı gemisi saldırıyor. Vur, düşen ganimeti topla.'
        : this.enemies.some((e) => e.alive && e.giant)
          ? 'Temas. İçlerinde dev bir avcı var.'
          : `Temas! ${this.roleSummary()} — Tab ile hedef seç, B ile kaç.`,
    )
  },

  foeSkillSpace(this: Game, dt: number) {
    const fac = this.combatFaction
    if (!fac) return
    this.foeSkillT -= dt
    if (this.foeSkillT > 0) return
    this.foeSkillT = 13 + Math.random() * 6
    const alive = this.enemies.filter((e) => e.alive)
    if (!alive.length) return
    const caster = alive.find((e) => e.giant) ?? alive[Math.floor(Math.random() * alive.length)]
    const sk = skillOf(fac)
    const R = 34
    this.fx.wave(caster.pos, sk.color, R, 0.9)
    this.fx.flash(caster.pos, sk.color, 10, 0.4)
    this.fx.ring(caster.pos, new Vector3(0, 1, 0), sk.color, R, 0.8, 0.06)
    this.audio.sweep(180, 700, 0.5, 'sawtooth', 0.06)
    const hit = this.pos.distanceTo(caster.pos) < R && this.layer === 'ship'
    const dmgS = Math.round(10 + 8 * this.tierMul(fac))
    if (hit) this.hurtPlayer(dmgS)
    this.toast(`${factionName(fac)} gemisi ${sk.name} şok dalgası yaydı: ${hit ? `sana çarptı (−${dmgS} gövde)` : 'sana ulaşmadı'}. Dalga ${R} birim: uzak dur.`)
    for (let i = this.escorts.length - 1; i >= 0; i--) {
      const es = this.escorts[i]
      if (es.position.distanceTo(caster.pos) > R) continue
      es.userData.hull = ((es.userData.hull as number) ?? 70) - 18
      if ((es.userData.hull as number) <= 0) this.loseEscort(i, 'Eşlik gemin düşmanın yeteneğiyle düştü.')
    }
  },

  /** Yerde düşman üssünün kahramanı ırk yeteneğini kullanır: oyuncuya ve ekibe alan hasarı. */
  foeSkillGround(this: Game, planet: Planet, c: Colony | null, dt: number) {
    this.squadSkill(planet, dt)
    if (!c || this.mine(c)) return
    // Yalnız seninle gerçekten çatışan üs kullanır: savaştaysanız ya da üs alarmdaysa (seni avlıyorlarsa).
    // Barışta/gergin ama sakin bir üse inince kimse sana yetenek basmaz.
    const fighting = this.hostileToPlayer(c.owner) && (stance(this.relOf(c.owner)) === 'savaş' || this.units.some((u) => u.alive && u.colonyId === c.planetId && u.hunter))
    if (!fighting) return
    this.foeGroundT -= dt
    if (this.foeGroundT > 0) return
    this.foeGroundT = 15 + Math.random() * 8
    const hero = this.units.find((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind))
    if (!hero) return
    const sk = skillOf(c.owner)
    const R = Math.max(10, sk.radius || 12)
    const at = hero.root.position
    const up = hero.dir.clone()
    // Kahraman yalnız sen ya da ekibin menzildeyken basar (boşa yetenek yok).
    const meIn = this.layer === 'foot' && this.footPlanet === planet && this.pos.distanceTo(at) < R + 2
    const squadIn = this.units.filter((u) => u.alive && u.squad && u.root.position.distanceTo(at) <= R)
    if (sk.foeKind !== 'buff' && !meIn && !squadIn.length) return
    if (sk.foeKind === 'buff' && this.pos.distanceTo(at) > 60 && !squadIn.length) return
    this.fx.ring(at, up, sk.color, R, 0.9, 0.08)
    this.fx.column(at, up, sk.color, 10, 1.6, 0.8)
    if (sk.foeKind !== 'buff') this.fx.cracks(at, up, sk.color, R * 0.8, 1.4)
    this.audio.sweep(140, 520, 0.5, 'sawtooth', 0.07)
    const who = `${factionName(c.owner)} kahramanı`
    if (sk.foeKind === 'buff') {
      // Kendini güçlendirir: o ırkın birlikleri bir süre az hasar alır (Altın hale: daha sert de vurur).
      this.foeBuff.set(c.owner, { until: this.properTime + (sk.dur || 6), mul: sk.id === 'shell' ? 0.35 : 0.6 })
      this.skillBanner(`${who}: ${sk.name}`, sk.foe, sk.color, 2.6)
      this.feed('⚠', `${who} ${sk.name} kullandı: askerleri ${sk.dur || 6} sn az hasar alır`, 'bad')
      return
    }
    const dmg = Math.round((sk.dmg || 20) * 0.5 * this.tierMul(c.owner))
    if (meIn) this.footHurt(dmg)
    for (const u of squadIn) this.hitUnit(u, dmg, hero.dir, planet, false, 'unit', `${who} (${sk.name})`)
    if (sk.foeKind === 'heal') for (const u of this.units) if (u.alive && !u.squad && u.colonyId === c.planetId) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.2)
    const got = meIn ? `sen −${dmg} can` : 'sana ulaşmadı'
    const sq = squadIn.length ? ` · ekibinden ${squadIn.length} kişi vuruldu` : ''
    this.skillBanner(`${who}: ${sk.name}`, `${sk.foe} → ${got}${sq}.${meIn ? ' Halkanın dışına çık!' : ''}`, sk.color, 2.6)
    this.feed('⚠', `${who} ${sk.name} kullandı: ${got}${sq}`, 'bad')
  },

  updateSkirmish(this: Game, dt: number) {
    if (!this.enemies.length) return
    this.combatTime += dt
    this.foeSkillSpace(dt)
    let alive = 0
    let near = Infinity
    vA.set(0, 0, 0)
    // Güç dengesi: kalan gövde+kalkan (onlar) / senin gövde+kalkan ve eşliklerin.
    let them = 0
    for (const e of this.enemies) if (e.alive && !e.fleeing) them += Math.max(0, e.hull) + Math.max(0, e.shield)
    const us = Math.max(1, this.hull + this.shield + this.escorts.length * 40)
    const winning = them > us * 0.7
    this.foeWinning = winning
    for (const e of this.enemies) {
      this.updateEnemy(e, dt)
      if (!e.alive) continue
      alive++
      vA.add(e.pos)
      const d = e.pos.distanceTo(this.pos)
      near = Math.min(near, d)
      // Kazanacağını sanan taraf kaçanı kovalar (yakalamaya çalışır); kaybeden kovalamaz, kaçar.
      if (d > 120 && !e.fleeing && winning) {
        vB.subVectors(this.pos, e.pos).normalize()
        e.vel.addScaledVector(vB, (e.small ? 30 : 55) * dt)
        if (e.vel.length() > 120) e.vel.setLength(120)
      }
    }
    this.updateGates(dt)
    if (!alive) {
      if (this.skirmish) this.winCombat()
      return
    }
    this.routCheck()
    // Çok uzaklaşırsan savaş biter; kalanlar yeniden filo olur ve iz sürer.
    if (near > 420) {
      vA.multiplyScalar(1 / alive)
      const left = this.enemies.filter((e) => e.alive)
      const small = left.every((e) => e.small)
      const threat = Math.max(0, ...left.map((e) => e.threat))
      const fac = this.combatFaction
      const crew = this.combatCrew
      const cnt = this.combatCount
      const chase = this.foeWinning && !left.every((e) => e.fleeing)
      this.clearCombat()
      this.skirmish = false
      // Kalanlar aynı ırkın filosu olarak kalır: kazanıyorlardıysa iz sürer (görünürlüğünü düşür, V), yoksa çekilir.
      const fleet = this.spawnFleet(Math.max(1, left.length), threat, vA.clone(), small ? 'patrol' : chase ? 'search' : 'leave')
      if (fac) fleet.faction = fac
      fleet.talked = true
      fleet.funded = true
      if (crew != null) fleet.crew = Math.max(left.length, Math.round(crew * (left.length / Math.max(1, cnt || left.length))))
      fleet.lastKnown.copy(this.pos)
      fleet.small = small
      if (small) this.homePatrols++
      this.toast(chase ? 'Uzaklaştın ama peşindeler: iz sürüyorlar. Görünürlüğünü düşür (V sessiz süzülme) ya da daha da uzaklaş.' : 'Uzaklaştın. Geri çekiliyorlar.')
    }
  },

  dropLoot(this: Game, at: Vector3, value: number, pieces: number) {
    const per = Math.max(1, Math.round(value / pieces))
    for (let i = 0; i < pieces; i++) {
      let item = this.loot.find((l) => !l.alive)
      if (!item) {
        const mesh = new Group()
        const coreMat = new MeshBasicMaterial({ color: 0xffc46a })
        coreMat.toneMapped = false
        const gem = new Mesh(new OctahedronGeometry(0.75), coreMat)
        const haloMat = new MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false })
        haloMat.toneMapped = false
        const halo = new Mesh(new SphereGeometry(1.5, 10, 8), haloMat)
        mesh.add(gem, halo)
        mesh.name = 'loot'
        this.mapRoot.add(mesh)
        item = { alive: false, pos: new Vector3(), vel: new Vector3(), value: 0, age: 0, mesh }
        this.loot.push(item)
      }
      item.alive = true
      item.age = 0
      item.value = per
      item.pos.copy(at)
      item.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 6)
      item.mesh.visible = true
      item.mesh.position.copy(item.pos)
    }
  },

  updateLoot(this: Game, dt: number) {
    for (const l of this.loot) {
      if (!l.alive) continue
      l.age += dt
      const d = l.pos.distanceTo(this.pos)
      if (this.layer === 'ship' && d < 48) {
        vA.subVectors(this.pos, l.pos).normalize()
        l.vel.lerp(vA.multiplyScalar(Math.max(40, this.vel.length() + 20)), 1 - Math.exp(-4 * dt))
      } else l.vel.multiplyScalar(Math.max(0, 1 - dt * 1.5))
      l.pos.addScaledVector(l.vel, dt)
      l.mesh.position.copy(l.pos)
      l.mesh.rotation.y += dt * 2.4
      l.mesh.scale.setScalar(1 + Math.sin(l.age * 6) * 0.12)
      if (this.layer === 'ship' && d < 6.5) {
        l.alive = false
        l.mesh.visible = false
        this.collectLoot(l.value)
      } else if (l.age > 45) {
        l.alive = false
        l.mesh.visible = false
      }
    }
    if (this.lootSum > 0) {
      this.lootToastT -= dt
      if (this.lootToastT <= 0) {
        const c = this.homeColony()
        const tail = c
          ? c.level >= MAX_LEVEL
            ? ` · karakol sv ${c.level} (azami)`
            : ` · karakol deposu ${Math.floor(c.store ?? 0)}/${UPGRADE_COST[c.level + 1]}`
          : ''
        this.toast(`Ganimet +${this.lootSum} enerji${tail}`)
        this.lootSum = 0
      }
    }
  },

  clearLoot(this: Game) {
    for (const l of this.loot) {
      l.alive = false
      l.mesh.visible = false
    }
    this.lootSum = 0
  },

  /** Ganimet enerji verir; bir payı da ana karakolun deposuna gider ve depo dolunca karakol seviye atlar. */
  collectLoot(this: Game, value: number) {
    this.energy += value
    this.lastLoot = value
    this.addScore(4)
    this.audio.collect()
    this.lootSum += value
    this.lootToastT = 0.35
    this.feedOutpost(value)
  },

  feedOutpost(this: Game, value: number) {
    const c = this.homeColony()
    if (!c || c.level >= MAX_LEVEL) return
    c.store = (c.store ?? 0) + value * LOOT_TO_OUTPOST
    while (c.level < MAX_LEVEL && (c.store ?? 0) >= UPGRADE_COST[c.level + 1]) {
      c.store = (c.store ?? 0) - UPGRADE_COST[c.level + 1]
      c.level++
      c.hullMax = coreHullMax(c.level)
      c.hull = c.hullMax
      const planet = this.planetOf(c)
      if (planet) this.attachColony(c, planet)
      this.toast(`Ganimetle karakol büyüdü: seviye ${c.level}. ${c.planetName} nüfus tavanı ${this.capOf(c)}.`)
      this.audio.collect()
    }
  },

  /** Filonun tamamı düştü: ekran değişmez, ganimet parçaları ortada kalır. */
  winCombat(this: Game) {
    if (!this.skirmish) return
    this.skirmish = false
    this.fights++
    this.wins += 1
    this.save.wins = this.wins
    writeSave(this.save)
    this.addScore(40 + this.combatCount * 20)
    this.vis = Math.min(this.vis, 34)
    this.grace = 3
    if (this.garibanFight) {
      this.garibanFight = false
      this.questEvent('garibanGone')
      if (this.questPlanet2) {
        this.cleared.add(this.questPlanet2)
        this.nativesLeft.set(this.questPlanet2, 0)
      }
      this.toast('Hurda gemiler düştü; yerdeki Garibanlar korkup kaçtı. İn ve karakolunu kur.')
    }
    if (this.scoutFight) {
      this.scoutFight = false
      this.questEvent('scout')
      this.feed('✔', 'Keşif gemisi düştü', 'good')
    }
    this.clearCombat()
    this.toast('Filo düştü. Parlayan ganimeti topla. Gemine parça takmak için bir gezegene in, gemine yürü ve U tuşuna bas.')
  },

  flee(this: Game) {
    if (this.ending) return
    this.ending = true
    this.fadeTo(() => {
      const count = this.combatCount
      const threat = this.combatThreat
      const fac = this.combatFaction
      const crew = this.combatCrew
      this.restoreMap()
      this.clearCombat()
      this.clearShots()
      shipForward(this.quat, vA)
      vB.copy(this.pos).addScaledVector(vA, -190)
      const back = this.spawnFleet(count, threat, vB, 'search')
      back.faction = fac ?? back.faction
      back.funded = true
      if (crew != null) back.crew = crew
      this.vis = Math.min(100, Math.max(this.vis, 60))
      this.mode = 'map'
      this.ending = false
      this.toast('Kaçtın. Hâlâ iz sürüyorlar.')
      this.input.requestLock()
    })
  },

  lose(this: Game, reason: 'ufuk' | 'combat' | 'sonsuz', text = '') {
    if (this.ending || this.mode === 'gameover') return
    this.ending = true
    this.spawnBoom(this.pos, 1.7, 0xffd0b0)
    this.audio.boom()
    this.fadeTo(() => {
      this.mode = 'gameover'
      this.ending = false
      this.clearCombat()
      this.clearShots()
      this.visual.root.visible = false
      this.input.exitLock()
      this.dom.goTitle.textContent = reason === 'sonsuz' ? 'Sonsuzluk' : reason === 'ufuk' ? 'Ufuk' : 'Avlandın'
      this.dom.goReason.textContent =
        reason === 'sonsuz' || text ? text : reason === 'ufuk' ? 'Gelgit kuvveti seni ve filonu atom atom çekti; olay ufku yuttu. Dışarıda zaman akıp gitti.' : 'Sessizliği bozdun. Orman cevap verdi.'
      this.dom.goScore.textContent = fmt(this.score)
      this.dom.goKills.textContent = fmt(this.kills)
      this.dom.goBest.textContent = fmt(this.best)
    })
  },

  restoreMap(this: Game) {
    this.pos.copy(this.saved.pos)
    this.vel.copy(this.saved.vel)
    this.quat.copy(this.saved.quat)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.snapCamera = true
  },

  startRun(this: Game) {
    this.audio.preload('aga-vurus', 'aga-olum', 'avlu-tema', 'karadelik')
    this.fadeTo(() => {
      this.resetRun()
      this.mode = 'map'
      // Oyun evde, yayayken başlar: önce evini tanı, sonra gemine bin. Rehber kapalıysa (deneyimli oyuncu) yörüngede başlar.
      if (this.save.settings.guide && this.testGates !== false) this.startAtHome()
      this.snapCamera = true
      this.input.requestLock()
      this.showMiniTut()
    })
  },

  /** Ev gezegeninde, çekirdeğin yanında yere indir (gemi yanında park eder). */
  startAtHome(this: Game) {
    const planet = this.planets.find((p) => p.def.id === this.homePlanetId())
    const c = planet ? this.colonies[planet.def.id] : null
    if (!planet || !c) return
    const up = this.worldDir(c.dir, planet, new Vector3())
    this.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 30)
    this.vel.set(0, 0, 0)
    quatFromForward(this.quat, up.clone().negate())
    this.layer = 'ship'
    this.land(true)
  },

  resetRun(this: Game) {
    if (this.fall) this.endFall()
    this.clearCombat()
    this.clearGround()
    this.clearColonies()
    this.botSeeded.clear()
    this.cleared.clear()
    this.agaLeft.clear()
    this.clearStones()
    this.botPacts.clear()
    this.nativesLeft.clear()
    this.rel = {}
    this.stranded = []
    this.tourDone = false
    this.avluSeen = false
    this.garibanSeen = false
    this.raceSeen.clear()
    this.wingLeft.clear()
    this.duelSeen.clear()
    this.warNews.clear()
    this.botStock = {}
    this.catalogQueue = []
    this.endGroundWar()
    this.colonyRoster.clear()
    this.clearStrafe()
    this.clearParties()
    this.darkForestOn = false
    this.mined.clear()
    this.regrow.clear()
    this.botT = 40
    this.clearFleets()
    this.sorties = []
    this.brawls = []
    this.warSeq = 0
    this.raceHistory = {}
    this.extinct.clear()
    this.botClock = {}
    this.lostBy.clear()
    this.botWars.clear()
    this.botRel.clear()
    this.warCalls = []
    this.contracts = []
    this.allyClock = 0
    this.callCd.clear()
    this.loanCd.clear()
    this.restCd.clear()
    this.campaignNews.clear()
    this.clearShots()
    this.squad = []
    this.clearEscorts()
    this.score = 0
    this.energy = 0
    this.kills = 0
    this.fights = 0
    this.vis = 0
    this.grace = 2.4
    this.properTime = 0
    this.coordTime = 0
    this.tf = 1
    this.scoreTick = 0
    this.fragTimer = 0
    this.hitCd = 0
    this.fireCd = 0
    this.stabilizeT = 0
    this.trauma = 0
    this.hurtV = 0
    this.ending = false
    this.tipsOn = true
    this.tipI = 0
    this.tipT = 1.6
    this.hullWarned = false
    this.bandFired = [false, false, false]
    this.lastLoot = 0
    this.camMode = 'chase'
    this.cd1 = 0
    this.cd2 = 0
    this.cloakT = 0
    this.wellLife = 0
    if (this.wellMesh) this.wellMesh.visible = false
    this.layer = 'ship'
    this.footPlanet = null
    this.returns = {}
    clearRun()
    this.clearLocals()
    this.owned = starterWeapons(this.originId)
    this.weapon = signatureWeapon(this.originId)
    this.powerT = 0
    this.razed.clear()
    this.clearLoot()
    this.skirmish = false
    this.homePatrols = 0
    this.homePatrolT = 90
    // Bütün türler baştan dünyada: her biri kendi ev sisteminde karakolla başlar.
    this.seedWorld()
    this.seedRival()
    // Tombişler Altın kuzenleriyle baştan müttefik (sonra bozuşabilirler). Oyuncu biriyse öteki ona yakın başlar.
    if (this.originId !== 'tombis' && this.originId !== 'kepler452') this.botPacts.add(this.pactKey('kepler452', 'tombis'))
    else {
      const kin: OriginId = this.originId === 'tombis' ? 'kepler452' : 'tombis'
      this.relOf(kin).rel = 40
    }
    this.layoutUniverse(homeSystem(this.originId))
    this.up = { hull: 1, shield: 1, weapon: 1, engine: 1, stealth: 1, rocket: 1 }
    this.parts = []
    this.upSlot = 'hull'
    this.skillCd = 0
    this.skillT = 0
    this.squadOrder = 'takip'
    this.squadHold = null
    this.applyUpgradeStats()
    this.refreshShipLook()
    this.captured = 0
    this.questLog = []
    this.discovered = []
    this.route = null
    this.questPlanetId = this.pickFirstPlanet()
    this.questPlanet2 = this.pickSecondPlanet()
    this.tipsOn = false
    this.hull = this.hullMax
    this.hp = this.hpMax
    this.shield = this.shieldMax
    const homePlanet = this.planets.find((p) => p.def.home) ?? null
    if (homePlanet) {
      vA.set(-homePlanet.pos.x, 0, -homePlanet.pos.z)
      if (vA.lengthSq() < 1) vA.set(0, 0, 1)
      vA.normalize().applyAxisAngle(AXIS_Y, 0.35)
      vA.y = 0.18
      vA.normalize()
      this.pos.copy(homePlanet.pos).addScaledVector(vA, homePlanet.def.radius + 34)
      this.vel.set(0, 0, 0)
      vB.copy(homePlanet.pos).sub(this.pos).normalize()
      vC.crossVectors(vB, WORLD_UP).normalize()
      vB.addScaledVector(vC, 0.9).normalize()
      quatFromForward(this.quat, vB)
      this.foundStartOutpost(homePlanet, vA)
    } else {
      this.pos.set(0, 48, 220)
      this.vel.set(0, 0, 0)
      quatFromForward(this.quat, vB.set(1, 0, 0))
    }
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    for (const f of this.frags) {
      f.alive = false
      f.mesh.visible = false
    }
    for (let i = 0; i < 4; i++) this.spawnFragment(Math.PI / 2 - 0.4 - i * 0.32, this.fragInner + 85 + i * 12, 18 + i * 6)
    for (let i = 0; i < 7; i++) this.spawnFragment()
    // Ev sistemi sakin: başta eğitim devriyesi yok (keşif gemisi görevinden sonra en çok bir tane).
    this.homePatrols = 0
    this.questStart(0, true)
    // İlk görevin brifingi oyun açılınca gelir.
    this.briefPending = 0
    this.briefT = 1.2
    this.briefing = false
    this.spawnHomePatrols(this.homePatrols)
    this.tipT = 7
    if (homePlanet) this.toast(`${homePlanet.def.name}: ev gezegenin. Üssün kuruldu (sv 1). Sol üstteki görev kartını izle.`)
    this.diskMat.uniforms.uAlpha.value = 1
    this.hideControls()
  },

  /* ---------- İlk karşılaşma kataloğu: ırkın kendisi ve gemisi, seçim ekranındaki gibi döner ---------- */
  /** Katalog görüntüsü: ırkın yaya karakteri ve gemisi (ya da Garibanlar ve Ağaları). Ayrı bir WebGL bağlamı
   *  açmadan ana çizicide bir kez çizilir ve 2B tuvale kopyalanır (bazı makinelerde ikinci bağlam açılmıyordu). */
  racePreview(this: Game, fac: OriginId | null, canvasId = 'enc-shot') {
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null
    if (!canvas) return
    canvas.classList.toggle('hidden', !fac)
    if (fac) this.raceShot(canvas, fac)
  },

  raceShot(this: Game, canvas: HTMLCanvasElement, who: OriginId | 'gariban') {
    const W = 520
    const H = 300
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    const scene = new Scene()
    scene.add(new HemisphereLight(0xffffff, 0x2a2030, 1.5))
    const key = new DirectionalLight(0xfff0d8, 2.4)
    key.position.set(3, 5, 4)
    scene.add(key)
    const rim = new DirectionalLight(0x9ab8ff, 1.2)
    rim.position.set(-4, 3, -3)
    scene.add(rim)
    const cam = new PerspectiveCamera(32, W / H, 0.1, 100)
    cam.position.set(0, 2.2, 9)
    cam.lookAt(0, 1.1, 0)
    const rigs: Rig[] = []
    if (who === 'gariban') {
      const boss = buildCreature(GARIBAN_BOSS_LOOK)
      boss.root.position.set(1.4, 0, 0)
      boss.root.scale.multiplyScalar(1.45)
      boss.root.rotation.y = -0.35
      const a = buildCreature(GARIBAN_LOOK)
      a.root.position.set(-1.6, 0, 0.4)
      a.root.scale.multiplyScalar(1.2)
      a.root.rotation.y = 0.4
      const b = buildCreature(GARIBAN_LOOK)
      b.root.position.set(-0.2, 0, -0.8)
      b.root.scale.multiplyScalar(1.1)
      rigs.push(boss, a, b)
    } else {
      const rig = buildCreature(originLook(who))
      rig.root.position.set(-2.1, 0, 0)
      rig.root.scale.multiplyScalar(1.35)
      rig.root.rotation.y = 0.35
      rigs.push(rig)
      const ship = buildShip(who)
      ship.root.position.set(1.9, 1.3, 0)
      ship.root.scale.setScalar(0.85)
      ship.root.rotation.set(0.25, Math.PI * 0.72, 0)
      ship.cockpit.visible = false
      ship.shield.visible = false
      scene.add(ship.root)
    }
    for (const rg of rigs) {
      scene.add(rg.root)
      this.stepRig(rg, 0, false, 0)
    }
    const rt = new WebGLRenderTarget(W, H)
    rt.texture.colorSpace = SRGBColorSpace
    const r = this.renderer
    const prev = r.getRenderTarget()
    const prevAlpha = r.getClearAlpha()
    const prevColor = new Color()
    r.getClearColor(prevColor)
    let ok = true
    try {
      r.setRenderTarget(rt)
      r.setClearColor(0x000000, 0)
      r.clear()
      r.render(scene, cam)
      const buf = new Uint8Array(W * H * 4)
      r.readRenderTargetPixels(rt, 0, 0, W, H, buf)
      const img = ctx.createImageData(W, H)
      // GL alttan üste okur: satırları çevir.
      for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4)
      ctx.clearRect(0, 0, W, H)
      ctx.putImageData(img, 0, 0)
    } catch {
      ok = false
    } finally {
      r.setRenderTarget(prev)
      r.setClearColor(prevColor, prevAlpha)
      rt.dispose()
      this.disposeMats(scene as unknown as THREEGroup)
    }
    canvas.classList.toggle('hidden', !ok)
    return ok
  },

  v3(this: Game, v: Vector3): V3 {
    return [v.x, v.y, v.z]
  },

  /** Oyunun kalıcı durumunun anlık görüntüsü. */
  snapshotGame(this: Game): SavedGame {
    const colonies: SavedColony[] = []
    for (const c of Object.values(this.colonies)) {
      if (!c) continue
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(c)) {
        if (k === 'root' || k === 'core' || k === 'coreBar' || k === 'turrets' || k === 'dir') continue
        out[k] = v
      }
      out.dir = this.v3(c.dir)
      out.turrets = c.turrets.map((t) => ({ dir: this.v3(t.dir), hull: t.hull, kind: t.kind, lvl: t.lvl }))
      colonies.push(out as SavedColony)
    }
    // Yayayken kayıt: gezegenin üstünde, gemide uyanırsın.
    const pos = this.layer === 'foot' && this.footPlanet ? this.footPlanet.pos.clone().addScaledVector(vO1.copy(this.pos).sub(this.footPlanet.pos).normalize(), this.footPlanet.def.radius + 40) : this.pos
    return {
      v: SAVE_VERSION,
      at: Date.now(),
      origin: this.originId,
      universe: this.universeId,
      pos: this.v3(pos),
      quat: [this.quat.x, this.quat.y, this.quat.z, this.quat.w],
      hull: Math.max(1, this.hull),
      shield: this.shield,
      energy: this.energy,
      ore: this.ore,
      crystal: this.crystal,
      score: this.score,
      kills: this.kills,
      properTime: this.properTime,
      clockT: this.clockT,
      up: { ...this.up },
      parts: [...this.parts],
      owned: [...this.owned],
      weapon: this.weapon,
      questIdx: this.questIdx,
      captured: this.captured,
      questLog: [...this.questLog],
      discovered: [...this.discovered],
      colonies,
      rel: JSON.parse(JSON.stringify(this.rel)) as Record<string, unknown>,
      cleared: [...this.cleared],
      aga: [...this.agaLeft],
      pacts: [...this.botPacts],
      stock: { ...this.botStock },
      razed: [...this.razed],
      nativesLeft: [...this.nativesLeft],
      mined: [...this.mined],
      regrow: [...this.regrow].map(([k, t]) => [k, t - this.clockT] as [string, number]),
      botSeeded: [...this.botSeeded],
      squad: [...this.squad, ...this.units.filter((u) => u.alive && u.squad).map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }))],
      stranded: this.stranded.map((x) => ({ planetId: x.planetId, universe: x.universe, dir: this.v3(x.dir), crew: x.crew })),
      lastTalk: {},
      flags: { tour: this.tourDone, avlu: this.avluSeen, df: this.darkForestOn, gariban: this.garibanSeen, seen: [...this.raceSeen] },
      war: this.warSnapshot(),
    }
  },

  /** Otomatik kayıt: yalnız sakin anda (savaşta, inişte, geçişte değil). */
  saveGame(this: Game, force = false) {
    if (!force && (this.mode !== 'map' || this.fading || this.fighting() || this.hull <= 0)) return false
    const ok = writeGame(this.snapshotGame())
    this.refreshContinue()
    return ok
  },

  autosave(this: Game, dt: number) {
    this.saveT -= dt
    if (this.saveT > 0) return
    this.saveT = 30
    if (this.saveGame()) document.getElementById('save-dot')?.classList.add('on')
    window.setTimeout(() => document.getElementById('save-dot')?.classList.remove('on'), 1200)
  },

  refreshContinue(this: Game) {
    const g = readGame()
    const b = document.getElementById('btn-continue')
    if (!b) return
    b.classList.toggle('hidden', !g)
    if (g) {
      const o = ORIGINS.find((x) => x.id === g.origin)
      const mins = Math.round(g.properTime / 60)
      b.textContent = `Devam et · ${o ? originLook(o.id).name : ''} · ${mins} dk`
    }
  },

  /** Kayıtlı oyunu yükle. */
  loadGame(this: Game) {
    this.audio.preload('aga-vurus', 'aga-olum', 'avlu-tema', 'karadelik')
    const g = readGame()
    if (!g || !ORIGINS.some((o) => o.id === g.origin)) return false
    this.showShip(g.origin as OriginId)
    this.fadeTo(() => {
      this.resetRun()
      this.applySaved(g)
      this.mode = 'map'
      this.snapCamera = true
      this.input.requestLock()
    })
    return true
  },

  applySaved(this: Game, g: SavedGame) {
    this.clearColonies()
    this.colonies = {}
    for (const raw of g.colonies) {
      const c = { ...raw } as unknown as Colony
      c.dir = new Vector3(...raw.dir)
      c.root = null
      c.core = null
      c.coreBar = null
      c.turrets = raw.turrets.map((t) => ({ dir: new Vector3(...t.dir), root: new Group(), head: new Group(), cool: 0.5, hull: t.hull, alive: true, kind: t.kind, lvl: t.lvl }))
      this.colonies[c.planetId] = c
    }
    this.rel = g.rel as typeof this.rel
    this.cleared = new Set(g.cleared)
    this.agaLeft = new Map(g.aga ?? [])
    for (const id of g.bossDown ?? []) this.agaLeft.set(id, 0)
    this.botPacts = new Set(g.pacts ?? [])
    this.botStock = { ...(g.stock ?? {}) } as Partial<Record<OriginId, number>>
    this.warRestore(g.war)
    this.razed = new Map(g.razed)
    this.nativesLeft = new Map(g.nativesLeft)
    this.mined = new Map(g.mined)
    this.botSeeded = new Set(g.botSeeded)
    this.clockT = g.clockT
    this.properTime = g.properTime
    this.regrow = new Map(g.regrow.map(([k, t]) => [k, this.clockT + t]))
    this.up = { ...this.up, ...(g.up as Record<UpId, number>) }
    this.parts = [...g.parts]
    this.owned = g.owned as WeaponId[]
    this.weapon = g.weapon as WeaponId
    this.applyUpgradeStats()
    this.refreshShipLook()
    this.layoutUniverse(g.universe as UniId)
    this.pos.set(...g.pos)
    this.keepOutOfPlanets(this.pos, 30)
    this.quat.set(...g.quat)
    this.vel.set(0, 0, 0)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.hull = Math.min(this.hullMax, g.hull)
    this.shield = Math.min(this.shieldMax, g.shield)
    this.energy = g.energy
    this.ore = g.ore
    this.crystal = g.crystal
    this.score = g.score
    this.kills = g.kills
    this.questLog = [...g.questLog]
    this.discovered = [...g.discovered]
    this.squad = g.squad.map((m) => ({ kind: m.kind as SettlerKind, hull: m.hull, hullMax: m.hullMax }))
    this.stranded = g.stranded.map((x) => ({ planetId: x.planetId, universe: x.universe as UniId, dir: new Vector3(...x.dir), crew: x.crew.map((m) => ({ kind: m.kind as SettlerKind, hull: m.hull, hullMax: m.hullMax })) }))
    this.buildEscorts()
    this.captured = g.captured
    this.tourDone = Boolean(g.flags?.tour)
    this.avluSeen = Boolean(g.flags?.avlu)
    this.darkForestOn = Boolean(g.flags?.df)
    this.garibanSeen = Boolean(g.flags?.gariban)
    this.raceSeen = new Set((g.flags?.seen ?? []).filter((x): x is OriginId => ORIGINS.some((o) => o.id === x)))
    this.questStart(g.questIdx, true)
    this.briefPending = -1
    this.briefing = false
    this.toast(`Kaldığın yerden devam: ${UNIVERSES[this.universeId].name}.`)
  },

  continueRun(this: Game) {
    this.mode = 'map'
    this.grace = Math.max(this.grace, 2)
    this.input.requestLock()
  },

  pause(this: Game) {
    if (this.mode !== 'map' && this.mode !== 'combat') return
    this.suppressPause = true
    this.pausedFrom = this.mode
    this.mode = 'pause'
    this.input.exitLock()
    this.dom.levels.textContent = `Gövde ${this.up.hull} · Kalkan ${this.up.shield} · Silah ${this.up.weapon} · Motor ${this.up.engine} · Gizlilik ${this.up.stealth}`
    window.setTimeout(() => {
      this.suppressPause = false
    }, 0)
  },

  resume(this: Game) {
    this.mode = this.pausedFrom === 'combat' ? 'combat' : 'map'
    this.input.requestLock()
  },

  goTitle(this: Game) {
    this.refreshContinue()
    this.fadeToken++
    this.fading = false
    this.dom.fade.classList.remove('on')
    this.clearCombat()
    this.clearFleets()
    this.clearShots()
    this.mode = 'title'
    this.visual.root.visible = false
    this.mapRoot.visible = true
    this.diskMat.uniforms.uAlpha.value = 1
    this.input.exitLock()
    this.hideControls()
    this.applyPresentation()
  },

  skipIntro(this: Game) {
    if (this.mode !== 'intro') return
    this.finishIntro()
    this.skipLock = 0.45
    this.dom.title.style.pointerEvents = 'none'
    const block = this.dom.title.querySelector('.title-block')
    if (block instanceof HTMLElement) block.style.pointerEvents = 'none'
    window.setTimeout(() => {
      this.dom.title.style.pointerEvents = ''
      if (block instanceof HTMLElement) block.style.pointerEvents = ''
    }, 380)
  },

  finishIntro(this: Game) {
    this.mode = 'title'
    this.introPoints.visible = false
    this.dom.flash.style.opacity = '0'
    this.diskMat.uniforms.uAlpha.value = 1
    this.bangPlayed = true
    this.applyPresentation()
  },

  syncLine(this: Game) {
    let idx = 0
    for (let i = 0; i < LINES.length; i++) if (this.introT >= LINES[i][0]) idx = i
    if (idx !== this.lineShown) {
      this.lineShown = idx
      this.dom.introText.textContent = LINES[idx][1]
    }
  },

  /** Atölye (kendi üssün sv3+) parça fiyatlarını %15 düşürür. */
  partCost(this: Game, tier: number): Cost {
    // Geliştirici portalı: parçalar bedava.
    if (this.devFree) return { energy: 0, ore: 0, crystal: 0 }
    const c = tierCost(tier)
    const shop = Object.values(this.colonies).some((x) => x && this.mine(x) && x.level >= 3)
    if (!shop) return c
    return { energy: Math.round(c.energy * 0.85), ore: Math.round(c.ore * 0.85), crystal: Math.round(c.crystal * 0.85) }
  },

  /** Üs yükseltme: enerji + maden; üst seviyeler kristal de ister. */
  colonyUpCost(this: Game, target: number): Cost {
    return { energy: UPGRADE_COST[target] ?? 0, ore: 2 + target * 2, crystal: target >= 4 ? target - 3 : 0 }
  },

  turretCost(this: Game): Cost {
    return { energy: TURRET_COST, ore: 2, crystal: 0 }
  },

  canPay(this: Game, c: Cost) {
    return this.energy >= c.energy && this.ore >= c.ore && this.crystal >= c.crystal
  },

  costText(this: Game, c: Cost) {
    const bits = [`${fmt(c.energy)} enerji`]
    if (c.ore) bits.push(`⛏ ${c.ore}`)
    if (c.crystal) bits.push(`◆ ${c.crystal}`)
    return bits.join(' · ')
  },

  /** Parça tak: yuvanın bir sonraki kademesinden seçilen parça. */
  buy(this: Game, id: UpId, partId?: string) {
    const level = this.up[id]
    if (level >= 5) return false
    const opts = nextOptions(this.originId, id, level)
    const part = opts.find((o) => o.id === partId) ?? opts[0]
    if (!part) return false
    const cost = this.partCost(level + 1)
    if (!this.canPay(cost)) {
      this.toast(`Yetersiz kaynak: ${this.costText(cost)}`)
      return false
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.crystal -= cost.crystal
    this.up[id] = level + 1
    this.parts.push(part.id)
    this.applyUpgradeStats()
    this.questEvent('upgrade')
    if (id === 'hull') this.hull = Math.min(this.hullMax, this.hull + 30)
    if (id === 'shield') this.shield = this.shieldMax
    this.audio.ui()
    this.toast(part.legend ? `Efsane parça takıldı: ${part.name}` : `Takıldı: ${part.name}`)
    this.refreshShipLook()
    this.renderUpgrades()
    return true
  },

  applyUpgradeStats(this: Game) {
    const o = originById(this.originId)
    const m = sumMods(this.originId, this.parts)
    // Taban kademe artışı küçük; asıl fark seçilen parçalardan gelir.
    this.hullMax = Math.round(o.hull + (this.up.hull - 1) * 14 + m.hull)
    this.shieldMax = Math.round(o.shield + (this.up.shield - 1) * 8 + m.shield)
    this.regen = (o.regen + (this.up.shield - 1) * 0.8) * 1.32 * m.regen
    this.weaponMul = o.weapon * (1 + (this.up.weapon - 1) * 0.1) * m.weapon
    this.engineMul = o.engine * (1 + (this.up.engine - 1) * 0.06) * m.engine
    this.stealthMul = (o.stealth / (1 + (this.up.stealth - 1) * 0.1)) * m.noise
    this.rocketRange = ROCKET_RANGE + m.range
    this.rocketBlast = 1 + m.blast
    this.rocketBurn = m.burn
    this.hull = Math.min(this.hull, this.hullMax)
    this.shield = Math.min(this.shield, this.shieldMax)
  },

  /** Takılı parçalar gemiye görünür ekler verir: kademe 3+ yan kanatçık, efsane parça parlayan halka. */
  refreshShipLook(this: Game) {
    const ship = this.visual?.root
    if (!ship) return
    const old = ship.getObjectByName('parts-fx')
    if (old) {
      ship.remove(old)
      old.traverse((o) => {
        const mm = o as Mesh
        if (mm.isMesh) {
          mm.geometry.dispose()
          ;(mm.material as MeshBasicMaterial).dispose()
        }
      })
    }
    const top = Math.max(...Object.values(this.up))
    if (top < 3) return
    const g = new Group()
    g.name = 'parts-fx'
    const tint = new Color((SHIP_STYLE[this.originId] ?? SHIP_STYLE.earth).neon)
    const legends = this.parts.filter((id) => id.startsWith('legend-')).length
    const fin = new MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.85 })
    const n = top >= 4 ? 2 : 1
    for (let i = 0; i < n; i++) {
      for (const side of [-1, 1]) {
        const blade = new Mesh(new BoxGeometry(0.08, 0.05, 1.6 - i * 0.4), fin)
        blade.position.set(side * (1.55 + i * 0.35), -0.05 - i * 0.12, 0.2 + i * 0.3)
        blade.rotation.z = side * 0.25
        g.add(blade)
      }
    }
    if (legends > 0) {
      // Efsane parça: motorların arkasında küçük, parlayan halkalar (her efsane parça bir halka).
      const halo = new MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.7 })
      for (let i = 0; i < Math.min(3, legends); i++) {
        const ring = new Mesh(new TorusGeometry(0.3 + i * 0.06, 0.025, 6, 32), halo)
        ring.position.z = 2.3 + i * 0.35
        ring.name = 'legend-ring'
        g.add(ring)
      }
    }
    ship.add(g)
  },

  renderUpgrades(this: Game) {
    this.dom.upLoot.textContent = this.lastLoot > 0 ? `Ganimet +${fmt(this.lastLoot)} enerji` : ''
    this.dom.upEnergy.textContent = `Enerji ${fmt(this.energy)} · ⛏ Maden ${this.ore} · ◆ Kristal ${this.crystal}`
    const list = this.dom.upList
    list.innerHTML = ''
    // Onarım: hasarlı gövde enerji ve madenle onarılır (kendi üssünde park ederken de yavaşça onarılır).
    {
      const miss = Math.ceil(this.hullMax - this.hull)
      const row = document.createElement('div')
      row.className = 'up-repair'
      if (miss > 0) {
        const cost = this.repairCost(miss)
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'primary'
        b.textContent = `⚒ Gemiyi onar (R): +${miss} gövde · ${cost.energy} enerji${cost.ore ? ` · ⛏ ${cost.ore}` : ''}`
        b.disabled = this.energy < cost.energy || this.ore < cost.ore
        b.addEventListener('click', () => this.repairShip())
        row.append(b)
        if (b.disabled) {
          const p = document.createElement('p')
          p.className = 'fine'
          p.textContent = 'Kaynak yetmiyor: kendi üssünde park edersen gemi yavaşça kendiliğinden onarılır.'
          row.append(p)
        }
      } else {
        const p = document.createElement('p')
        p.className = 'fine'
        p.textContent = `Gövde sağlam (${Math.round(this.hull)}/${this.hullMax}).`
        row.append(p)
      }
      list.append(row)
    }
    const tabs = document.createElement('div')
    tabs.className = 'up-tabs'
    SLOTS.forEach((sl, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'up-tab' + (sl.id === this.upSlot ? ' on' : '')
      const pips = Array.from({ length: 5 }, (_, k) => `<i class="${k < this.up[sl.id] ? 'on' : ''}"></i>`).join('')
      b.innerHTML = `<b>${i + 1}</b> ${sl.name}<span class="pips">${pips}</span>`
      b.addEventListener('click', () => {
        this.upSlot = sl.id
        this.renderUpgrades()
      })
      tabs.append(b)
    })
    list.append(tabs)
    const slot = this.upSlot
    const level = this.up[slot]
    const fitted = this.parts.map((id) => partById(this.originId, id)).filter((p): p is Part => Boolean(p && p.slot === slot))
    const have = document.createElement('p')
    have.className = 'up-have'
    have.textContent = fitted.length ? `Takılı: ${fitted.map((p) => p.name).join(' → ')}` : 'Takılı: fabrika parçası'
    list.append(have)
    const opts = nextOptions(this.originId, slot, level)
    if (!opts.length) {
      const done = document.createElement('p')
      done.className = 'up-have'
      done.textContent = 'Bu yuva tamam: efsane parça takılı.'
      list.append(done)
      return
    }
    const cost = this.partCost(level + 1)
    const row = document.createElement('div')
    row.className = 'up-cards'
    for (const part of opts) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'up-card' + (part.legend ? ' legend' : '')
      b.disabled = !this.canPay(cost)
      b.innerHTML = `<strong>${part.name}</strong><small>${part.blurb}</small><em>${this.costText(cost)}</em>`
      b.addEventListener('click', () => this.buy(slot, part.id))
      row.append(b)
    }
    list.append(row)
    if (level + 1 < 5) {
      const hint = document.createElement('p')
      hint.className = 'up-hint'
      hint.textContent = `Kademe ${level + 1}/5 · ikisinden birini seç, seçim kalıcı. 5. kademe ırkına özel efsane parça.`
      list.append(hint)
    }
  },

  addScore(this: Game, n: number) {
    this.score += n
    this.checkUnlocks()
    if (this.score > this.best) {
      this.best = this.score
      this.save.best = this.best
      writeSave(this.save)
    }
  },

  toast(this: Game, msg: string) {
    this.dom.toast.textContent = msg
    this.toastT = 3.6
  },

  checkUnlocks(this: Game) {
    const order = WEAPONS.map((item) => item.id)
    const bonus = this.score >= 500 ? 4 : this.score >= 320 ? 3 : this.score >= 180 ? 2 : this.score >= 80 ? 1 : 0
    const want = Math.min(order.length, starterWeapons(this.originId).length + bonus)
    while (this.owned.length < want) {
      const next = order.find((id) => !this.owned.includes(id))
      if (!next) break
      this.owned.push(next)
      const info = WEAPONS.find((item) => item.id === next)
      const text = `Yeni silah: ${info?.name ?? next}`
      this.toast(text)
      const banner = document.getElementById('unlock')
      if (banner) {
        banner.textContent = text
        banner.classList.add('on')
        window.setTimeout(() => banner.classList.remove('on'), 2600)
      }
    }
  },

  feed(this: Game, icon: string, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
    this.feedLog.push(`${icon} ${text}`)
    if (this.feedLog.length > 120) this.feedLog.shift()
    const host = document.getElementById('feed')
    if (!host) return
    const key = `${icon}|${text}`
    const hit = this.feedItems.find((f) => f.key === key)
    if (hit) {
      hit.n++
      hit.life = 3.2
      const b = hit.el.querySelector('b')
      if (b) b.textContent = `×${hit.n}`
      return
    }
    const el = document.createElement('div')
    el.className = `feed-item ${tone}`
    const i = document.createElement('i')
    i.textContent = icon
    const span = document.createElement('span')
    span.textContent = text
    const b = document.createElement('b')
    el.append(i, span, b)
    host.prepend(el)
    this.feedItems.unshift({ key, el, n: 1, life: 3.2 })
    while (this.feedItems.length > 4) this.feedItems.pop()?.el.remove()
  },

  tickFeed(this: Game, dt: number) {
    for (let i = this.feedItems.length - 1; i >= 0; i--) {
      const f = this.feedItems[i]
      f.life -= dt
      f.el.style.opacity = String(clamp(f.life * 1.5, 0, 1))
      if (f.life <= 0) {
        f.el.remove()
        this.feedItems.splice(i, 1)
      }
    }
  },

  floatDamage(this: Game, at: Vector3, amount: number, cls = '', up?: Vector3) {
    const host = document.getElementById('floats')
    if (!host) return
    const el = document.createElement('span')
    el.textContent = String(Math.max(1, Math.round(amount)))
    if (cls) el.className = cls
    host.append(el)
    this.floats.push({ el, life: cls ? 1 : 0.8, pos: at.clone(), up: up?.clone() })
  },

  /** Yüzen yazı (ör. Ninni'nin "Z z z"si): hasar sayısı gibi yükselip söner. */
  floatText(this: Game, at: Vector3, text: string, color: number) {
    const host = document.getElementById('floats')
    if (!host) return
    const el = document.createElement('span')
    el.textContent = text
    el.style.color = `#${color.toString(16).padStart(6, '0')}`
    el.style.fontSize = '26px'
    host.append(el)
    this.floats.push({ el, life: 1.6, pos: at.clone() })
  },

  paintFloats(this: Game) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const item = this.floats[i]
      item.life -= 0.016
      if (item.up) item.pos.addScaledVector(item.up, 0.12)
      else item.pos.y += 0.12
      const p = item.pos.clone().project(this.camera)
      if (item.life <= 0 || p.z > 1) {
        item.el.remove()
        this.floats.splice(i, 1)
        continue
      }
      item.el.style.left = `${(p.x * 0.5 + 0.5) * 100}%`
      item.el.style.top = `${(-p.y * 0.5 + 0.5) * 100}%`
      item.el.style.opacity = String(clamp(item.life * 1.4, 0, 1))
    }
  },

  paintLock(this: Game) {
    const el = document.getElementById('lock-on')
    if (!el) return
    const target = this.fighting() ? (this.pickedTarget?.alive ? this.pickedTarget : this.lockTarget) : null
    if (!target?.alive) {
      el.classList.add('hidden')
      return
    }
    const p = target.pos.clone().project(this.camera)
    if (p.z > 1) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    el.style.left = `${(p.x * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-p.y * 0.5 + 0.5) * 100}%`
    el.classList.toggle('picked', target === this.pickedTarget)
    el.dataset.role = target.role === 'avci' ? 'AVCI' : target.role === 'bombaci' ? 'BOMBACI' : target.role === 'kalkan' ? (target.shield > 0 ? 'KALKANLI' : 'KALKAN KIRILDI') : target.giant ? 'DEV' : ''
  },

  updateLod(this: Game) {
    for (const planet of this.planets) {
      const dist = this.pos.distanceTo(planet.pos)
      if (planet.village) planet.village.visible = dist < Math.max(420, planet.def.radius * 4) && !this.colonies[planet.def.id]
    }
    for (const poi of this.pois) {
      poi.getWorldPosition(vA)
      poi.visible = this.pos.distanceTo(vA) < Math.max(520, (poi.parent?.scale.x ?? 0) * 2)
    }
    // Üs garnizonu yörüngeden görünür (yayayken gerçek askerler var); sayısı nüfusa göre.
    for (const c of Object.values(this.colonies)) {
      if (!c?.root || c.universe !== this.universeId) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      const show = this.layer === 'ship' && this.pos.distanceTo(planet.pos) < Math.max(420, planet.def.radius * 4) && this.shipGround !== c.planetId
      let g = c.root.userData.garrison as Group | undefined
      if (!g && show) g = this.buildGarrisonShow(c, planet, c.root)
      if (!g) continue
      g.visible = show
      if (!show) continue
      const n = Math.min(6, Math.floor(c.pop))
      const rigs = (g.userData.rigs as Rig[] | undefined) ?? []
      for (let ri = 0; ri < rigs.length; ri++) {
        rigs[ri].root.visible = ri < n
        if (ri < n) this.stepRig(rigs[ri], 0, false, 0)
      }
    }
    // Köy figürleri yalnız yörüngeden görülen yaşam izidir: yüzeye inince gerçek yerliler doğar,
    // gezegen temizlenince ya da üs kurulunca kaybolurlar. Vurulamayan, donmuş yerli kalmaz.
    for (const planet of this.planets) {
      const village = planet.village
      if (!village?.visible) continue
      const id = planet.def.id
      // Odaktaki gezegende gerçek (kalıcı) yerliler görünür; köy figürleri yalnız uzaktaki gezegenlerin yaşam izi.
      const life = !this.cleared.has(id) && !this.colonies[id] && planet !== this.focusPlanet && !(this.layer === 'foot' && this.footPlanet === planet)
      const left = this.nativesLeftOf(planet)
      const rigs = (village.userData.rigs as Rig[] | undefined) ?? []
      for (let ri = 0; ri < rigs.length; ri++) {
        const rig = rigs[ri]
        rig.root.visible = life && ri < left
        if (rig.root.visible) this.stepRig(rig, rig.style === 'hop' ? 2.4 : 1.2, false, 0)
      }
    }
  },

  /** Jüpiter savaş anıtı: kaide üstünde iki portre (oyuncunun eklediği fotoğraflar), ortada altın anahtar heykeli.
   *  İnsan boyunun 2–3 katı: ne kaybolacak kadar küçük ne manzarayı kapatacak kadar büyük. */
  buildMonument(this: Game) {
    const m = new Group()
    m.name = 'monument'
    const stone = new MeshStandardMaterial({ color: 0x6f665a, roughness: 0.9, flatShading: true })
    const dark = new MeshStandardMaterial({ color: 0x3e3830, roughness: 0.85, flatShading: true })
    const gold = new MeshStandardMaterial({ color: 0xd9a63a, metalness: 0.85, roughness: 0.3, emissive: 0x3a2808, emissiveIntensity: 0.4 })
    const add = (o: Mesh, x: number, y: number, z: number) => {
      o.position.set(x, y, z)
      m.add(o)
      return o
    }
    // Basamaklı kaide.
    add(new Mesh(new BoxGeometry(10.5, 0.6, 3.4), dark), 0, -0.1, 0)
    add(new Mesh(new BoxGeometry(9.6, 0.7, 2.6), stone), 0, 0.55, 0)
    const loader = new TextureLoader()
    const frame = (file: string, w: number, h: number, x: number) => {
      const tex = loader.load(file)
      tex.colorSpace = SRGBColorSpace
      const cy = 0.9 + 0.5 + h / 2
      // Taş dikme, altın çerçeve, fotoğraf (iki yüzü de görünür).
      add(new Mesh(new BoxGeometry(w + 0.7, h + 0.7, 0.5), stone), x, cy, -0.05)
      for (const [fx, fy, fw, fh] of [
        [0, h / 2 + 0.17, w + 0.5, 0.16],
        [0, -h / 2 - 0.17, w + 0.5, 0.16],
        [w / 2 + 0.17, 0, 0.16, h + 0.5],
        [-w / 2 - 0.17, 0, 0.16, h + 0.5],
      ] as const)
        add(new Mesh(new BoxGeometry(fw, fh, 0.14), gold), x + fx, cy + fy, 0.24)
      const photo = new MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 })
      add(new Mesh(new PlaneGeometry(w, h), photo), x, cy, 0.215)
      const backPhoto = add(new Mesh(new PlaneGeometry(w, h), photo), x, cy, -0.315)
      backPhoto.rotation.y = Math.PI
      add(new Mesh(new BoxGeometry(0.5, 0.5, 0.5), dark), x, 0.95 + 0.25, 0)
    }
    frame('tex/jupiter/anit-1.jpg', 3.6, 2.7, -2.5)
    frame('tex/jupiter/anit-2.jpg', 2.1, 3.0, 2.4)
    // Ortada altın anahtar heykeli.
    const key = buildCreature(KEY_BOSS_LOOK)
    key.root.scale.setScalar(1.25)
    key.root.position.set(0, 0.9 + 1.05 * 1.25, 0.6)
    m.add(key.root)
    // Altın plaket.
    add(new Mesh(new BoxGeometry(3.2, 0.42, 0.08), gold), 0, 0.6, 1.33)
    return m
  },

  buildVillage(this: Game, def: PlanetDef, mesh: Group) {
    const g = new Group()
    g.scale.setScalar(1 / def.radius)
    const purple = def.village === 'purple'
    const rigs: Rig[] = []
    const huts: Vector3[] = []
    for (let i = 0; i < 6; i++) {
      const y = 1 - ((i + 0.5) / 6) * 2
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const phi = i * 2.4
      const up = new Vector3(Math.cos(phi) * ring, y, Math.sin(phi) * ring).normalize()
      const hut = buildDwelling(nativeLook(def).form, purple ? 0x8d5ae0 : def.color, i)
      const tangent = new Vector3(0, 1, 0).cross(up)
      if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0)
      tangent.normalize()
      const bit = new Vector3().crossVectors(tangent, up).normalize()
      hut.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
      hut.position.copy(up).multiplyScalar(def.radius - 0.15)
      huts.push(up.clone())
      // Yerli evleri insan boyunda: üs çekirdeğinin yanında dev görünüp onu gizlemesin.
      hut.scale.setScalar(2.2)
      g.add(hut)
      if (i < 4) {
        const look = nativeLook(def)
        const rig = buildCreature(look)
        const size = purple ? 2.4 : 1.8
        rig.root.position.copy(up).multiplyScalar(def.radius - FEET * size + 0.05).addScaledVector(tangent, 4)
        rig.root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
        rig.root.scale.setScalar(size)
        rig.root.userData.rig = rig
        rigs.push(rig)
        g.add(rig.root)
      }
    }
    if (def.id === 'jupiter' && huts.length) {
      // Savaş anıtı: Altın Anahtarların kampının 18 birim yanında, yüzü kampa dönük.
      const camp = huts[Math.abs(hashSeed(def.id)) % huts.length]
      const side = new Vector3(0, 1, 0).cross(camp)
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
      side.normalize()
      const up = camp.clone().applyAxisAngle(side, 24 / def.radius).normalize()
      const face = camp.clone().addScaledVector(up, -camp.dot(up)).normalize()
      const x = new Vector3().crossVectors(up, face).normalize()
      const mon = this.buildMonument()
      mon.scale.setScalar(1.6)
      mon.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, up, face))
      mon.position.copy(up).multiplyScalar(def.radius - 0.1)
      g.userData.monument = up.clone()
      // Anıt köyden ayrı durur: üs kurulunca köy gizlenir ama anıt yerinde kalır.
      const mg = new Group()
      mg.scale.setScalar(1 / def.radius)
      mg.add(mon)
      mesh.add(mg)
      this.pois.push(mg)
    }
    g.userData.rigs = rigs
    g.userData.huts = huts
    mesh.add(g)
    this.villages.push(g)
    return g
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    toggleCam(): void;
    canFlee(): boolean;
    beginCombat(fleet: Fleet): void;
    foeSkillSpace(dt: number): void;
    foeSkillGround(planet: Planet, c: Colony | null, dt: number): void;
    updateSkirmish(dt: number): void;
    dropLoot(at: Vector3, value: number, pieces: number): void;
    updateLoot(dt: number): void;
    clearLoot(): void;
    collectLoot(value: number): void;
    feedOutpost(value: number): void;
    winCombat(): void;
    flee(): void;
    lose(reason: 'ufuk' | 'combat' | 'sonsuz', text?: string): void;
    restoreMap(): void;
    startRun(): void;
    startAtHome(): void;
    resetRun(): void;
    racePreview(fac: OriginId | null, canvasId?: string): void;
    raceShot(canvas: HTMLCanvasElement, who: OriginId | 'gariban'): boolean;
    v3(v: Vector3): V3;
    snapshotGame(): SavedGame;
    saveGame(force?: boolean): boolean;
    autosave(dt: number): void;
    refreshContinue(): void;
    loadGame(): boolean;
    applySaved(g: SavedGame): void;
    continueRun(): void;
    pause(): void;
    resume(): void;
    goTitle(): void;
    skipIntro(): void;
    finishIntro(): void;
    syncLine(): void;
    partCost(tier: number): Cost;
    colonyUpCost(target: number): Cost;
    turretCost(): Cost;
    canPay(c: Cost): boolean;
    costText(c: Cost): string;
    buy(id: UpId, partId?: string): boolean;
    applyUpgradeStats(): void;
    refreshShipLook(): void;
    renderUpgrades(): void;
    addScore(n: number): void;
    toast(msg: string): void;
    checkUnlocks(): void;
    feed(icon: string, text: string, tone?: 'good' | 'bad' | 'info'): void;
    tickFeed(dt: number): void;
    floatDamage(at: Vector3, amount: number, cls?: string, up?: Vector3): void;
    floatText(at: Vector3, text: string, color: number): void;
    paintFloats(): void;
    paintLock(): void;
    updateLod(): void;
    buildMonument(): Group<import("three").Object3DEventMap>;
    buildVillage(def: PlanetDef, mesh: Group): Group<import("three").Object3DEventMap>;
  }
}
