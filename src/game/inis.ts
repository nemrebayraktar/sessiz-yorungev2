// İniş, yerliler (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { BufferGeometry, Group, IcosahedronGeometry, MeshStandardMaterial, Mesh, Vector3 } from 'three'
import { cruiseSpeed } from '../origins'
import { isHero, trainCap, type Colony, type InvaderKind, type SettlerKind, type Unit } from '../colony'
import { buildCreature } from '../creatures'
import { WAR } from '../races'
import { GARIBAN_BOSS_LOOK, KEY_BOSS_LOOK, factionName, footTrait, nativeLook, originLook } from '../species'

import { hashSeed, makeRng } from '../worldgen'
import { CRUISE_CAP, type Pursuit, type Party, type Planet, type Local, GARIBAN_CATALOG, AGA_HULL, vA, vB, vC, vD, vE, vF, FOOT_PITCH0, vG, vH, vO1, vO2, vO3, vO4, vO5, vO6, qB, basis, WORLD_UP, clamp, lerp, fmt, footGravity, SHIP_CREW, ESCORT_CREW, quatFromForward, must } from './shared'

export const inisMethods = {
  /** Gemideyken odak: alçağında olduğun (600 birim) en yakın inilebilir gezegen. */
  pickFocus(this: Game) {
    if (this.layer === 'foot') return this.footPlanet
    let best: Planet | null = null
    let alt = 600
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = this.pos.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        best = p
      }
    }
    return best
  },

  /** Gezegenin kampı (gezegene sabit): ilk kulübe ya da gezegen kimliğinden türetilen bir yer. */
  campOf(this: Game, planet: Planet, out: Vector3) {
    const huts = (planet.village?.userData.huts as Vector3[] | undefined) ?? []
    if (huts.length) return out.copy(huts[Math.abs(hashSeed(planet.def.id)) % huts.length]).normalize()
    const rnd = makeRng(hashSeed(`camp:${planet.def.id}`))
    out.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
    if (out.lengthSq() < 1e-4) out.set(0, 1, 0)
    return out.normalize()
  },

  ensurePop(this: Game, planet: Planet): Local[] {
    const have = this.pops.get(planet.def.id)
    if (have) return have
    const pop: Local[] = []
    this.pops.set(planet.def.id, pop)
    if (this.cleared.has(planet.def.id) || this.colonyHere(planet) || planet.def.landable === false || planet.def.heat) return pop
    const look = nativeLook(planet.def)
    const friendly = look.id === originLook(this.originId).id
    // Kalan yerli sayısı kalıcıdır: inip kalkınca yenilenmez.
    const count = friendly ? 4 : this.nativesLeftOf(planet)
    if (count <= 0) {
      this.cleared.add(planet.def.id)
      return pop
    }
    const camp = this.campOf(planet, new Vector3())
    const campW = this.worldDir(camp, planet, new Vector3())
    // Gariban gezegenlerinde Ağa (reis) da vardır; ilk yerli odur.
    const agas = (look.id === 'gariban' || look.id === 'anahtar') && !friendly ? this.agaLeftOf(planet.def.id) : 0
    const R = planet.def.radius
    for (let i = 0; i < count; i++) {
      const boss = i < agas
      const rig = buildCreature(boss ? (look.id === 'anahtar' ? KEY_BOSS_LOOK : GARIBAN_BOSS_LOOK) : look)
      const base = rig.root.scale.x * (boss ? 1.25 : 0.94 + (i % 3) * 0.06)
      rig.root.scale.setScalar(base)
      const axis = new Vector3(1, 0, 0).cross(campW)
      if (axis.lengthSq() < 1e-4) axis.set(0, 0, 1)
      axis.normalize()
      const ring = 3 + (i % 5) * 2.2 + Math.floor(i / 5) * 3.5
      const home = campW.clone().applyAxisAngle(axis, ring / R).applyAxisAngle(campW, i * 1.3).normalize()
      rig.root.position.copy(planet.pos).addScaledVector(home, R + 1.05)
      rig.root.visible = false
      this.mapRoot.add(rig.root)
      pop.push({ alive: true, root: rig.root, rig, home, axis, phase: i * 0.7, hull: boss ? AGA_HULL : 16, cool: 0.8, attack: 0, friendly, boss, stoneT: boss ? 1.2 + i * 1.1 : undefined, ldir: this.toLocal(home, planet, new Vector3()), camp: camp.clone(), goal: null, base })
    }
    return pop
  },

  /** Gezegenin inilebilir menzili. Gemi yüzeye `yarıçap + 2,5`'ten yakına giremez; o yüzden alt sınır yok. */
  landReach(this: Game, planet: Planet) {
    return Math.max(40, planet.def.radius * 0.35)
  },

  /** Gezegen bilgi kartı: gemideyken bir gezegene yaklaşınca yataklar, yerliler ve düşman savunması. */
  paintPlanetCard(this: Game, dt: number) {
    this.cardT -= dt
    if (this.cardT > 0) return
    this.cardT = 0.5
    const el = document.getElementById('planet-card')
    if (!el) return
    let planet: Planet | null = null
    if (this.mode === 'map' && this.layer === 'ship') {
      let best = Infinity
      for (const p of this.planets) {
        if (p.def.landable === false || p.def.heat) continue
        const alt = this.pos.distanceTo(p.pos) - p.def.radius
        if (alt < Math.max(260, p.def.radius * 1.2) && alt < best) {
          best = alt
          planet = p
        }
      }
    }
    el.classList.toggle('hidden', !planet)
    if (!planet) {

      return
    }
    const ore = planet.deposits.filter((d) => d.left > 0 && d.kind === 'ore').length
    const cry = planet.deposits.filter((d) => d.left > 0 && d.kind === 'crystal').length
    const c = this.colonies[planet.def.id]
    const kind = planet.def.kind === 'small' ? 'hafif' : planet.def.kind === 'large' ? 'ağır' : 'orta'
    const rows = [`<b>${planet.def.name}</b> <span class="pc-sub">${kind} yerçekimi</span>`, `⛏ ${ore} maden yatağı · ◆ ${cry} kristal yatağı`]
    if (c && c.universe === this.universeId) {
      const aa = c.turrets.filter((t) => t.alive && t.kind === 'hava').length
      const ground = c.turrets.filter((t) => t.alive && t.kind !== 'hava').length
      if (this.mine(c)) {
        const plan = this.colonyPlan(c)
        rows.push(`<span class="pc-good">${c.kind === 'main' ? 'Ana üssün' : 'Kolonin'} · sv ${c.level}</span>`, `⚔ ${plan.soldiers} asker · ⛏ ${plan.workers} işçi · ◈ ${ground} kara · ✈ ${aa} hava`)
        rows.push('<span class="pc-sub">Shift+L: üssün yanına in</span>')
      } else {
        const pop = Math.floor(Math.min(c.pop, this.capOf(c)))
        rows.push(`<span class="pc-bad">${factionName(c.owner)} üssü · sv ${c.level}</span>`, `Savunma: ~${pop} asker · ◈ ${ground} kara · ✈ ${aa} hava taret`)
        rows.push(aa ? '<span class="pc-bad">Hava savunması var: inmeden önce yörüngeden vur.</span>' : '<span class="pc-sub">Hava savunması yok: ekibinle inebilirsin.</span>')
      }
    } else if (!planet.def.home) {
      const n = this.cleared.has(planet.def.id) ? 0 : this.nativesLeftOf(planet)
      rows.push(n > 0 ? `<span class="pc-bad">Yerliler: ${n}</span> · yen, sonra B ile karakol kur` : '<span class="pc-good">Boş: karakol kurulabilir</span>')
    }
    const lost = this.stranded.filter((x) => x.planetId === planet?.def.id && x.universe === this.universeId).reduce((a, x) => a + x.crew.length, 0)
    if (lost) rows.push(`<span class="pc-bad">⚑ ${lost} mahsur ekip üyesi: in ve kurtar</span>`)
    el.innerHTML = rows.join('<br>')
  },

  nearestLandable(this: Game) {
    let best: Planet | null = null
    let bestAlt = Infinity
    for (const planet of this.planets) {
      if (planet.def.landable === false || planet.def.heat) continue
      const alt = this.pos.distanceTo(planet.pos) - planet.def.radius
      if (alt < this.landReach(planet) && alt < bestAlt) {
        best = planet
        bestAlt = alt
      }
    }
    return best
  },

  /** İniş olmadığında neden olmadığını söyler: yıldız mı, yoksa ne kadar uzak. */
  landMiss(this: Game) {
    let near: Planet | null = null
    let nearAlt = Infinity
    for (const planet of this.planets) {
      const alt = this.pos.distanceTo(planet.pos) - planet.def.radius
      if (alt < nearAlt) {
        near = planet
        nearAlt = alt
      }
    }
    if (!near) return 'İnecek kadar yakın gezegen yok.'
    if (near.def.heat || near.def.landable === false) return `${near.def.name} bir yıldız; inilmez.`
    const left = nearAlt - this.landReach(near)
    if (left < 2000) return `${near.def.name} yüzeyine ${fmt(Math.ceil(left))} birim daha yaklaş.`
    return 'İnecek kadar yakın gezegen yok.'
  },

  /** Açık uzayda gemi daha hızlı seyreder; savaşta ve gövdelerin yakınında eski sınır geçerli. */
  /** Sistemin kenarı: dışa doğru hız sönümlenir, gemi yavaşça merkeze döner. Eskiden yay gibi geri çekiyordu;
   * burun dışarı bakarken gemi geri geri uçuyor, oyuncu ileri bastıkça sınırda takılıp kalıyordu. */
  edgeReturn(this: Game, dt: number) {
    const r = this.pos.length()
    vA.copy(this.pos).multiplyScalar(-1 / r) // merkeze doğru
    const outward = -this.vel.dot(vA)
    if (outward > 0) this.vel.addScaledVector(vA, outward * (1 - Math.exp(-3 * dt)))
    this.vel.addScaledVector(vA, 24 * dt)
    quatFromForward(qB, vA)
    this.quat.slerp(qB, 1 - Math.exp(-1.4 * dt))
    const hard = this.mapLimit + 400
    if (r > hard) this.pos.multiplyScalar(hard / r)
    if (this.edgeToastCd <= 0) {
      this.edgeToastCd = 8
      this.toast('Sistemin kenarı. Gemi merkeze dönüyor — kapılar haritada (sağ alt).')
    }
  },

  /** Irkın açık uzay seyir hızı (motor geliştirmesiyle biraz artar). */
  openCap(this: Game) {
    return cruiseSpeed(this.originId) * (1 + 0.05 * (this.up.engine - 1))
  },

  /** Açık uzayda ırkın seyir hızına çıkılır; savaşta ve gövdelerin yakınında daha düşük sınır geçerli. */
  speedCap(this: Game) {
    const open = this.openCap()
    const near = Math.min(CRUISE_CAP, open * 0.85)
    if (this.fighting() || this.layer !== 'ship') return near * (this.sonicT > 0 ? 1.1 : 1)
    let clear = Infinity
    for (const planet of this.planets) clear = Math.min(clear, this.pos.distanceTo(planet.pos) - planet.def.radius * (planet.def.rings ? 1.7 : 1))
    for (const hole of this.holes) clear = Math.min(clear, this.pos.distanceTo(hole.pos) - (hole.kind === 'hole' ? Math.min(hole.rs * 6, hole.rs + 260) : 60))
    const k = clamp((clear - 260) / 700, 0, 1)
    return lerp(near, open, k) * (this.sonicT > 0 ? 1.1 : 1)
  },

  toggleSurface(this: Game) {
    if (this.layer === 'foot') {
      // Ekibin ya da üssünde asker varsa önce kimlerin bineceği, kimlerin kalacağı sorulur.
      if (!this.boardingAsk()) this.board()
    } else this.land()
  },

  /** Binişte sorulacak bir şey var mı: ekip ya da kendi üssünde ekibe alınabilecek asker. */
  boardingAsk(this: Game) {
    if (!this.footPlanet || this.pos.distanceTo(this.parkedShip) > 18) return false
    const squad = this.units.some((u) => u.alive && u.squad)
    const c = this.colonyHere(this.footPlanet)
    const garrison = Boolean(c && this.mine(c) && this.garrisonUnits(c).length)
    if (!squad && !garrison) return false
    return this.openBoarding()
  },

  /** Üssün ekibe alınabilecek askerleri (işçiler hariç): yerde duranlar. */
  garrisonUnits(this: Game, c: Colony) {
    return this.units.filter((u) => u.alive && !u.squad && !u.invader && u.colonyId === c.planetId && u.faction === c.owner && (u.kind === 'settler' || isHero(u.kind) || u.kind === 'commander'))
  },

  /** Üssü terk et: herkes (sığdığı kadar) gemiye biner, sığmayanlar gezegende bekler; üs kalkar, gezegen boşalır. */
  abandonColony(this: Game) {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    if (!planet || !c || !this.mine(c)) return false
    if (planet.def.id === this.homePlanetId()) {
      this.toast('Ev üssün terk edilemez.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Önce gemine yürü, sonra üssü terk et.')
      return false
    }
    const garrison = this.garrisonUnits(c)
    for (const u of garrison) u.squad = true
    const everyone = this.bestCrew(this.units.filter((u) => u.alive && u.squad))
    this.boardPick = new Set(everyone.slice(0, this.crewCap()))
    // Yerde görünmeyen (henüz doğmamış) üs halkı da gelir.
    const unseen = Math.max(0, Math.floor(c.pop) - garrison.length)
    const hullOf = garrison.find((u) => u.kind === 'settler')?.hullMax ?? 30
    const name = planet.def.name
    // Önce üs kalkar (binmeyenler üsse değil, gezegende bekleyen ekibe yazılır), sonra herkes biner.
    this.detachColony(c)
    delete this.colonies[c.planetId]
    if (!this.board()) return false
    const room = Math.max(0, this.crewCap() - this.squad.length)
    const come = Math.min(room, unseen)
    for (let i = 0; i < come; i++) this.squad.push({ kind: 'settler', hull: hullOf, hullMax: hullOf })
    const left = unseen - come
    if (left > 0) {
      const dir = this.toLocal(vO1.copy(this.parkedShip).sub(planet.pos).normalize(), planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: Array.from({ length: left }, () => ({ kind: 'settler' as SettlerKind, hull: hullOf, hullMax: hullOf })) })
    }
    if (come) this.buildEscorts()
    this.feed('⚑', `${name} üssünü terk ettin; gezegen boşaldı.`, 'info')
    this.toast(`${name} terk edildi. ${this.squad.length} kişi gemide${left > 0 ? `, ${left} kişi yer yetmediği için gezegende bekliyor` : ''}.`)
    this.mirrorRun()
    return true
  },

  /** İnerken süren savaş askıya alınır: düşman gemileri yere inmez, yörüngede bekler; kalkınca yeniden saldırır. */
  stashSkirmish(this: Game, planet: Planet, up: Vector3): Pursuit | null {
    const left = this.enemies.filter((e) => e.alive)
    this.clearShots()
    if (!this.enemies.length) return null
    const small = left.length > 0 && left.every((e) => e.small)
    const threat = Math.max(0, ...left.map((e) => e.threat))
    const fac = this.combatFaction
    const crewKnown = this.combatCrew
    this.clearCombat()
    this.skirmish = false
    if (!left.length) return null
    // Gerçek bir ırk filosu (eğitim/izci/Gariban değil) peşindeyse yörüngede beklemez: bölünür, bir kısmı
    // havadan saldırır, kalanı iner ve mürettebatını indirir (bkz. followDown).
    if (fac && this.hostileToPlayer(fac) && !small && !this.garibanFight && !this.scoutFight && !left.some((e) => e.drone || e.human)) {
      const crew = crewKnown ?? left.reduce((n, e) => n + this.shipCrew(e.giant), 0)
      return { faction: fac, n: left.length, crew, threat }
    }
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 160)
    const fleet = this.spawnFleet(left.length, threat, at, 'search')
    fleet.small = small
    fleet.lastKnown.copy(at)
    fleet.searchLeft = 45
    fleet.around = planet
    fleet.offset = at.clone().sub(planet.pos)
    fleet.stashed = true
    fleet.funded = true
    if (fac) fleet.faction = fac
    if (crewKnown != null) fleet.crew = crewKnown
    // Yarıda kalan çatışma sürer: yeniden diyalog açılmaz.
    fleet.talked = true
    if (small) this.homePatrols++
    return null
  },

  shipCrew(this: Game, giant = false) {
    return giant ? 6 : 3
  },

  /** Yere inişte: savaş filosu + yakında seni avlayan filolar bölünür. */
  followDown(this: Game, planet: Planet, fromFight: Pursuit | null) {
    const list: Pursuit[] = []
    if (fromFight) list.push(fromFight)
    for (const f of [...this.fleets]) {
      if (f.state !== 'hunt' || !f.faction || f.small || f.bomber || f.drone || f.gariban || f.scout || f.stashed) continue
      if (!this.hostileToPlayer(f.faction)) continue
      if (f.pos.distanceTo(planet.pos) > planet.def.radius + 520) continue
      if (f.sortie) this.releaseSortie(f)
      list.push({ faction: f.faction, n: f.count, crew: f.crew ?? f.count * this.shipCrew(), threat: f.threat })
      this.removeFleet(f)
    }
    if (!list.length) return
    const R = planet.def.radius
    const me = this.pos.clone().sub(planet.pos).normalize()
    for (const g of list) {
      const landers = g.n <= 1 ? 1 : Math.ceil(g.n / 2)
      const air = g.n - landers
      // Mürettebat gemilere paylaştırılır; inenler kendi paylarını indirir, havadakiler gemide kalır.
      const per = g.crew / g.n
      let landCrew = Math.round(per * landers)
      const airCrew = Math.max(0, g.crew - landCrew)
      for (let i = 0; i < landers; i++) {
        const crew = i === landers - 1 ? landCrew : Math.round(per)
        landCrew -= crew
        const root = this.raceShipVisual(g.faction).root
        root.scale.setScalar(1.8)
        this.mapRoot.add(root)
        const d = this.offsetDir(me, Math.random() * Math.PI * 2, 24 + Math.random() * 10 + i * 6, R, new Vector3())
        this.parties.push({ id: ++this.partySeq, planetId: planet.def.id, universe: this.universeId, faction: g.faction, root, ldir: this.toLocal(d, planet, new Vector3()), t: 0, phase: 'down', crew, live: crew, threat: g.threat })
      }
      if (air > 0) {
        const up = me
        const ships = this.strafe && this.strafe.planet === planet ? this.strafe.ships : []
        for (let i = 0; i < air; i++) {
          const root = this.raceShipVisual(g.faction).root
          root.scale.setScalar(1.6)
          root.position.copy(this.pos).addScaledVector(up, 140 + i * 12)
          this.mapRoot.add(root)
          ships.push({ root, ang: Math.random() * Math.PI * 2, dive: 0, fireT: 2.5 + i * 1.4, fired: 0 })
        }
        if (!this.strafe || this.strafe.planet !== planet) {
          this.clearStrafe()
          this.strafe = { ships, owner: g.faction, planet, pursuit: true, crew: airCrew }
        } else this.strafe.crew = (this.strafe.crew ?? 0) + airCrew
      }
      const total = Math.round(per * landers)
      this.toast(`${factionName(g.faction)} peşini bırakmadı: ${landers} gemi yanına iniyor (${total} asker)${air ? `, ${air} gemi havadan saldırıyor` : ''}!`)
      this.feed('⬇', `${factionName(g.faction)}: ${landers} gemi ${planet.def.name}'a indi${air ? `, ${air} gemi havada` : ''}`, 'bad')
    }
    this.audio.warning()
  },

  updateParties(this: Game, dt: number) {
    // Kalkıp giden gemiler: yükselir, sonra (varsa) filoya dönüşür.
    for (const l of [...this.lifts]) {
      l.t += dt
      const d = this.worldDir(l.ldir, l.planet, vO5)
      const h = 2 + l.t * l.t * 26
      l.root.position.copy(l.planet.pos).addScaledVector(d, l.planet.def.radius + h)
      l.root.up.copy(d)
      l.root.lookAt(vO4.copy(l.root.position).addScaledVector(d, 10))
      if (l.t > 3.2) {
        this.lifts.splice(this.lifts.indexOf(l), 1)
        l.root.removeFromParent()
        this.disposeMats(l.root)
        l.then?.()
      }
    }
    for (const p of [...this.parties]) {
      const planet = this.planets.find((q) => q.def.id === p.planetId)
      if (!planet || p.universe !== this.universeId) {
        this.dropParty(p)
        continue
      }
      const onFoot = this.layer === 'foot' && this.footPlanet === planet
      p.t += dt
      const d = this.worldDir(p.ldir, planet, vO5)
      const R = planet.def.radius
      if (p.phase === 'down') {
        const h = p.t < 3 ? 150 * (1 - p.t / 3) ** 2 + 1.6 : 1.6
        p.root.position.copy(planet.pos).addScaledVector(d, R + h)
        if (p.t >= 3) {
          p.phase = 'parked'
          if (onFoot) this.unloadParty(p, planet)
        }
      } else p.root.position.copy(planet.pos).addScaledVector(d, R + 1.6)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      p.root.up.copy(d)
      p.root.lookAt(vO4.copy(p.root.position).add(vO6))
      if (p.phase === 'parked' && onFoot && !p.empty) {
        p.live = this.units.filter((u) => u.alive && u.chaser === p.id).length
        // Mürettebatın hepsi öldüyse sahipsiz gemi infilak eder (enkazından biraz maden kalır).
        if (!p.live) {
          p.empty = true
          vO2.copy(p.root.position)
          this.fx.explosion(vO2, 0xff8a3a, 1.8, d.clone())
          this.sparks.burst(vO2, 0xffb15a, 14, 10, 1.2, d)
          this.trauma = Math.min(0.6, this.trauma + 0.15)
          this.addRes({ ore: 3 })
          this.toast(`${factionName(p.faction)} çıkarma ekibi yok edildi: sahipsiz gemileri infilak etti (+3 maden).`)
          this.dropParty(p)
          continue
        }
      }
      // Sen kalktıysan (ya da yerden düştüysen): sağ kalanlar gemiye biner, gemi kalkar ve peşine düşer.
      if (!onFoot && p.phase !== 'down') this.partyLift(p, planet)
      else if (!onFoot && p.phase === 'down' && p.t > 0.5) this.partyLift(p, planet)
    }
  },

  /** Gemi yere değince mürettebatı iner: gemideki kişi sayısı kadar (koşucu, tükürgen, iri karışık). */
  unloadParty(this: Game, p: Party, planet: Planet) {
    const R = planet.def.radius
    const d = this.worldDir(p.ldir, planet, new Vector3())
    const m = this.tierMul(p.faction)
    for (let i = 0; i < p.crew; i++) {
      const kind: InvaderKind = i % 4 === 3 ? 'brute' : i % 3 === 2 ? 'spitter' : 'runner'
      const at = this.offsetDir(d, (i / Math.max(1, p.crew)) * Math.PI * 2, 2 + Math.random() * 2, R, new Vector3())
      const u = this.makeUnit(kind, p.faction, true, null, planet, at)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      u.chaser = p.id
      u.hunter = true
      this.surfacePos(at, planet, 1.2, vO2)
      this.sparks.burst(vO2, u.spec.color, 6, 6, 1, at)
    }
    p.live = p.crew
    // Pilot de iner: sürücü koltuğu boş kalır; geri binince dolar ve öyle kalkar.
    this.setPilotShown(p.root, false)
    if (p.crew) this.toast(`${factionName(p.faction)} gemisi indi: ${p.crew} asker sana koşuyor!`)
  },

  /** Kalkışta (board öncesi çağrılır): yerdeki mürettebat sayılır, kaldırılır ve gemilerine biner. */
  partiesBoard(this: Game) {
    const planet = this.footPlanet
    if (!planet) return
    let back = 0
    for (const p of this.parties) {
      if (p.planetId !== planet.def.id) continue
      if (p.phase === 'parked') {
        p.live = this.units.filter((u) => u.alive && u.chaser === p.id).length
        back += p.live
      }
    }
    // Uzaktan gelen düşmüş yaralılar da kaybolmaz: düştükleri yere geri kaydedilir.
    for (const u of this.units) {
      if (!u.alive || !u.fallen) continue
      this.fallen.push({ planetId: planet.def.id, universe: this.universeId, dir: this.toLocal(u.dir, planet, new Vector3()), faction: u.faction, n: 1 })
    }
    if (back) this.toast(`Kalkıyorsun: ${back} düşman askeri gemilerine koşup biniyor — peşine düşecekler!`)
  },

  partyLift(this: Game, p: Party, planet: Planet) {
    this.parties.splice(this.parties.indexOf(p), 1)
    const live = p.phase === 'down' ? p.crew : p.live
    if (!live) {
      // Boş gemi: kimse kaldıramaz, gezegende kalır gibi görünür; biz sahneden kaldırırız.
      p.root.removeFromParent()
      this.disposeMats(p.root)
      return
    }
    const root = p.root
    // Mürettebat geri bindi: koltuk dolar, gemi öyle kalkar.
    this.setPilotShown(root, true)
    const ldir = p.ldir.clone()
    const fac = p.faction
    const threat = p.threat
    this.lifts.push({
      root,
      planet,
      ldir,
      t: -1.2, // 1,2 sn biniş beklemesi
      then: () => {
        if (!this.hostileToPlayer(fac)) return
        const at = root.position.clone()
        const f = this.spawnFleet(1, threat, at, 'hunt')
        f.faction = fac
        f.talked = true
        f.crew = live
        f.funded = true
        f.lastKnown.copy(this.pos)
      },
    })
  },

  /** Geminin sürücü koltuğundaki pilotu göster/gizle (koltuk ve ön cam kalır). */
  setPilotShown(this: Game, root: { getObjectByName: (n: string) => { visible: boolean } | undefined }, on: boolean) {
    const lod = root.getObjectByName('pilot-lod')
    if (lod) lod.visible = on
  },

  dropParty(this: Game, p: Party) {
    const i = this.parties.indexOf(p)
    if (i >= 0) this.parties.splice(i, 1)
    p.root.removeFromParent()
    this.disposeMats(p.root)
  },

  clearParties(this: Game) {
    for (const p of [...this.parties]) this.dropParty(p)
    for (const l of this.lifts) {
      l.root.removeFromParent()
      this.disposeMats(l.root)
    }
    this.lifts = []
  },

  /** Filoların kovaladığı nokta: yayayken yüzey değil, oyuncunun üstündeki yörünge. */
  fleetAim(this: Game) {
    if (this.layer === 'foot' && this.footPlanet) {
      const center = this.footPlanet.pos
      return this.fleetAimPos.copy(this.pos).sub(center).setLength(this.footPlanet.def.radius + 160).add(center)
    }
    return this.pos
  },

  land(this: Game, toBase = false) {
    if (this.cine) this.endCine()
    const planet = this.nearestLandable()
    if (planet && this.baseLandId === planet.def.id) {
      toBase = true
      this.baseLandId = null
    }
    if (!planet || this.mode !== 'map') {
      this.toast(this.mode === 'map' ? this.landMiss() : 'İnecek kadar yakın gezegen yok.')
      return false
    }
    vA.copy(this.pos).sub(planet.pos).normalize()
    // Üssü olan gezegende iniş noktası üssün yanı: kendi üssünde 18 birim, düşman üssünde 45 birim ötesi.
    const landC = this.colonies[planet.def.id]
    if (landC && landC.universe === this.universeId) {
      const R = planet.def.radius
      const core = this.worldDir(landC.dir, planet, vD)
      const own = this.mine(landC)
      const gap = this.arc(core, vA, R)
      if (own && (toBase || gap < 150) && gap > 18) {
        vE.copy(vA)
        vA.copy(core)
        this.slideToward(vA, vE, 18, R)
      } else if (!own && gap > 45 && gap < 150) {
        // Yakındaki düşman üssü: baskın için 45 birim ötesine in (ekip hemen hücum edebilsin).
        vE.copy(vA)
        vA.copy(core)
        this.slideToward(vA, vE, 45, R)
      } else if (!own && gap < 45) {
        if (gap < 0.5) this.offsetDir(core, 0.6, 45, R, vA)
        else this.slideAway(vA, core, 45 - gap, R)
      } else if (gap < 14) {
        // Tam çekirdeğin üstüne inme: yanına (meydanın kenarına) in.
        if (gap < 0.5) this.offsetDir(core, 0.6, 14, R, vA)
        else this.slideAway(vA, core, 14 - gap, R)
      }
    }
    vB.crossVectors(WORLD_UP, vA)
    if (vB.lengthSq() < 1e-4) vB.set(1, 0, 0)
    vB.normalize()
    vC.crossVectors(vA, vB).normalize()
    // Gemi yere yatık park eder: gövdesi yüzeye değer, burnu yüzeye paralel (dik durup havada asılı kalmaz).
    vD.copy(vA).multiplyScalar(planet.def.radius).addScaledVector(vC, 7).normalize()
    this.parkedShip.copy(planet.pos).addScaledVector(vD, planet.def.radius + 0.75)
    this.parkOffset.copy(this.parkedShip).sub(planet.pos)
    this.footCenter.copy(planet.pos)
    this.visual.root.position.copy(this.parkedShip)
    const pursuit = this.stashSkirmish(planet, vA)
    vE.copy(vB).addScaledVector(vD, -vB.dot(vD)).normalize() // burun yönü (teğet)
    vF.crossVectors(vD, vE.clone().negate()).normalize() // sağ = yukarı × arka
    basis.makeBasis(vF, vD, vE.clone().negate())
    this.visual.root.quaternion.setFromRotationMatrix(basis)
    quatFromForward(this.quat, vA)
    this.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius + 1.08)
    this.vel.set(0, 0, 0)
    this.footAlt = 1.08
    this.footVel = 0
    this.footSpeed = 0
    this.grounded = true
    this.footForward.copy(vB)
    this.footView.copy(vB)
    this.orbitYaw = 0
    this.orbitPitch = 0
    this.layer = 'foot'
    // Her inişte kendi üssünde bir kez kurtarılma hakkın var.
    this.baseRescue = true
    this.footPlanet = planet
    this.spawnLocals(planet)
    if (!this.garibanSeen && this.locals.some((l) => l.alive && !l.friendly && nativeLook(planet.def).id === 'gariban')) {
      this.garibanSeen = true
      if (this.testBrief) window.setTimeout(() => this.showStory('Katalog · Garibanlar', GARIBAN_CATALOG, 'Anladım', 'gariban'), 400)
    } else {
      // Başka bir ırkın gezegenine ilk inişte o ırkın kataloğu (okurken dünya bekler).
      this.meetRace(this.colonies[planet.def.id]?.owner, `${planet.def.name}: onların gezegenine indin.`)
    }
    this.snapCamera = true
    if (planet.def.home && this.isHome()) {
      this.hp = this.hpMax
      this.shield = this.shieldMax
      this.powerT = 18
      this.toast(`${planet.def.name}. Evindesin — iyileştin, kısa süre daha sertsin.`)
    } else if (this.allyRest(planet)) {
      // Dost ırkın üssüne indin: onarıldın (toast allyRest'te).
    } else if (planet.def.lore) this.toast(planet.def.lore)
    else this.toast(planet.def.kind === 'small' ? `${planet.def.name}. Hafif — zıplama yükselir, havada süzülürsün.` : `${planet.def.name}. Ağır — adım yavaş, zıplama alçak.`)
    // Gemideyken başka bir üssün askerleri canlıysa önce yerlerine kaydedilir.
    // Düşman üssü olmayan gezegende gemiden gördüğün ekibin kaydedilir; aşağıda olduğu yerlerden sana katılır.
    const foeBase = this.colonyHere(planet)
    if (this.shipGround && (this.shipGround !== planet.def.id || !foeBase || this.mine(foeBase))) this.stashGround()
    if (this.colonyHere(planet)) this.onLandColony(planet)
    else this.clearGround()
    this.disembark(planet)
    this.rescueStranded(planet)
    this.spawnFallen(planet)
    this.landingResponse(planet)
    // Yerliler inişini duyar: oba nerede olursa olsun sana doğru yola çıkar (görünmez kalıp üssü kilitlemezler).
    for (const l of this.locals) if (l.alive) l.alertT = Math.max(l.alertT ?? 0, 90)
    this.followDown(planet, pursuit)
    // Önceden inmiş ve hâlâ yerde bekleyen gemiler: mürettebatı yeniden iner.
    for (const p of this.parties) if (p.planetId === planet.def.id && p.phase === 'parked' && !p.empty) this.unloadParty(p, planet)
    this.discover(planet)
    this.mirrorRun()
    return true
  },

  /** Düşman gezegenine iniş: sessiz (V) ve görünmez gelmediysen üs inişini fark eder, bir karşılama ekibi
   *  yollar (yanına doğru koşar); çekirdeğin başında da canı yüksek iri nöbetçiler kalır. */
  landingResponse(this: Game, planet: Planet) {
    const c = this.colonyHere(planet)
    if (!c || this.mine(c) || !this.hostileToPlayer(c.owner)) return
    const sneaky = this.silent && this.vis < 25
    const R = planet.def.radius
    const coreDir = this.worldDir(c.dir, planet, new Vector3())
    const playerDir = this.pos.clone().sub(planet.pos).normalize()
    // Çekirdek nöbetçileri: 2 iri (tank) — yoksa ekle.
    const guards = this.units.filter((u) => u.alive && u.colonyId === c.planetId && u.guard).length
    for (let i = guards; i < 2; i++) {
      const dir = this.offsetDir(coreDir, i * Math.PI + 0.6, 4.5, R, new Vector3())
      const u = this.makeUnit('guard', c.owner, false, c, planet, dir)
      u.hullMax *= 2.2 * this.tierMul(c.owner)
      u.hull = u.hullMax
      u.guard = true
    }
    if (sneaky) {
      this.toast('Sessiz indin: üs seni fark etmedi (şimdilik).')
      return
    }
    const n = Math.min(8, 2 + c.level + (planet.def.home ? 2 : 0))
    for (let i = 0; i < n; i++) {
      // Karşılama ekibi çekirdek ile senin aranda, sana yakın belirir ve üstüne yürür.
      const mix = vO1.copy(playerDir).lerp(coreDir, 0.35).normalize()
      const dir = this.offsetDir(mix, Math.random() * Math.PI * 2, 10 + Math.random() * 6, R, new Vector3())
      const u = this.makeUnit(i % 3 === 2 ? 'archer' : 'settler', c.owner, false, c, planet, dir)
      u.hunter = true
    }
    this.raidAlarm(`${factionName(c.owner)} inişini fark etti: ${n} kişilik karşılama ekibi geliyor!`)
  },

  board(this: Game) {
    if (this.cine) this.endCine()
    if (!this.footPlanet || this.mode !== 'map') return false
    if (!this.shipReady()) {
      this.toast('Gemin henüz hazır değil: önce evindeki görevleri bitir.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Yürüyerek dön.')
      return false
    }
    vA.copy(this.parkedShip).sub(this.footPlanet.pos).normalize()
    this.partiesBoard()
    const all = this.units.filter((u) => u.alive && u.squad)
    // Biniş: seçim yapıldıysa onlar, yoksa en iyiler (gemi kapasitesi kadar). Kalanlar garnizon olur.
    const picked = this.boardPick ? all.filter((u) => this.boardPick?.has(u)) : this.bestCrew(all).slice(0, this.crewCap())
    this.boardPick = null
    const crew = picked.slice(0, this.crewCap())
    let stay = all.filter((u) => !crew.includes(u))
    // Düşman üssünün gezegeninde binmeyen ekip yerde savaşmayı sürdürür: sen gemiden hava desteği verirsin.
    const foeHere = this.colonyHere(this.footPlanet)
    if (stay.length && foeHere && !this.mine(foeHere) && this.hostileToPlayer(foeHere.owner)) {
      for (const u of stay) {
        u.assault = true
        u.invader = true
        u.colonyId = foeHere.planetId
      }
      this.toast(`${stay.length} kişilik ekibin ${foeHere.planetName}'da saldırıyı sürdürüyor. Gemiden taretleri vur; inince yanlarına katılırsın.`)
      stay = []
    }
    if (stay.length) this.leaveGarrison(stay, this.footPlanet)
    this.squad = crew.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }))
    for (const u of stay) u.alive = false
    this.onBoardColony()
    // Yerliler gezegende kalır (kalıcı); yalnız havadaki taşlar temizlenir.
    this.clearStones()
    this.pos.copy(this.parkedShip).addScaledVector(vA, 8)
    this.vel.copy(vA).multiplyScalar(12)
    quatFromForward(this.quat, vA)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.layer = 'ship'
    this.strafeToFleet()
    // Yörüngede bekleyen filo kalkışını görür ve yeniden saldırır.
    for (const fleet of this.fleets) {
      if (!fleet.stashed) continue
      fleet.stashed = false
      fleet.around = undefined
      fleet.state = 'hunt'
      fleet.lastKnown.copy(this.pos)
    }
    this.footPlanet = null
    this.walker.visible = false
    this.snapCamera = true
    this.buildEscorts()
    this.toast(this.squad.length ? `Kalktın. Ekibin (${this.squad.length}) eşlik gemilerinde.` : 'Kalktın.')
    if (!this.tipFly && this.save.settings.guide) {
      this.tipFly = true
      window.setTimeout(() => this.toast('İpucu: Q / E gemiyi sola / sağa yatırır · Shift hızlandırır · R kaçınma taklası · B tam kapasite uçuş (20 sn arayla).'), 2600)
    }
    this.mirrorRun()
    return true
  },

  /** Gemi + eşlik gemilerinin taşıyabileceği ekip (gövde geliştirmesiyle artar). */
  crewCap(this: Game) {
    // Gemin ve eşlik/nakliye gemilerin: gövde geliştirmesi her kademede 5 kişilik yer açar (en çok 32).
    return 12 + (this.up.hull - 1) * 5
  },

  /** En iyiler: komutan, sonra ana karakterler, sonra canı yüksek olanlar. */
  bestCrew(this: Game, list: Unit[]) {
    const rank = (u: Unit) => (u.kind === 'commander' ? 3 : isHero(u.kind) ? 2 : 1) * 1000 + u.hull
    return list.slice().sort((a, b) => rank(b) - rank(a))
  },

  /** Binmeyenler: kendi üssündeysen o üssün halkına katılır; değilse olduğu yerde garnizon kurar (sonra gelip alırsın). */
  leaveGarrison(this: Game, stay: Unit[], planet: Planet) {
    const c = this.colonyHere(planet)
    if (c && this.mine(c)) {
      // Üs tavanı kadarı garnizona girer; sığmayan kimse silinmez: üssün yanında kamp kurup seni bekler.
      const room = Math.max(0, Math.floor(this.capOf(c) - c.pop))
      const inBase = stay.slice(0, room)
      const camp = stay.slice(room)
      c.pop += inBase.length
      if (inBase.some((u) => isHero(u.kind))) c.trained = Math.min(trainCap(c.level), (c.trained ?? 0) + inBase.filter((u) => isHero(u.kind)).length)
      if (camp.length) {
        const dir = this.toLocal(vO1.copy(this.pos).sub(planet.pos).normalize(), planet, new Vector3())
        this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: camp.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax })) })
        this.toast(`${inBase.length} kişi garnizona girdi; üs dolu, ${camp.length} kişi ${planet.def.name}'da kampta bekliyor (üssü geliştir ya da gelip al).`)
      } else if (inBase.length) this.toast(`${inBase.length} kişi ${planet.def.name} garnizonunda kaldı.`)
      return
    }
    const dir = this.toLocal(vO1.copy(this.pos).sub(planet.pos).normalize(), planet, new Vector3())
    this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: stay.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax })) })
    this.toast(`${stay.length} kişi ${planet.def.name}'da bekliyor; inince yeniden katılırlar.`)
  },

  /** Biniş seçimi ekranı (Shift+L / dokunmatikte uzun "Bin" yerine Emir panelinden). */
  openBoarding(this: Game) {
    if (!this.footPlanet || this.mode !== 'map') return false
    if (!this.shipReady()) {
      this.toast('Gemin henüz hazır değil: önce evindeki görevleri bitir.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Yürüyerek dön.')
      return false
    }
    const here = this.colonyHere(this.footPlanet)
    const own = Boolean(here && this.mine(here))
    const squadNow = this.bestCrew(this.units.filter((u) => u.alive && u.squad))
    const garrison = here && own ? this.bestCrew(this.garrisonUnits(here)) : []
    const all = [...squadNow, ...garrison]
    if (!all.length) return this.board()
    const pick = new Set(squadNow.slice(0, this.crewCap()))
    const box = must<HTMLElement>('board-list')
    const planetName = this.footPlanet.def.name
    // Kendi üssünden kalkarken: üste kalacak kişi üs tavanını aşıyorsa fazlası seninle binmek zorunda.
    const overBase = () => {
      if (!here || !own) return 0
      const pickedG = garrison.filter((u) => pick.has(u)).length
      const leftS = squadNow.filter((u) => !pick.has(u)).length
      return Math.ceil(here.pop - pickedG + leftS - this.capOf(here))
    }
    const forceOverflow = () => {
      let over = overBase()
      const pool = [...squadNow.slice().reverse(), ...garrison.slice().reverse()]
      for (const u of pool) {
        if (over <= 0 || pick.size >= this.crewCap()) break
        if (pick.has(u)) continue
        pick.add(u)
        over--
      }
      return over
    }
    const paint = () => {
      box.innerHTML = ''
      for (const u of all) {
        const l = document.createElement('label')
        if (u.kind === 'commander') l.className = 'cmd'
        const cb = document.createElement('input')
        cb.type = 'checkbox'
        cb.checked = pick.has(u)
        cb.addEventListener('change', () => {
          if (cb.checked) pick.add(u)
          else pick.delete(u)
          paint()
        })
        const name = document.createElement('b')
        name.textContent = `${this.unitLabel(u)}${u.squad ? '' : ' · garnizon'}`
        const hp = document.createElement('span')
        hp.textContent = `${Math.round(u.hull)}/${u.hullMax}`
        l.append(cb, name, hp)
        box.append(l)
      }
      const esc = Math.min(6, Math.ceil(Math.max(0, pick.size - SHIP_CREW) / ESCORT_CREW))
      this.domSet('board-cap', `Gemiye binecek: ${pick.size}/${this.crewCap()} kişi · gemin ${SHIP_CREW} kişi taşır, fazlası ${esc ? `${esc} eşlik gemisine` : 'eşlik gemilerine'} biner (her biri ${ESCORT_CREW}; gövde geliştirmesi kapasiteyi artırır)`)
      this.domSet('board-landed', `${planetName}: seninle ${this.landedCrew} kişi indi · ekipte şimdi ${squadNow.length} kişi${own ? ` · üssün garnizonunda ${garrison.length} asker` : ''}`)
      const stay = all.length - pick.size
      const stayG = garrison.filter((u) => !pick.has(u)).length + squadNow.filter((u) => !pick.has(u)).length
      let left: string
      if (own) {
        left = stayG > 0 ? `Üste ${stayG} kişi kalır: sen yokken üssü savunur (taretlerle birlikte).` : '⚠ Üste kimse kalmıyor: yalnız taretler savunur, baskında kolayca düşer.'
      } else left = stay > 0 ? `Binmeyen ${stay} kişi burada bekler; yeniden inince sana katılır.` : 'Herkes biniyor; gezegende kimse kalmıyor.'
      const over = overBase()
      if (over > 0) left = `⚠ Üs ${here ? this.capOf(here) : 0} kişi alır: ${over} kişi fazla. Bin ve kalk dersen fazlası seninle zorunlu biner (sığmayan üssün yanında kampta bekler); ya da önce üssü geliştir.`
      this.domSet('board-left', left)
      must<HTMLElement>('board-left').classList.toggle('warn', over > 0)
      must<HTMLButtonElement>('board-go').disabled = pick.size > this.crewCap()
      const ab = must<HTMLButtonElement>('board-abandon')
      ab.classList.toggle('hidden', !own || this.footPlanet?.def.id === this.homePlanetId())
    }
    must<HTMLButtonElement>('board-best').onclick = () => {
      pick.clear()
      for (const u of all.slice(0, this.crewCap())) pick.add(u)
      paint()
    }
    must<HTMLButtonElement>('board-all').onclick = () => {
      // Herkes kalsın: kimseyi almadan hemen tek başına kalk (ekip üste/burada kalır). Üs doluysa fazlası biner.
      pick.clear()
      if (overBase() > 0) {
        forceOverflow()
        this.toast(`Üs dolu: ${pick.size} kişi seninle zorunlu biniyor.`)
      }
      must<HTMLButtonElement>('board-go').click()
    }
    must<HTMLButtonElement>('board-abandon').onclick = () => {
      must<HTMLElement>('boarding').classList.add('hidden')
      this.abandonColony()
    }
    must<HTMLButtonElement>('board-go').onclick = () => {
      must<HTMLElement>('boarding').classList.add('hidden')
      if (overBase() > 0) {
        const n0 = pick.size
        forceOverflow()
        if (pick.size > n0) this.toast(`Üs dolu: ${pick.size - n0} kişi daha seninle zorunlu biniyor.`)
      }
      // Seçilen garnizon askerleri ekibe katılır (üssün nüfusundan düşer).
      for (const u of garrison) {
        if (!pick.has(u) || !here) continue
        u.squad = true
        here.pop = Math.max(0, here.pop - 1)
        if (isHero(u.kind)) here.trained = Math.max(0, (here.trained ?? 0) - 1)
      }
      this.boardPick = new Set(pick)
      this.board()
    }
    must<HTMLButtonElement>('board-x').onclick = () => must<HTMLElement>('boarding').classList.add('hidden')
    paint()
    this.input.exitLock()
    must<HTMLElement>('boarding').classList.remove('hidden')
    return true
  },

  /** İnişte: o gezegenin kalıcı yerlileri odaklanır (yeniden doğmazlar, oldukları yerden devam ederler). */
  spawnLocals(this: Game, planet: Planet) {
    this.setFocus(planet)
  },

  wingOf(this: Game, c: Colony) {
    const max = Math.min(3, Math.max(0, c.level) + (c.turrets.some((t) => t.alive && t.kind === 'hava') ? 1 : 0))
    const w = this.wingLeft.get(c.planetId)
    if (!w) return max
    if (this.clockT - w.t > 120) {
      this.wingLeft.delete(c.planetId)
      return max
    }
    return Math.min(max, w.n)
  },

  clearStrafe(this: Game) {
    if (!this.strafe) return
    for (const sh of this.strafe.ships) {
      sh.root.removeFromParent()
      this.disposeMats(sh.root)
    }
    this.strafe = null
  },

  /** Kalkışta: havadaki savunma gemileri uzayda seni kovalayan bir filoya dönüşür. */
  strafeToFleet(this: Game) {
    const s = this.strafe
    if (!s) return
    const n = s.ships.length
    const at = s.ships[0]?.root.position.clone()
    this.clearStrafe()
    if (!n || !at) return
    this.spawnFleet(n, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.faction = s.owner
      f.talked = true
      f.lastKnown.copy(at)
      if (s.crew !== undefined) f.crew = s.crew
    }
  },

  updateStrafe(this: Game, dt: number) {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    if (this.strafe) {
      const s = this.strafe
      // Gezegenden ayrıldıysan ya da üs düştüyse / barış olduysa kanat dağılır.
      if (s.pursuit) {
        // Peşindeki filonun havadaki gemileri: sen nereye gidersen (kalkarsan uzayda) peşinde.
        if (s.planet !== planet) return this.strafeToFleet()
        if (!this.hostileToPlayer(s.owner)) return this.clearStrafe()
      } else if (s.planet !== planet || !c || this.mine(c) || !this.hostileToPlayer(c.owner)) return this.clearStrafe()
      const up = vO1.copy(this.pos).sub(s.planet.pos).normalize()
      vO4.set(0.3, 1, 0.2).cross(up).normalize()
      vO5.crossVectors(up, vO4)
      for (const sh of s.ships) {
        sh.ang += dt * 0.55
        sh.fireT -= dt
        // Dönüş: tepende 34 birim yarıçapta; dalış: 2,4 sn'de yanına iner, tarar ve yükselir.
        if (sh.dive <= 0 && sh.fireT <= 0) {
          sh.dive = 2.4
          sh.fired = 0
        }
        let k = 0
        if (sh.dive > 0) {
          sh.dive -= dt
          k = Math.sin(clamp(1 - sh.dive / 2.4, 0, 1) * Math.PI)
          if (sh.dive <= 0) sh.fireT = 3.5 + Math.random() * 3
        }
        const rad = 34 * (1 - 0.55 * k)
        const alt = 26 - 16 * k
        vO2.copy(this.pos).addScaledVector(up, alt).addScaledVector(vO4, Math.cos(sh.ang) * rad).addScaledVector(vO5, Math.sin(sh.ang) * rad)
        vO3.copy(vO4).multiplyScalar(-Math.sin(sh.ang)).addScaledVector(vO5, Math.cos(sh.ang)).normalize()
        sh.root.position.lerp(vO2, 1 - Math.exp(-3 * dt))
        sh.root.up.copy(up)
        sh.root.lookAt(vO6.copy(sh.root.position).sub(vO3))
        // Dalışın dibinde üç salvo: hedef senin yakının (koşarsan kaçabilirsin).
        const salvo = sh.dive > 0 ? Math.floor((1 - sh.dive / 2.4) * 10) : 0
        if (salvo >= 4 && salvo <= 6 && salvo > sh.fired) {
          // Her dalışta hedef seçer: sen ya da yakınındaki kara birliklerinden biri (ekibin de taranır).
          if (salvo === 4 || !sh.aim?.alive) {
            const crew = this.units.filter((u) => u.alive && u.squad && u.root.position.distanceTo(this.pos) < 70)
            sh.aim = crew.length && Math.random() < 0.55 ? crew[Math.floor(Math.random() * crew.length)] : null
          }
          sh.fired = salvo
          const aim = sh.aim?.alive ? sh.aim : null
          const at = aim ? aim.root.position : this.pos
          for (let i = 0; i < 3; i++) {
            vO2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(aim ? 5 : 7)
            vO2.addScaledVector(up, -vO2.dot(up))
            const hit = vO3.copy(at).add(vO2)
            this.tracers.fire(sh.root.position, hit, WAR[s.owner].color, 0.12, 0.14)
            this.fx.explosion(hit, 0xff8a3a, 0.7, up.clone())
            if (hit.distanceTo(this.pos) < 3.2) this.footHurt(4 * this.tierMul(s.owner))
            if (planet) {
              for (const u of this.units) {
                if (!u.alive || !u.squad || u.root.position.distanceTo(hit) > 3.4) continue
                this.hitUnit(u, 6 * this.tierMul(s.owner), up, planet, false, 'unit', `${factionName(s.owner)} gemisi`)
              }
            }
          }
          this.audio.laser(true)
        }
      }
      return
    }
    if (!planet || !c || this.mine(c) || !this.hostileToPlayer(c.owner) || this.mode !== 'map') return
    if (this.silent && this.vis < 25) return
    // Yakındaki devriye filoları (aynı ırk) da yardıma gelir.
    const helpers = this.fleets.filter((f) => f.faction === c.owner && !f.bomber && !f.gariban && !f.sortie && f.pos.distanceTo(planet.pos) < planet.def.radius + 420)
    const garrison = this.wingOf(c)
    if (!garrison && !helpers.length) return
    this.strafeT -= dt
    if (this.strafeT > 0) return
    this.strafeT = 30 + Math.random() * 15
    const fromHelp = Math.min(3, helpers.reduce((n, f) => n + f.count, 0))
    for (const f of helpers) this.removeFleet(f)
    const n = Math.min(4, garrison + fromHelp)
    this.wingLeft.set(c.planetId, { n: Math.max(0, garrison - n), t: this.clockT })
    const up = this.pos.clone().sub(planet.pos).normalize()
    const ships: { root: Group; ang: number; dive: number; fireT: number; fired: number }[] = []
    for (let i = 0; i < n; i++) {
      const root = this.raceShipVisual(c.owner).root
      root.scale.setScalar(1.6)
      // Üssün yanından (ya da yukarıdan, devriyeyse) havalanır.
      root.position.copy(this.pos).addScaledVector(up, i < garrison ? 4 : 160)
      this.mapRoot.add(root)
      ships.push({ root, ang: (i / n) * Math.PI * 2, dive: 0, fireT: 3 + i * 1.6, fired: 0 })
    }
    this.strafe = { ships, owner: c.owner, planet }
    const parts = [garrison ? `üssün ${Math.min(garrison, n)} savunma gemisi kalktı` : '', fromHelp ? `${fromHelp} devriye gemisi geliyor` : ''].filter(Boolean).join(', ')
    this.toast(`${factionName(c.owner)}: ${parts}! Dalışa geçtiklerinde koş, siper al ya da gemine binip havada kapış.`)
    this.audio.warning()
  },

  updateFoot(this: Game, dt: number) {
    this.updateStrafe(dt)
    const planet = this.footPlanet
    if (!planet) {
      this.layer = 'ship'
      return
    }
    // Gezegen yörüngede ilerler; yürüyen karakter ve park edilen gemi onunla birlikte gider.
    this.pos.add(vA.copy(planet.pos).sub(this.footCenter))
    this.footCenter.copy(planet.pos)
    this.parkedShip.copy(planet.pos).add(this.parkOffset)
    this.visual.root.position.copy(this.parkedShip)
    const trait = footTrait(this.originId)
    const center = planet.pos
    const radius = planet.def.radius
    vA.copy(this.pos).sub(center)
    if (vA.lengthSq() < 1) vA.set(0, 1, 0)
    vA.normalize()
    this.footForward.addScaledVector(vA, -this.footForward.dot(vA))
    if (this.footForward.lengthSq() < 1e-6) this.footForward.set(1, 0, 0)
    this.footForward.normalize()
    this.footView.addScaledVector(vA, -this.footView.dot(vA))
    if (this.footView.lengthSq() < 1e-6) this.footView.copy(this.footForward)
    this.footView.normalize()
    // Baygınken yerde yatarsın: yürüyemez, vuramazsın.
    const axes = this.axes()
    const wish = Math.min(1, Math.hypot(axes.f, axes.s))
    // Sürükleme / fare: yürürken bakış yönünü çevirir; dururken kamerayı karakterin çevresinde döndürür.
    const look = -this.input.mouseX * 0.0022 * this.save.settings.sens
    // Dikey bakış daha az hassas (yatayın yarısı); küçük titremeler ölü bölgede yutulur.
    const rawUp = this.input.mouseY * 0.0011 * this.save.settings.sens * (this.save.settings.invert ? -1 : 1)
    const lookUp = Math.abs(this.input.mouseY) < 1.5 ? 0 : rawUp
    const orbiting = wish <= 0.08 && (this.touchy() || this.orbitKey())
    if (!orbiting) {
      if (look) this.footView.applyAxisAngle(vA, look)
      // Yukarı/aşağı bakış: gökyüzündeki saldırıyı görebilmek için kamera yukarı dönebilir.
      if (lookUp) {
        this.lookPitchT = clamp(this.lookPitchT - lookUp, FOOT_PITCH0 - 0.35, FOOT_PITCH0 + 1.05)
        this.pitchIdle = 0
      } else this.pitchIdle += dt
      // Yürürken bir süre dikey hareket yoksa bakış yavaşça ufka döner (oynanışı bozmaz).
      if (wish > 0.08 && this.pitchIdle > 1.6) this.lookPitchT += (FOOT_PITCH0 - this.lookPitchT) * (1 - Math.exp(-1.2 * dt))
      // Gerçek eğim hedefe yumuşakça yaklaşır: kayma ve sarsıntı olmaz.
      this.lookPitch += (this.lookPitchT - this.lookPitch) * (1 - Math.exp(-7 * dt))
      // Yürümeye başlayınca yörünge kamerası yumuşakça arkaya döner.
      this.orbitYaw *= Math.exp(-5 * dt)
      this.orbitPitch *= Math.exp(-5 * dt)
    } else {
      this.orbitYaw += look
      this.orbitPitch = clamp(this.orbitPitch + lookUp, -0.35, 0.9)
    }
    // Kamera-göreli hareket: ileri = bakış yönü, sağ = ekranın sağı.
    vB.crossVectors(this.footView, vA).normalize()
    // Ağır gezegende de yürüyüş sürünmeye dönmesin (taban ×0,75); havadayken yatay hız biraz düşer.
    const cap = 9.5 * Math.max(0.75, planet.def.move) * trait.speed * (this.grounded ? 1 : 0.75)
    const rate = planet.def.kind === 'large' ? 2.2 : 9
    this.footSpeed += ((wish > 0.08 ? cap : 0) - this.footSpeed) * (1 - Math.exp(-rate * dt))
    if (wish > 0.08) {
      vC.copy(this.footView).multiplyScalar(axes.f).addScaledVector(vB, axes.s)
      if (vC.lengthSq() > 1e-6) {
        vC.normalize()
        // Karakter gittiği yöne döner (yumuşak).
        const turn = Math.atan2(vF.crossVectors(this.footForward, vC).dot(vA), this.footForward.dot(vC))
        const maxTurn = 11 * dt
        this.footForward.applyAxisAngle(vA, clamp(turn, -maxTurn, maxTurn))
        // Dokunmatikte yana basınca kamera yavaşça arkaya geçer (geniş daire çizer).
        if (this.touchy() && axes.f > -0.2) {
          const side = Math.atan2(vF.crossVectors(this.footView, vC).dot(vA), this.footView.dot(vC))
          this.footView.applyAxisAngle(vA, clamp(side, -1, 1) * 1.6 * dt * Math.abs(axes.s))
        }
        if (this.footSpeed > 0.12) {
          vD.crossVectors(vA, vC).normalize()
          const angle = (this.footSpeed * dt) / radius
          vE.copy(this.pos).sub(center).applyAxisAngle(vD, angle)
          this.footForward.applyAxisAngle(vD, angle)
          this.footView.applyAxisAngle(vD, angle)
          this.pos.copy(center).add(vE)
          this.pushOutOfFeatures(planet, radius)
        }
      }
    }
    const jumpEdge = this.input.pressed('Space') || (this.input.touchJump && !this.jumpWas)
    this.jumpWas = this.input.touchJump
    if (this.jumpBuf > 0) {
      this.footVel = Math.min(11, this.jumpBuf)
      this.jumpBuf = 0
      this.grounded = false
    } else if (this.grounded && jumpEdge) {
      // Zıplama yüksekliği sınırlı: alçak yerçekiminde bile 3 sn'den uzun havada kalınmaz.
      this.footVel = Math.min(11, planet.def.jump * trait.jump)
      this.grounded = false
    }
    if (!this.grounded) this.footVel -= footGravity(planet.def.gravity) * (this.footAlt > 1.22 ? Math.max(0.85, planet.def.glide) : 1) * dt
    this.footAlt += this.footVel * dt
    if (this.footAlt <= 1.08) {
      this.footAlt = 1.08
      this.footVel = 0
      this.grounded = true
    } else this.grounded = false
    vA.copy(this.pos).sub(center)
    if (vA.lengthSq() < 1e-6) vA.set(0, 1, 0)
    vA.normalize()
    this.pos.copy(center).addScaledVector(vA, radius + this.footAlt)
    this.poseWalker()
    this.updateLocals(dt)
    this.tryPunch()
    this.updateGround(dt)
    this.punchCd = Math.max(0, this.punchCd - dt)
    this.powerT = Math.max(0, this.powerT - dt)
    if (this.hitCd <= 0) this.shield = Math.min(this.shieldMax, this.shield + this.regenRate() * dt)
    this.footHeal(dt, trait.regen)
  },

  footHeal(this: Game, dt: number, regen: number) {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    const atBase = Boolean(planet && c && this.mine(c) && this.coreDistance(c, planet) <= this.coreReach(c) * 2.4)
    if (atBase) {
      if (this.hp < this.hpMax && this.healNote <= 0) {
        this.healNote = 12
        this.toast('Üssündesin: canın doluyor.')
      }
      this.hp = Math.min(this.hpMax, this.hp + 14 * dt)
    } else if (this.hitCd <= 0 && this.hp < this.hpMax * 0.6) this.hp = Math.min(this.hpMax * 0.6, this.hp + 1.5 * dt)
    if (regen > 0) this.hp = Math.min(this.hpMax, this.hp + regen * dt)
    this.healNote = Math.max(0, this.healNote - dt)
    // Gemi kendi üssünde park ederken tersane onu yavaşça onarır.
    if (planet && c && this.mine(c) && this.hull < this.hullMax) this.hull = Math.min(this.hullMax, this.hull + 2 * dt)
  },

  knockedOut(this: Game) {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    if (c && this.mine(c) && this.baseRescue) {
      this.baseRescue = false
      this.hp = Math.round(this.hpMax * 0.35)
      this.hurtV = 1
      const core = this.worldDir(c.dir, planet, new Vector3())
      const at = this.offsetDir(core, Math.random() * Math.PI * 2, this.coreReach(c) + 2, planet.def.radius, new Vector3())
      this.pos.copy(planet.pos).addScaledVector(at, planet.def.radius + this.footAlt)
      this.snapCamera = true
      this.toast('Ağır yaralandın! Halkın seni çekirdeğe taşıdı (bu inişte tek hak). Bir daha düşersen ölürsün.')
      this.feed('✚', 'Üssünde kurtarıldın (tek hak)', 'bad')
      return
    }
    this.hp = 0
    this.feed('✖', 'Yerde düştün', 'bad')
    this.lose('combat', c && this.mine(c) ? 'Üssünü son nefesine kadar savundun. Halkın bu kez seni kurtaramadı.' : 'Yerde, tek başına düştün. Gemin yörüngede sahipsiz kaldı.')
  },

  poseWalker(this: Game) {
    const planet = this.footPlanet
    if (!planet) return
    vA.copy(this.pos).sub(planet.pos).normalize()
    this.footForward.addScaledVector(vA, -this.footForward.dot(vA))
    if (this.footForward.lengthSq() < 1e-6) this.footForward.set(1, 0, 0)
    this.footForward.normalize()
    vB.crossVectors(vA, this.footForward).normalize()
    basis.makeBasis(vB, vA, this.footForward)
    this.quat.setFromRotationMatrix(basis)
    this.walker.position.copy(this.pos)
    this.walker.quaternion.copy(this.quat)
    this.walker.visible = true
    this.punchT = Math.max(0, this.punchT - 0.016)
    const jumping = !this.grounded
    this.stepRig(this.walkerRig, jumping ? 0 : this.footSpeed, jumping, this.punchT)
  },

  footCamera(this: Game, dt: number) {
    vA.copy(this.pos).sub(this.footPlanet ? this.footPlanet.pos : this.pos).normalize()
    vB.copy(this.footView)
    if (this.orbitYaw) vB.applyAxisAngle(vA, this.orbitYaw)
    // Dikey telefonda karakter ekranı kaplamasın: kamera biraz daha geride ve yukarıda.
    const narrow = this.camera.aspect < 1
    const up = Math.max(0, this.lookPitch - FOOT_PITCH0)
    // Yukarı bakarken kamera hafifçe alçalır ve yaklaşır (az): görüntü kaymaz, yalnız bakış döner.
    const back = (narrow ? 7.8 : 5.4) * (1 - this.orbitPitch * 0.25) * (1 - up * 0.1)
    const lift = Math.max(0.9, (narrow ? 3.1 : 2.4) + this.orbitPitch * 3.2 - up * 0.5)
    vC.copy(this.pos).addScaledVector(vA, lift).addScaledVector(vB, -back)
    const k = this.snapCamera ? 1 : 1 - Math.exp(-8 * dt)
    this.camera.position.lerp(vC, k)
    vD.subVectors(this.camera.position, this.pos)
    if (vD.dot(vB) > -1.2) this.camera.position.copy(this.pos).addScaledVector(vB, -back).addScaledVector(vA, lift)
    this.camera.up.copy(vA) // yüzeyde yukarı = gezegenin normali; gezegenin yanında kamera yan yatmaz
    vE.copy(this.pos).addScaledVector(vA, 1.15).addScaledVector(vB, 0.4)
    const tilt = this.lookPitch - FOOT_PITCH0
    if (Math.abs(tilt) > 0.005) {
      // Bakış eğimi: karakterin omzunun üstünden yukarı (gökyüzü) ya da aşağı; varsayılandan sürekli döner.
      vF.subVectors(vE, this.camera.position).normalize()
      vG.crossVectors(vF, vA).normalize()
      vF.applyAxisAngle(vG, tilt)
      vE.copy(this.camera.position).addScaledVector(vF, 8)
    }
    this.camera.lookAt(vE)
    this.snapCamera = false
    const target = 64
    this.camera.fov += (target - this.camera.fov) * (1 - Math.exp(-6 * dt))
    this.camera.updateProjectionMatrix()
  },

  agaTarget(this: Game, local: Local, planet: Planet, gap: number): Unit | 'player' | null {
    if (gap < 42 && this.layer === 'foot') return 'player'
    let best: Unit | null = null
    let bd = 34
    for (const u of this.units) {
      if (!u.alive) continue
      const d = this.arc(u.dir, local.home, planet.def.radius)
      if (d < bd) {
        bd = d
        best = u
      }
    }
    return best
  },

  stoneMesh(this: Game) {
    this.stoneGeo ??= new IcosahedronGeometry(0.32, 0)
    this.stoneMat ??= new MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.95, flatShading: true })
    const m = new Mesh(this.stoneGeo, this.stoneMat)
    m.userData.keep = true
    this.stoneGeo.userData.keep = true
    return m
  },

  throwStone(this: Game, local: Local, planet: Planet, target: Unit | 'player') {
    const from = local.root.position.clone().addScaledVector(local.home, 1.6)
    const to = target === 'player' ? this.pos.clone() : target.root.position.clone()
    const mesh = this.stoneMesh()
    mesh.position.copy(from)
    this.mapRoot.add(mesh)
    const dist = from.distanceTo(to)
    this.stones.push({ mesh, from, to, t: 0, dur: clamp(dist / 16, 0.45, 1.6), target, planet, arc: Math.min(6, 1.5 + dist * 0.18) })
    if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(this.earGain(local.root.position) * 1.4, 0.25, 1.3), 3)
    else this.audio.sample('aga-vurus', clamp(this.earGain(local.root.position) * 1.4, 0.25, 1.3))
  },

  /** Test kancası: odak gezegendeki Ağaların yüzeyden yüksekliği ve gemiyi görüp görmediği. */
  orbitAgaInfo(this: Game) {
    const planet = this.focusPlanet
    if (!planet) return []
    return this.locals.filter((l) => l.alive && l.boss).map((l) => ({ alt: l.root.position.distanceTo(planet.pos) - planet.def.radius - 1.05, see: this.pos.clone().sub(l.root.position).normalize().dot(l.home) }))
  },

  updateStones(this: Game, dt: number) {
    for (const s of this.stones) {
      s.t += dt / s.dur
      const k = Math.min(1, s.t)
      // Gemiye atılan taş geminin peşinden gider (yavaş, kaçılabilir).
      if (s.target === 'ship') s.to.lerp(this.pos, Math.min(1, dt * 1.2))
      s.mesh.position.copy(s.from).lerp(s.to, k)
      if (s.arc > 0 && s.planet) {
        vO3.copy(s.mesh.position).sub(s.planet.pos).normalize()
        s.mesh.position.addScaledVector(vO3, Math.sin(k * Math.PI) * s.arc)
      }
      s.mesh.rotation.x += dt * 9
      s.mesh.rotation.y += dt * 7
      if (k < 1) continue
      s.t = 2
      if (s.target === 'player') {
        if (this.layer === 'foot' && this.pos.distanceTo(s.to) < 2.6) this.footHurt(this.isHome() ? 2 : 4)
      } else if (s.target === 'ship') {
        if (this.layer === 'ship' && this.pos.distanceTo(s.mesh.position) < 7) {
          this.hurtPlayer(3)
          this.toast(this.focusPlanet?.def.id === 'jupiter' ? 'Altın Anahtarlar yerden taş atıyor! Alçaktan geçme ya da in ve Büyük Anahtar\'ı yen.' : 'Garibanlar yerden taş atıyor! Alçaktan geçme ya da in ve Ağalarını yen.')
        }
      } else if (s.target.alive && s.planet && s.target.root.position.distanceTo(s.to) < 3) {
        this.hitUnit(s.target, 4, s.target.dir, s.planet, false, 'local', 'Ağa taşı')
      }
      this.spawnBoom(s.mesh.position, 0.25, 0xb8a080)
    }
    for (const s of this.stones) if (s.t >= 2) s.mesh.removeFromParent()
    this.stones = this.stones.filter((s) => s.t < 2)
  },

  clearStones(this: Game) {
    for (const s of this.stones) s.mesh.removeFromParent()
    this.stones = []
  },

  agaLeftOf(this: Game, id: string) {
    return this.agaLeft.get(id) ?? (hashSeed(`aga:${id}`) % 3 === 0 ? 2 : 1)
  },

  updateLocals(this: Game, dt: number) {
    const planet = this.focusPlanet
    if (!planet) return
    this.updateStones(dt)
    const R = planet.def.radius
    const onFoot = this.layer === 'foot' && this.footPlanet === planet
    vA.copy(this.pos).sub(planet.pos)
    const alt = vA.length() - R
    vA.normalize()
    // Gemideyken uzaktan da seçilsinler: yükseldikçe biraz irileşirler (yerde gerçek boyda).
    const grow = onFoot ? 1 : clamp(1 + alt / 70, 1, 3)
    // Gemiyi görme: alçaktaysan (260) ve kampın ufkundaysan.
    const shipSeen = !onFoot && this.layer === 'ship' && alt < 260 && !(this.silent && this.vis < 20)
    for (const local of this.locals) {
      if (!local.alive) continue
      // Gemideyken gezegen döner: konum gezegene sabit yönden yeniden hesaplanır (yerde dönüş durur).
      if (!onFoot) this.worldDir(local.ldir, planet, local.home)
      local.phase += dt
      local.cool = Math.max(0, local.cool - dt)
      local.alertT = Math.max(0, (local.alertT ?? 0) - dt)
      const gap = Math.acos(clamp(local.home.dot(vA), -1, 1)) * R
      const peaceful = Boolean(planet.def.home && this.isHome()) || local.friendly
      let engaged = false
      let moved = false
      // Karakol kurmaya gelen başka ırkın askerleri: Garibanlar (sana daha yakın değilse) onlara saldırır.
      const rv = peaceful ? null : this.raiderNear(local, R)
      const vsRaider = Boolean(rv && !(onFoot && gap < 40 && gap < rv.d))
      if (rv && vsRaider) {
        engaged = true
        const tu = rv.u
        if (local.boss) {
          local.stoneT = (local.stoneT ?? 2) - dt
          if (rv.d > 14) {
            this.slideToward(local.home, tu.dir, 4 * dt, R)
            moved = true
          } else if ((local.stoneT ?? 0) <= 0) {
            local.stoneT = 2.3 + Math.random() * 0.8
            local.attack = 0.4
            this.throwStone(local, planet, tu)
          }
        } else if (rv.d > 2.6) {
          this.slideToward(local.home, tu.dir, Math.min(rv.d - 2.4, 6.5 * dt), R)
          moved = true
        } else if (local.cool <= 0) {
          local.cool = 1.3
          local.attack = 0.35
          this.attackSound(local.rig, local.root.position, 0.7)
          this.botHit(tu, 4, planet)
        }
      } else if (onFoot) {
        // Gemini kovalarken indiysen yarıda bırakıp kampa dönmezler: indiğin yere doğru gelmeyi sürdürürler.
        // İndiğini duyan oba (iniş anında tetikte) gezegenin neresinde olursa olsun sana gelir.
        const alert = (local.alertT ?? 0) > 0
        engaged = !peaceful && (gap < 40 || alert)
        if (engaged) local.alertT = Math.max(local.alertT ?? 0, 6)
        // Ağa uzak durur (7–14 birim) ve taş atar; yakına gelirsen geri çekilir.
        if (local.boss && !peaceful) {
          engaged = gap < 80 || alert
          if (gap < 7) this.slideToward(local.home, vF.copy(local.home).multiplyScalar(2).sub(vA).normalize(), 3.2 * dt, R)
          else if (gap > 14 && (gap < 80 || alert)) this.slideToward(local.home, vA, (gap > 60 ? 9 : 4.5) * dt, R)
          moved = engaged
          local.stoneT = (local.stoneT ?? 2.5) - dt
          if ((local.stoneT ?? 0) <= 0) {
            const target = this.agaTarget(local, planet, gap)
            if (target) {
              local.stoneT = 2.3 + Math.random() * 0.8
              local.attack = 0.4
              this.throwStone(local, planet, target)
            } else local.stoneT = 0.6
          }
        } else if (engaged && gap > 2.5) {
          // Uzaktaysa koşar (gezegenin öbür yüzünden de gelirler).
          this.slideToward(local.home, vA, Math.min(gap - 2.4, (gap > 60 ? 11 : 6.5) * dt), R)
          moved = true
        } else if (peaceful && gap < 9 && gap > 2.5) local.home.lerp(vA, 1 - Math.exp(-1.5 * dt)).normalize()
        if (!peaceful && !local.boss && gap < 3.1 && local.cool <= 0) {
          local.cool = 1.25
          local.attack = 0.35
          // Havadaysan zıplayıp vurur.
          if (this.footAlt > 1.6) local.jumpT = 0.6
          this.attackSound(local.rig, local.root.position)
          this.footHurt(this.isHome() ? 3 : 6)
        } else if (!peaceful && !local.boss && local.cool <= 0) {
          // Yerliler baskın ekibine de karşılık verir.
          for (const u of this.units) {
            if (!u.alive || !u.squad || this.arc(u.dir, local.home, R) > 3.1) continue
            local.cool = 1.4
            local.attack = 0.35
            this.attackSound(local.rig, local.root.position, 0.8)
            this.hitUnit(u, 4, local.home, planet, false, 'local', 'Yerli')
            break
          }
        }
      } else if (shipSeen && !peaceful && gap < 170) {
        // Gemi tepeden geçiyor: Garibanlar altına koşar (yetişemezler ama kovalarlar), Ağa taş atar.
        engaged = true
        // Bütün obanın tetikte kalması: inersen de kovalamayı sürdürürler.
        for (const o of this.locals) if (o.alive) o.alertT = 30
        if (local.boss) {
          if (gap > 18) {
            this.slideToward(local.home, vA, 4.5 * dt, R)
            moved = true
          }
          local.stoneT = (local.stoneT ?? 2) - dt
          if ((local.stoneT ?? 0) <= 0) {
            vO2.copy(this.pos).sub(local.root.position)
            const d = vO2.length()
            if (d < 460 && vO2.dot(local.home) / d > 0.12) {
              local.stoneT = 2.3 + Math.random() * 0.8
              local.attack = 0.5
              this.throwShipStone(local, planet, alt)
            } else local.stoneT = 0.5
          }
        } else if (gap > 2.5) {
          this.slideToward(local.home, vA, Math.min(gap - 2.4, 6.5 * dt), R)
          moved = true
        }
        // Gemi alçakta ve yanındaysa zıplayıp vurmaya çalışır (bekleyip durmaz).
        if (!local.boss && gap < 6 && alt < 10 && local.cool <= 0) {
          local.cool = 1.3
          local.attack = 0.4
          local.jumpT = 0.6
          this.attackSound(local.rig, local.root.position, 0.9)
          if (local.root.position.distanceTo(this.pos) < 9) {
            this.hurtPlayer(2)
            this.hitMark = 0.12
          }
        }
      }
      if (!engaged && !moved) {
        // Boşta: kampının çevresinde kendi halinde dolaşır.
        const campW = this.worldDir(local.camp, planet, vG)
        if (!local.goal || this.arc(local.home, local.goal, R) < 1.2 || local.phase > 9 + (local.root.id % 5)) {
          local.goal ??= new Vector3()
          this.offsetDir(campW, Math.random() * Math.PI * 2, 2 + Math.random() * (local.boss ? 8 : 18), R, local.goal)
          local.phase = 0
        }
        if (this.arc(local.home, local.goal, R) > 1.2) {
          this.slideToward(local.home, local.goal, (local.boss ? 1.2 : 1.7) * dt, R)
          moved = true
        }
      }
      local.ldir.copy(this.toLocal(local.home, planet, vH))
      // Yerinde sallanma birim cinsinden: büyük gezegende yerli metrelerce kaymaz, yumruk ıskalamaz.
      vC.copy(local.home).applyAxisAngle(local.axis, (Math.sin(local.phase) * (local.rig.style === 'waddle' ? 1.2 : 0.5)) / R).normalize()
      local.jumpT = Math.max(0, (local.jumpT ?? 0) - dt)
      const hop = local.jumpT > 0 ? Math.sin((1 - local.jumpT / 0.6) * Math.PI) * 3.2 : 0
      local.root.position.copy(planet.pos).addScaledVector(vC, R + 1.05 + hop)
      local.root.scale.setScalar(local.base * grow)
      // Yüzü: kovalıyorsa sana/gemine, boştaysa yürüdüğü yere.
      const face = vsRaider && rv ? rv.u.dir : engaged || !local.goal ? vA : local.goal
      const toward = vD.copy(face).addScaledVector(vC, -face.dot(vC))
      if (toward.lengthSq() > 1e-6) {
        toward.normalize()
        const right = vE.crossVectors(vC, toward)
        if (right.lengthSq() > 1e-6) {
          right.normalize()
          basis.makeBasis(right, vC, toward)
          local.root.quaternion.setFromRotationMatrix(basis)
        }
      }
      // Saldırı animasyonu vuruş anında başlar (local.cool sıfırlandığında); burada yalnız söner.
      local.attack = Math.max(0, local.attack - dt)
      const pace = local.rig.style === 'hop' ? 2.2 : local.rig.style === 'waddle' ? 1.1 : 1.6
      this.stepRig(local.rig, moved ? (engaged ? pace : pace * 0.5) : 0.3, hop > 0.2, local.attack)
    }
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    pickFocus(): Planet;
    campOf(planet: Planet, out: Vector3): Vector3;
    ensurePop(planet: Planet): Local[];
    landReach(planet: Planet): number;
    paintPlanetCard(dt: number): void;
    nearestLandable(): Planet;
    landMiss(): string;
    edgeReturn(dt: number): void;
    openCap(): number;
    speedCap(): number;
    toggleSurface(): void;
    boardingAsk(): boolean;
    garrisonUnits(c: Colony): Unit[];
    abandonColony(): boolean;
    stashSkirmish(planet: Planet, up: Vector3): Pursuit | null;
    shipCrew(giant?: boolean): 6 | 3;
    followDown(planet: Planet, fromFight: Pursuit | null): void;
    updateParties(dt: number): void;
    unloadParty(p: Party, planet: Planet): void;
    partiesBoard(): void;
    partyLift(p: Party, planet: Planet): void;
    setPilotShown(root: { getObjectByName: (n: string) => { visible: boolean } | undefined }, on: boolean): void;
    dropParty(p: Party): void;
    clearParties(): void;
    fleetAim(): Vector3;
    land(toBase?: boolean): boolean;
    landingResponse(planet: Planet): void;
    board(): boolean;
    crewCap(): number;
    bestCrew(list: Unit[]): Unit[];
    leaveGarrison(stay: Unit[], planet: Planet): void;
    openBoarding(): boolean;
    spawnLocals(planet: Planet): void;
    wingOf(c: Colony): number;
    clearStrafe(): void;
    strafeToFleet(): void;
    updateStrafe(dt: number): void;
    updateFoot(dt: number): void;
    footHeal(dt: number, regen: number): void;
    knockedOut(): void;
    poseWalker(): void;
    footCamera(dt: number): void;
    agaTarget(local: Local, planet: Planet, gap: number): Unit | 'player' | null;
    stoneMesh(): Mesh<BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>, MeshStandardMaterial, import("three").Object3DEventMap>;
    throwStone(local: Local, planet: Planet, target: Unit | 'player'): void;
    orbitAgaInfo(): {
        alt: number;
        see: number;
    }[];
    updateStones(dt: number): void;
    clearStones(): void;
    agaLeftOf(id: string): number;
    updateLocals(dt: number): void;
  }
}
