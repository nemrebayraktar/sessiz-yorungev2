// Üs eylemleri, birlikler, işçiler (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { BoxGeometry, Color, DoubleSide, CylinderGeometry, MeshStandardMaterial, OctahedronGeometry, Mesh, MeshBasicMaterial, RingGeometry, TorusGeometry, Vector3 } from 'three'
import { ORIGINS, type OriginId, type UniId } from '../origins'
import { BOT_WAVE_GAP, BUILD_REACH, CORE_RADIUS, INVADER, MAX_LEVEL, PLAYER_RADIUS, REPAIR_COST, SETTLER, SIEGE_WAVES, TURRET_HULL, TURRET_RADIUS, TURRET_RANGE, WAVE_GAP, coreHullMax, heroCap, heroKind, isHero, workerShare, type TurretKind, TURRET_MAX_LVL, turretUpCost, turretLvlMul, COMMANDER_NAMES, turretCooldown, turretDamage, turretSlots, waveHullMul, waveReward, waveRoster, type Colony, COLONY_ORDERS, SQUAD_ORDERS, type InvaderKind, type SettlerKind, type Turret, type Unit, type UnitKind } from '../colony'
import { FEET, buildCreature, buildMinion } from '../creatures'
import { factionName, footTrait, nativeLook, originLook } from '../species'
import { friendly } from '../diplomacy'
import { writeSave } from '../persist'
import { type THREEGroup, type Planet, type Local, AGA_HULL, COLONY_KEYS, factionTo, vA, vH, vJ, vK, vL, vM, vH2, vI2, vJ2, vO1, vO2, basis, clamp, SQUAD_HEROES, SHIP_CREW, ESCORT_CREW, type HitBy } from './shared'

export const birliklerMethods = {
  baseAction(this: Game) {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    if (!c) {
      this.foundBase()
      return
    }
    if (!this.mine(c)) {
      this.toast(`${factionName(c.owner)} üssü. Çekirdeğine vurup yıkmadan senin olmaz.`)
      return
    }
    if (this.coreDistance(c, planet) > this.coreReach(c)) {
      this.toast('Çekirdeğe yaklaş.')
      return
    }
    if (c.hull < c.hullMax * 0.999) {
      if (this.energy < REPAIR_COST) {
        this.toast(`Onarım ${REPAIR_COST} enerji.`)
        return
      }
      this.energy -= REPAIR_COST
      c.hull = Math.min(c.hullMax, c.hull + c.hullMax * 0.35)
      this.audio.ui()
      this.toast('Çekirdek onarıldı.')
      return
    }
    if (c.level >= MAX_LEVEL) {
      this.toast('Üs zaten en üst seviyede.')
      return
    }
    const uc = this.colonyUpCost(c.level + 1)
    if (!this.canPay(uc)) {
      this.toast(`Yükseltme: ${this.costText(uc)}. Maden ve kristal yataklardan çıkar.`)
      return
    }
    this.energy -= uc.energy
    this.ore -= uc.ore
    this.crystal -= uc.crystal
    c.level++
    c.hullMax = coreHullMax(c.level)
    c.hull = c.hullMax
    this.attachColony(c, planet)
    this.audio.collect()
    this.toast(`Üs seviye ${c.level}. Nüfus tavanı ${this.capOf(c)}, taret yuvası ${turretSlots(c.level)}.`)
  },

  /** Yakındaki kendi taretin (yükseltmek için). */
  nearTurret(this: Game, c: Colony, planet: Planet, reach = 4.5) {
    let best: Turret | null = null
    let bd = reach
    for (const t of c.turrets) {
      if (!t.alive) continue
      const d = this.worldDir(t.dir, planet, vJ).multiplyScalar(planet.def.radius).add(planet.pos).distanceTo(this.pos)
      if (d < bd) {
        bd = d
        best = t
      }
    }
    return best
  },

  upgradeTurret(this: Game, c: Colony, planet: Planet, t: Turret) {
    const lvl = t.lvl ?? 1
    if (lvl >= TURRET_MAX_LVL) {
      this.toast('Taret en üst seviyede (3).')
      return
    }
    const cost = turretUpCost(lvl)
    if (!this.canPay(cost)) {
      this.toast(`Taret seviye ${lvl + 1}: ${this.costText(cost)}.`)
      return
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.crystal -= cost.crystal
    t.lvl = lvl + 1
    t.hull = Math.round(TURRET_HULL * turretLvlMul(t.lvl))
    const m = this.buildTurretMesh(c, t.kind ?? 'kara', t.lvl)
    t.root.removeFromParent()
    this.disposeMats(t.root as THREEGroup)
    t.root = m.root
    t.head = m.head
    this.stand(t.root, t.dir, planet.def.radius)
    c.root?.add(t.root)
    this.surfacePos(this.worldDir(t.dir, planet, vL), planet, 1.6, vM)
    this.fx.column(vM, vL.clone(), t.kind === 'hava' ? 0x6af0ff : 0xffa040, 8, 1.4, 0.7)
    this.audio.collect()
    this.toast(`${t.kind === 'hava' ? 'Hava savunma' : 'Kara'} tareti seviye ${t.lvl}: daha sert, daha uzun menzil, daha dayanıklı.`)
    this.questEvent('turretUp')
  },

  placeTurret(this: Game, kind: TurretKind = 'kara') {
    const planet = this.footPlanet
    const c = this.colonyHere(planet)
    if (!planet || !c) {
      this.toast('Önce üs kur (B).')
      return
    }
    if (!this.mine(c)) {
      this.toast('Bu üs senin değil.')
      return
    }
    const nearT = this.nearTurret(c, planet)
    if (nearT) {
      this.upgradeTurret(c, planet, nearT)
      return
    }
    const slots = turretSlots(c.level)
    if (c.turrets.length >= slots) {
      this.toast(`Taret yuvaları dolu (${slots}). Üssü yükselt.`)
      return
    }
    const tc = this.turretCost()
    if (!this.canPay(tc)) {
      this.toast(`Taret: ${this.costText(tc)}. Maden yataklardan çıkar.`)
      return
    }
    if (this.coreDistance(c, planet) > BUILD_REACH) {
      this.toast('Üsse çok uzaksın.')
      return
    }
    const R = planet.def.radius
    vL.copy(this.pos).sub(planet.pos).normalize()
    this.slideToward(vL, vM.copy(vL).addScaledVector(this.footForward, 0.6).normalize(), 3.6, R)
    const local = this.toLocal(vL, planet, new Vector3())
    const toCore = this.arc(local, c.dir, R)
    if (toCore < 6.2) this.slideAway(local, c.dir, 6.2 - toCore, R)
    for (const t of c.turrets) {
      if (this.arc(local, t.dir, R) < 3.4) {
        this.toast('Burada başka bir taret var.')
        return
      }
    }
    this.energy -= tc.energy
    this.ore -= tc.ore
    this.crystal -= tc.crystal
    this.addTurret(c, planet, local, kind)
    this.worldDir(local, planet, vL)
    this.surfacePos(vL, planet, 1.2, vM)
    this.sparks.burst(vM, 0xe4a15c, 10, 6, 0.9, vL)
    this.audio.ui()
    this.toast(`${kind === 'hava' ? 'Hava savunma tareti (gemileri vurur)' : 'Kara tareti (yerdeki saldırganı vurur)'} kuruldu (${c.turrets.length}/${slots}). Yanında T: yükselt.`)
    this.questEvent(kind === 'hava' ? 'turretAA' : 'turret')
  },

  callWave(this: Game) {
    const c = this.colonyHere()
    if (!c) return
    if (!this.mine(c)) {
      this.toast('Bu üs senin değil.')
      return
    }
    if (c.state === 'wave') {
      this.toast('Dalga zaten sürüyor.')
      return
    }
    c.countdown = 0
    c.early = true
  },

  waveGap(this: Game, c: Colony) {
    if (!this.mine(c)) return BOT_WAVE_GAP
    return c.kind === 'colony' && c.founded ? WAVE_GAP * 3 : WAVE_GAP
  },

  pickAttacker(this: Game, c: Colony): OriginId {
    let pool = ORIGINS.map((o) => o.id).filter((id) => id !== c.owner)
    // Oyuncunun üslerine barıştaki ırklar saldırmaz.
    if (this.mine(c)) {
      const foes = pool.filter((id) => !friendly(this.rel[id]))
      if (foes.length) pool = foes
    }
    const local = Object.values(this.colonies)
      .filter((x) => x.universe === c.universe && x.owner !== c.owner)
      .map((x) => x.owner)
    const from = local.length && Math.random() < 0.6 ? local : pool
    return from[Math.floor(Math.random() * from.length)]
  },

  /** Dalgadaki askerler gerçek: saldıran ırkın üslerinden düşülür (yakın sistemdekiler önce). */
  drawTroops(this: Game, fac: OriginId, want: number, uid: UniId) {
    if (fac === this.originId) return 0
    let got = 0
    const list = Object.values(this.colonies)
      .filter((c) => c.owner === fac && !this.mine(c) && !this.standingOn(c.planetId) && !c.tutorialPost)
      .sort((a, b) => Number(b.universe === uid) - Number(a.universe === uid) || b.pop - a.pop)
    for (const c of list) {
      const take = Math.min(want - got, Math.floor(c.pop - 2))
      if (take > 0) {
        c.pop -= take
        got += take
      }
      if (got >= want) break
    }
    return got
  },

  startWave(this: Game, c: Colony) {
    c.attacker = c.attacker ?? this.pickAttacker(c)
    const roster = waveRoster(c.wave + 1)
    let n = c.waveN ?? 0
    c.waveN = 0
    // Baskın filosuyla gelen asker sayısı kadar iner; yoksa saldıran ırk üslerinden asker çeker.
    if (!n) n = this.drawTroops(c.attacker, roster.length, c.universe)
    if (n <= 0 && !c.waveN) {
      // Bu ırkın askeri tükendiyse başka bir düşman dener.
      for (const o of ORIGINS.map((x) => x.id).filter((id) => id !== c.owner && id !== this.originId && (!this.mine(c) || !friendly(this.rel[id])))) {
        n = this.drawTroops(o, roster.length, c.universe)
        if (n > 0) {
          c.attacker = o
          break
        }
      }
    }
    // Eğitimdeki ilk dalga her durumda gelir.
    if (n <= 0 && this.mine(c) && this.quest().id === 'wave') n = roster.length
    if (n <= 0) {
      c.state = 'idle'
      c.countdown = this.waveGap(c)
      if (this.mine(c)) this.toast(`${factionName(c.attacker)} saldıracak asker bulamadı; dalga gelmedi.`)
      c.attacker = null
      return
    }
    while (roster.length < n) roster.push(roster.length % 4 === 3 ? 'brute' : 'runner')
    c.state = 'wave'
    c.queue = roster.slice(0, n)
    c.spawnT = 0.6
    this.waveBearing = Math.random() * Math.PI * 2
    const who = factionName(c.attacker)
    if (this.mine(c)) {
      this.toast(`Dalga ${c.wave + 1} — ${who} saldırıyor (${c.queue.length} kişi)!`)
      this.audio.warning()
    } else this.toast(`${factionName(c.owner)} üssüne ${who} saldırıyor.`)
  },

  finishWave(this: Game, c: Colony, planet: Planet) {
    c.wave++
    c.state = 'idle'
    c.attacker = null
    c.countdown = this.waveGap(c)
    c.hull = Math.min(c.hullMax, c.hull + c.hullMax * 0.2)
    for (const t of c.turrets) t.hull = TURRET_HULL
    if (!this.mine(c)) {
      this.toast(`${factionName(c.owner)} üssü saldırıyı püskürttü.`)
      return
    }
    const reward = waveReward(c.wave, c.early)
    c.early = false
    this.energy += reward
    this.lastLoot = reward
    this.addScore(60 + c.wave * 20)
    this.audio.collect()
    if (c.kind === 'colony' && !c.founded && c.wave >= SIEGE_WAVES) {
      c.founded = true
      c.countdown = this.waveGap(c)
      this.energy += 60
      this.addScore(300)
      this.toast(`${planet.def.name} kolonileşti! Pasif enerji, kalkan bonusu ve nüfus artışı kazandın.`)
      this.mirrorRun()
      return
    }
    this.toast(`Dalga ${c.wave} savuşturuldu. +${reward} enerji.`)
    if (c.kind === 'main' && c.wave > this.save.bestWave) {
      this.save.bestWave = c.wave
      writeSave(this.save)
    }
  },

  /** Üs el değiştirir: yeni sahip düşük seviyeyle başlar, eski taretler ve yerleşimciler gider. */
  flipOwner(this: Game, c: Colony, planet: Planet | null, owner: OriginId, transfer = false) {
    if (c.owner !== owner && !transfer) this.noteConquest(owner, c.planetId)
    if (c.owner !== owner && !transfer) {
      this.lostBy.set(c.planetId, { fac: c.owner, t: this.properTime })
      const homeLost = this.isHomeBase(c)
      const who = (f: OriginId) => (f === this.originId ? 'senin' : factionName(f))
      this.raceLog(owner, `${who(c.owner)} elinden ${c.planetName} gezegenini aldı${homeLost ? ' (yurtlarını!)' : ''}`)
      this.raceLog(c.owner, `${homeLost ? 'YURDUNU' : c.planetName} ${owner === this.originId ? 'sana' : factionTo(owner)} kaptırdı`)
    }
    this.units = this.units.filter((u) => {
      if (u.colonyId !== c.planetId || u.invader) return true
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
      return false
    })
    for (const t of c.turrets) {
      t.root.removeFromParent()
      this.disposeMats(t.root)
    }
    c.turrets = []
    c.owner = owner
    c.level = Math.max(1, c.level - 2)
    c.hullMax = coreHullMax(c.level)
    c.hull = c.hullMax
    c.pop = 2
    c.wave = 0
    c.state = 'idle'
    c.queue = []
    c.attacker = null
    c.founded = true
    c.kind = 'colony'
    c.countdown = this.waveGap(c)
    if (planet) this.attachColony(c, planet)
  },

  baseLost(this: Game, c: Colony, planet: Planet, conqueror: OriginId | null) {
    if (!this.mine(c) && conqueror) {
      if (conqueror === this.originId) this.questEvent('capture', planet.def.id)
      // Baskın ekibi üssü aldıysa ekip ölmez: yeni koloninin ilk nüfusu olur.
      const raid = conqueror === this.originId ? this.units.filter((u) => u.alive && u.squad) : []
      if (raid.length) {
        for (const u of this.units) {
          if (raid.includes(u)) continue
          this.flash.forget(u.root)
          this.mapRoot.remove(u.root)
          this.disposeMats(u.root)
        }
        this.units = raid
        this.tracers?.clear()
      }
      const survivors = raid.length ? 0 : this.units.filter((u) => u.alive && u.invader && u.faction === conqueror && !u.brawl).length
      if (!raid.length) {
        for (const u of this.units) if (u.invader) u.alive = false
        this.clearGround()
      }
      this.flipOwner(c, planet, conqueror)
      // Üssü alan saldırganların sağ kalanları yeni üssün nüfusu olur.
      if (survivors) c.pop = Math.max(c.pop, survivors)
      for (const u of raid) {
        u.squad = false
        u.colonyId = c.planetId
        u.goal = null
      }
      if (raid.length) c.pop = Math.max(c.pop, raid.length)
      this.trauma = Math.min(1, this.trauma + 0.4)
      this.audio.boom()
      this.toast(
        raid.length
          ? `Baskın başarılı! Ekibin ${planet.def.name} üssünü ele geçirdi; ${raid.length} kişi burada kaldı.`
          : conqueror === this.originId
            ? `Türün ${planet.def.name} üssünü ele geçirdi!`
            : `${factionName(conqueror)} ${planet.def.name} üssünü ele geçirdi.`,
      )
      this.mirrorRun()
      return
    }
    const wasMine = this.mine(c)
    // Üssü yıkan saldırganların sağ kalanları evlerine döner (yok olmazlar).
    if (conqueror && conqueror !== this.originId) {
      const surv = this.units.filter((u) => u.alive && u.invader && u.faction === conqueror && !u.brawl).length
      const home = surv ? this.nearestOwn(conqueror, c.universe) : null
      if (home) this.addPop(home, surv)
    }
    if (wasMine) this.clearGround()
    else {
      // Ekibin yerde kalır (üssü sen yıktın, onlar seninle); geri kalan herkes sahneden kalkar.
      // Sen gemideyken yıkıldıysa yerdeki ekibin gezegende seni bekler (inince katılır).
      const assault = this.units.filter((u) => u.alive && u.assault)
      if (assault.length) {
        // Olduğu yerde kalırlar ve gemiden görünmeye devam ederler.
        for (const u of assault) {
          u.invader = false
          u.colonyId = ''
        }
        this.toast(`Yerdeki ekibin ${c.planetName} üssünü düşürdü! ${assault.length} kişi orada seni bekliyor; in ve B ile üssünü kur.`)
      }
      const keep = this.units.filter((u) => u.alive && (u.squad || u.assault))
      for (const u of this.units) {
        if (keep.includes(u)) continue
        this.flash.forget(u.root)
        this.mapRoot.remove(u.root)
        this.disposeMats(u.root)
      }
      this.units = keep
      // Gemideyken yerde kalan ekibin görünmeye devam eder (gezegen artık boş: kendi ekibinin alanı).
      this.shipGround = this.layer === 'ship' && keep.some((u) => u.assault) ? c.planetId : null
    }
    this.detachColony(c)
    delete this.colonies[c.planetId]
    this.trauma = 1
    this.audio.boom()
    if (wasMine) this.toast(`${c.kind === 'main' ? 'Üs' : 'Karakol'} düştü. Yeniden kurabilirsin (B).`)
    else {
      // Yıkılan karakolun gezegeninde yeni doğum yok: yerli gelmez, botlar bir süre kuramaz.
      // Eski sahibi burayı unutmaz: sonra kurulan üsse geri almaya gelir.
      this.lostBy.set(c.planetId, { fac: c.owner, t: this.properTime })
      this.raceLog(c.owner, `${c.planetName} üssü${this.isHomeBase(c) ? ' (YURTLARI)' : ''} senin elinde yıkıldı`)
      this.cleared.add(c.planetId)
      this.razed.set(c.planetId, this.properTime)
      this.energy += 40
      this.addScore(150)
      // Yıkmak da sayılır: "düşman üssünü ele geçir" adımı ilerler (eskiden yalnız teslim alma sayılıyordu, eğitim burada takılıyordu).
      this.questEvent('capture', c.planetId)
      this.toast(`${factionName(c.owner)} üssü yıkıldı. +40 enerji. Gezegen boş; kendi üssünü kurabilirsin (B).`)
    }
    this.mirrorRun()
  },

  makeUnit(this: Game, kind: UnitKind, faction: OriginId, invader: boolean, c: Colony | null, planet: Planet, dir: Vector3): Unit {
    const spec = invader ? INVADER[kind as InvaderKind] : SETTLER[kind as SettlerKind]
    const look = originLook(faction)
    // Yancılar ve koşucular ırkın küçük sürümüdür; ana karakterler ve ağır istilacılar tam gövde.
    const rig = kind === 'settler' || kind === 'runner' || kind === 'worker' ? buildMinion(look) : buildCreature(look)
    rig.root.scale.multiplyScalar(spec.scale)
    const friendly = faction === this.originId
    const marker = new Mesh(
      new RingGeometry(0.55, 0.74, 16),
      new MeshBasicMaterial({ color: friendly ? 0x7dff8a : 0xff5a4a, side: DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }),
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.y = FEET + 0.05
    rig.root.add(marker)
    if (kind === 'commander') {
      // Komutan: sırtında ırk renginde sancak, başında ışıklı halka.
      const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 2.6, 6), new MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.5 }))
      pole.position.set(0.25, 1.6, -0.45)
      const flagM = new MeshBasicMaterial({ color: new Color(look.body ?? 0xffd27a).multiplyScalar(1.3), side: DoubleSide })
      flagM.toneMapped = false
      const flag = new Mesh(new BoxGeometry(0.02, 0.6, 0.9), flagM)
      flag.position.set(0.25, 2.55, -0.9)
      flag.name = 'flag'
      const ringM = new MeshBasicMaterial({ color: new Color(0xffd27a).multiplyScalar(1.7) })
      ringM.toneMapped = false
      const crown = new Mesh(new TorusGeometry(0.32, 0.04, 6, 20), ringM)
      crown.rotation.x = Math.PI / 2
      crown.position.y = 1.55
      rig.root.add(pole, flag, crown)
    }
    if (kind === 'worker') {
      // İşçi: sırtında ışıyan yük (taşırken görünür) ve elinde kazma.
      const packMat = new MeshBasicMaterial({ color: 0xffb43a })
      packMat.toneMapped = false
      const pack = new Mesh(new OctahedronGeometry(0.32), packMat)
      pack.position.set(0, 1.45, -0.45)
      pack.visible = false
      rig.root.add(pack)
      rig.root.userData.pack = pack
      const pick = new Mesh(new BoxGeometry(0.06, 0.06, 0.9), new MeshStandardMaterial({ color: 0x6a5a48 }))
      const head = new Mesh(new BoxGeometry(0.5, 0.08, 0.08), new MeshStandardMaterial({ color: 0xb8bcc8, metalness: 0.6 }))
      head.position.z = 0.42
      pick.add(head)
      pick.position.set(0.45, 0.9, 0.2)
      pick.rotation.x = -0.6
      rig.root.add(pick)
    }
    rig.root.position.copy(planet.pos).addScaledVector(dir, planet.def.radius + 1.05)
    this.mapRoot.add(rig.root)
    const hull = !c ? spec.hull : invader ? Math.round(spec.hull * waveHullMul(c.wave + 1)) : Math.round(spec.hull * (1 + 0.12 * (c.level - 1)))
    const unit: Unit = {
      alive: true,
      kind,
      spec,
      faction,
      invader,
      colonyId: c?.planetId ?? '',
      root: rig.root,
      rig,
      dir,
      hull,
      hullMax: hull,
      cool: 0.5 + Math.random() * 0.6,
      phase: Math.random() * 6,
      attack: 0,
      goal: null,
    }
    unit.seq = this.unitSeq++
    if (kind === 'commander') unit.name = COMMANDER_NAMES[Math.floor(Math.random() * COMMANDER_NAMES.length)]
    this.units.push(unit)
    return unit
  },

  spawnInvader(this: Game, c: Colony, planet: Planet, kind: InvaderKind) {
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, vJ)
    const far = Math.min(54, Math.PI * R * 0.8)
    const dist = Math.max(18, far - 6 * Math.random())
    const dir = this.offsetDir(core, this.waveBearing + (Math.random() - 0.5) * 1.5, Math.min(dist, far), R, new Vector3())
    const unit = this.makeUnit(kind, c.attacker ?? this.pickAttacker(c), true, c, planet, dir)
    this.surfacePos(dir, planet, 1.5, vM)
    this.sparks.burst(vM, unit.spec.color, 6, 6, 1.0, dir)
  },

  spawnSettler(this: Game, c: Colony, planet: Planet, kind: SettlerKind) {
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, vJ)
    const dir = this.offsetDir(core, Math.random() * Math.PI * 2, Math.min(5.5 + Math.random() * 5, Math.PI * R * 0.4), R, new Vector3())
    const u = this.makeUnit(kind, c.owner, false, c, planet, dir)
    if (!this.mine(c)) {
      const m = this.tierMul(c.owner)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      u.dmgMul = m
    }
    this.surfacePos(dir, planet, 1.2, vM)
    this.sparks.burst(vM, 0xfff1c4, 5, 4, 0.8, dir)
  },

  updateSettlers(this: Game, c: Colony, planet: Planet, dt: number) {
    const cap = this.capOf(c)
    // Sınır üstü askerler silinmez, kışlada bekler: sahadakiler düştükçe çıkar.
    const target = Math.floor(Math.min(c.pop, cap))
    let alive = 0
    let heroes = 0
    let workers = 0
    for (const u of this.units) {
      if (!u.alive || u.invader || u.squad || u.colonyId !== c.planetId) continue
      alive++
      if (isHero(u.kind)) heroes++
      else if (u.kind === 'worker') workers++
    }
    c.settleT -= dt
    if (c.besieged && !this.mine(c)) {
      // Kuşatılan üs takviye çıkaramaz; savunma tükenince teslim olur.
      if (alive === 0 && !c.turrets.some((t) => t.alive)) this.surrender(c, planet)
      return
    }
    if (c.cmdWaiting && this.mine(c)) {
      c.cmdWaiting = 0
      this.spawnSettler(c, planet, 'commander')
    }
    if (alive < target && c.settleT <= 0) {
      // Baskın sürerken düşman üssü savunmacısını yavaş çıkarır; baskın sürpriz etkisi taşır.
      c.settleT = !this.mine(c) && this.units.some((u) => u.alive && u.squad) ? 3 : 0.4
      const plan = this.colonyPlan(c)
      this.spawnSettler(c, planet, heroes < plan.heroes ? heroKind(heroes) : workers < plan.workers ? 'worker' : 'settler')
    }
  },

  /** Koloninin hedef dağılımı: ana karakterler (seviye + kışla eğitimi), işçiler (duruşa göre), kalan askerler. */
  colonyPlan(this: Game, c: Colony) {
    const pop = Math.floor(Math.min(c.pop, this.capOf(c)))
    const heroes = Math.min(pop, heroCap(c.level) + (c.trained ?? 0))
    const workers = Math.floor(Math.max(0, pop - heroes) * workerShare(c.posture))
    return { pop, heroes, workers, soldiers: pop - workers }
  },

  /** Savunmacılar ve taretler düştü: üs kendini korumaz, çekirdek patlar. Gezegen boşalır; üssünü B ile sen kurarsın. */
  surrender(this: Game, c: Colony, planet: Planet) {
    const owner = c.owner
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = this.surfacePos(up, planet, 2.2, new Vector3())
    this.spawnBoom(at, 2.4, 0xffa060)
    this.dropLoot(vO2.copy(at).addScaledVector(up, 10), 30 + c.level * 25, 6)
    this.baseLost(c, planet, null)
    this.feed('⚑', `${factionName(owner)} üssü çöktü`, 'good')
  },

  /** Oyuncu tarafı düşman üssüne saldırınca kuşatma başlar. */
  besiege(this: Game, colonyId: string) {
    const c = this.colonies[colonyId]
    if (!c || this.mine(c) || c.besieged) return
    c.besieged = true
    this.callDefense(c, this.playerThreat())
    this.toast(`${c.planetName} kuşatıldı: takviye gelmiyor. Kalan savunmacıları ve taretleri düşür.`)
  },

  killUnit(this: Game, u: Unit, planet: Planet, credit: boolean) {
    const was = u.alive
    u.alive = false
    if (was && u.brawl) this.brawlLoss(u)
    this.flash.forget(u.root)
    this.mapRoot.remove(u.root)
    this.disposeMats(u.root)
    this.surfacePos(u.dir, planet, 1.2, vM)
    this.sparks.burst(vM, u.spec.color, 14, 10, 1.4, u.dir)
    if (!u.invader && !u.squad) {
      const col = this.colonies[u.colonyId]
      if (col) {
        col.pop = Math.max(0, col.pop - 1)
        if (isHero(u.kind) && (col.trained ?? 0) > 0) col.trained = (col.trained ?? 0) - 1
      }
    }
    if (credit) {
      this.spawnBoom(vM, u.kind === 'queen' ? 1.4 : 0.5, u.spec.color)
      this.audio.boom()
      if (u.invader || u.faction !== this.originId) {
        this.kills++
        this.addScore(Math.max(6, u.spec.score))
      }
    }
  },

  hitUnit(this: Game, u: Unit, dmg: number, from: Vector3, planet: Planet, credit: boolean, by: HitBy = 'unit', who = '') {
    // Baskın ekibi kalkanlı iner: aldığı hasar yarıya düşer.
    if (u.squad) dmg *= 0.5 * this.skillGuardMul()
    else if (!u.invader) {
      const col = this.colonies[u.colonyId]
      if (col && col.order === 'arka') dmg *= 0.7
      if (col && col.owner === this.originId) dmg *= this.skillGuardMul()
      const fb = this.foeBuff.get(u.faction as OriginId)
      if (fb && fb.until > this.properTime) dmg *= fb.mul
    }
    u.hull -= dmg
    this.impact(u.root.position, dmg, u.rig, u.spec.color, vK.copy(u.dir), by)
    this.slideAway(u.dir, from, u.kind === 'queen' ? 0.15 : u.kind === 'brute' || u.kind === 'guard' ? 0.45 : 0.9, planet.def.radius)
    const ours = u.faction === this.originId
    this.audio.voice(u.faction, u.hull <= 0 ? 'die' : 'hurt', this.earGain(u.root.position))
    if (!ours && !u.invader && credit) this.besiege(u.colonyId)
    if (by !== 'player') this.feed(by === 'turret' ? '◈' : by === 'local' ? '✦' : ours ? '▼' : '▲', `${who || 'Birlik'} → ${this.unitLabel(u)}`, ours ? 'bad' : 'good')
    if (u.hull <= 0) {
      if (by !== 'player') this.feed('✖', `${this.unitLabel(u)} düştü`, ours ? 'bad' : 'good')
      this.killUnit(u, planet, credit)
    }
  },

  /** Uzaklığa göre ses kazancı: kameraya yakın olaylar duyulur, uzaktakiler sessiz. */
  earGain(this: Game, at: Vector3) {
    return clamp(1 - at.distanceTo(this.camera.position) / 45, 0, 1)
  },

  unitLabel(this: Game, u: Unit) {
    if (u.kind === 'commander') return `Komutan ${u.name ?? ''}`.trim()
    const ours = u.faction === this.originId
    return `${ours ? '' : u.invader ? 'İstilacı ' : ''}${u.spec.name}${ours ? '' : ''}`
  },

  hitLocal(this: Game, local: Local, dmg: number, planet: Planet, from?: Vector3, by: HitBy = 'player', quiet = false) {
    const R = planet.def.radius
    local.hull -= dmg
    // Ağa canı yarıya inince çığlık atar (bir kez).
    if (local.boss && !local.screamed && local.hull <= AGA_HULL / 2) {
      local.screamed = true
      if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(this.earGain(local.root.position) * 1.5, 0.35, 1.5))
      else this.audio.sample('aga-olum', clamp(this.earGain(local.root.position) * 1.3, 0.35, 1.4))
    }
    if (from) vJ.copy(from)
    else vJ.copy(this.pos).sub(planet.pos).normalize()
    this.impact(local.root.position, dmg, local.rig, 0xffe2b0, vK.copy(local.home), by)
    this.audio.voice(nativeLook(planet.def).id, local.hull <= 0 ? 'die' : 'hurt', this.earGain(local.root.position))
    if (by !== 'player' && !quiet) this.feed('▲', 'Ekibin → yerli', 'good')
    this.slideAway(local.home, vJ, 0.9, R)
    local.ldir.copy(this.toLocal(local.home, planet, vH))
    if (local.hull <= 0) {
      local.alive = false
      this.flash.forget(local.root)
      local.root.visible = false
      if (!quiet) this.addScore(12)
      this.spawnBoom(local.root.position, 0.4, 0xffd2b4)
      if (!local.friendly) this.nativesLeft.set(planet.def.id, Math.max(0, this.nativesLeftOf(planet) - 1))
      if (local.boss) {
        const left = Math.max(0, this.agaLeftOf(planet.def.id) - 1)
        this.agaLeft.set(planet.def.id, left)
        this.addScore(40)
        this.spawnBoom(local.root.position, 0.9, 0xffc060)
        if (quiet) {
          // Başka bir ırkın askerleri düşürdü: sana ödül ve duyuru yok.
        } else if (left === 0) {
          if (planet.def.id === 'jupiter') this.skillBanner('Büyük Anahtar düştü', 'Reisleri yenilince küçük anahtarların altını söndü: daha az can, daha zayıf vuruş.', 0xffc060, 4)
          else this.skillBanner('Gariban Ağası düştü', 'Reisleri yenilince kalan Garibanların yüreği ağzına geldi: daha az can, daha zayıf vuruş.', 0xffc060, 4)
          for (const l of this.locals) if (l.alive && !l.friendly) l.hull = Math.min(l.hull, 8)
        } else this.toast(planet.def.id === 'jupiter' ? `Bir Büyük Anahtar düştü; ${left} tane daha var.` : `Bir Ağa düştü; ${left} Ağa daha var.`)
      }
      if (this.locals.every((l) => !l.alive)) {
        this.cleared.add(planet.def.id)
        if (!quiet) this.toast(`${planet.def.name} yerlilerinden temizlendi. Karakol kurunca türün burada çoğalır (B).`)
      }
    }
  },

  updateColonyWave(this: Game, c: Colony, planet: Planet, dt: number) {
    if (c.state === 'idle') {
      // Eğitimde dalgalar "İlk dalgayı savuştur" adımına kadar bekler.
      if (this.mine(c) && !this.tutorialAt('wave')) return
      // Eğitimin dalga adımında uzun bekletme: geldiğinde en çok 15 sn.
      if (this.mine(c) && this.quest().id === 'wave' && c.countdown > 15) c.countdown = 15
      c.countdown -= dt
      if (c.countdown <= 0) this.startWave(c)
      return
    }
    c.spawnT -= dt
    if (c.queue.length && c.spawnT <= 0) {
      c.spawnT = 0.85
      const next = c.queue.shift()
      if (next) this.spawnInvader(c, planet, next)
    }
    if (!c.queue.length && !this.units.some((u) => u.alive && u.invader)) this.finishWave(c, planet)
  },

  updateUnits(this: Game, planet: Planet, c: Colony | null, dt: number) {
    this.unitFrame++
    this.foeSkillGround(planet, c, dt)
    const R = planet.def.radius
    this.units = this.units.filter((u) => u.alive)
    // Komutan ekipteyse: herkes %25 sert vurur ve yavaşça iyileşir.
    this.squadCommander = this.units.some((u) => u.squad && u.kind === 'commander')
    if (this.squadCommander) for (const u of this.units) if (u.squad && u.hull < u.hullMax) u.hull = Math.min(u.hullMax, u.hull + 1.5 * dt)
    const crew = this.units.some((u) => u.squad || u.fallen || u.chaser || u.brawl)
    if (!c && !crew) {
      if (this.units.length) this.clearGround()
      return
    }
    const playerDir = vH2.copy(this.pos).sub(planet.pos).normalize()
    const coreDir = c ? this.worldDir(c.dir, planet, vI2) : null
    const peaceful = Boolean(planet.def.home && this.isHome())
    const list = this.units.slice()
    for (const u of list) {
      if (!u.alive) continue
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      let kind: 'none' | 'player' | 'unit' | 'turret' | 'core' | 'local' = 'none'
      let target: Vector3 | null = null
      let radius = 0
      let enemy: Unit | null = null
      let prey: Local | null = null
      let turret: Turret | null = null
      let best = 99
      if (this.hostileToPlayer(u.faction)) {
        const d = this.arc(u.dir, playerDir, R)
        // Düşen mürettebat seni arar (uzaktan da gelir); üs askerleri yakındaysa saldırır.
        if (d < (u.fallen || u.hunter ? 90 : u.guard ? 9 : 12)) {
          best = d
          kind = 'player'
          target = playerDir
          radius = PLAYER_RADIUS
        }
      }
      for (const v of list) {
        if (!v.alive || v.faction === u.faction || this.pacted(u.faction, v.faction)) continue
        // Barıştaki ırkla ekibin ve onların askerleri kendiliğinden kapışmaz (ekibe "Saldır" dersen barış bozulur).
        if (u.squad && !v.invader && !this.hostileToPlayer(v.faction) && this.squadOrder !== 'saldir') continue
        // Müttefike "Saldır" emrinde bile dokunulmaz (önce ittifaktan ayrılmak gerekir).
        if (u.squad && !v.invader && this.allyOfMe(v.faction)) continue
        if (v.squad && !u.invader && !this.hostileToPlayer(u.faction)) continue
        const d = this.arc(u.dir, v.dir, R)
        // Yerleşimciler üssü savunmak için istilacıları uzaktan da fark eder.
        // Baskın ekibi daha uzağı görür; düşman yerleşimci baskıncıyı da istilacı gibi karşılar.
        let sight = !u.invader && (v.invader || v.squad) ? 34 : u.squad ? 22 : 10
        if (u.squad) sight = this.squadOrder === 'saldir' ? 40 : this.squadOrder === 'bekle' ? 15 : 22
        // Kara çatışmasının askerleri rakip tarafı gezegenin her yerinde bulur (aynı çatışmanın öteki tarafı).
        if (u.brawl && v.brawl === u.brawl) sight = 400
        else if (u.kind === 'worker') sight = 3 // işçi savaşmaz; yalnız dibine geleni iter
        else if (!u.invader && c && c.owner === u.faction && sight > 10) {
          const ord = c.order ?? 'serbest'
          if (ord === 'hucum') sight = 60
          else if (ord === 'arka') {
            // Taret arkası: yalnız üsse yaklaşanı karşılar.
            if (!coreDir || this.arc(v.dir, coreDir, R) > 20) sight = 0
          }
        }
        // Akıllı hedef: yaralıyı bitir, şu an vuranı ve uzaktan atanı önce seç (görüş menzili gerçek uzaklıkla).
        const score = d * (0.55 + 0.45 * (v.hull / Math.max(1, v.hullMax))) - (v.attack > 0 ? 1.5 : 0) - (v.spec.reach > 6 ? 1 : 0)
        if (d < sight && score < best) {
          best = score
          kind = 'unit'
          enemy = v
          target = v.dir
          radius = v.spec.radius
        }
      }
      const wildLand = !c && u.invader && originLook(u.faction).id !== nativeLook(planet.def).id
      if ((u.squad || u.raider || wildLand) && !peaceful) {
        for (const local of this.locals) {
          if (!local.alive || (local.friendly && u.squad)) continue
          const d = this.arc(u.dir, local.home, R)
          if (d < (u.raider ? 400 : u.squad ? 30 : 26) && d < best) {
            best = d
            kind = 'local'
            prey = local
            enemy = null
            target = local.home
            radius = 0.8
          }
        }
      }
      // Emirler kesin: "Bekle"de ekip mevzisinden ayrılmaz (yalnız yanına gelene vurur), "Takip"te seni izler;
      // üsse (taret, çekirdek) yalnız "Saldır" (7) emriyle gider.
      const squadHolds = u.squad && this.squadOrder !== 'saldir'
      const holdLim = this.squadOrder === 'bekle' ? 9 : 16
      if (squadHolds && ((kind === 'unit' && enemy && this.arc(u.dir, enemy.dir, R) > holdLim) || (kind === 'local' && prey && this.arc(u.dir, prey.home, R) > holdLim))) {
        kind = 'none'
        enemy = null
        prey = null
        target = null
        best = 99
      }
      if (!squadHolds && (u.invader || u.squad) && c && coreDir && u.faction !== c.owner && !(u.squad && this.allyOfMe(c.owner))) {
        // Savunmacı kalmadıysa ekip kalan taretlere yürür (hepsi düşünce üs teslim olur; çekirdeği yıkmak yerine).
        const noDef = u.squad && kind === 'none' && !list.some((x) => x.alive && !x.invader && !x.squad && x.colonyId === c.planetId && x.faction === c.owner && x.kind !== 'worker')
        for (const t of c.turrets) {
          if (!t.alive) continue
          const td = this.worldDir(t.dir, planet, vJ2)
          const d = this.arc(u.dir, td, R)
          if ((d < 11 || noDef) && d < best) {
            best = d
            kind = 'turret'
            turret = t
            enemy = null
            target = this.tmpTurretDir.copy(td)
            radius = TURRET_RADIUS
          }
        }
        // Baskın ekibi uzaktaki çekirdeğe tek başına yürümez; oyuncu yaklaştırınca hücum eder.
        if (kind === 'none' && (!u.squad || this.squadOrder === 'saldir')) {
          kind = 'core'
          target = coreDir
          radius = CORE_RADIUS
        }
      }
      let moving = false
      if (kind === 'none' && u.squad) {
        // Baskın ekibi boştayken oyuncunun peşinden gelir; "Bekle" emrinde mevzisinde durur.
        const anchor = this.squadOrder === 'bekle' && this.squadHold ? this.squadHold : playerDir
        const gap = this.arc(u.dir, anchor, R)
        if (gap > 4.5) {
          // Takipte seninle aynı hızda yürürler (geride kalmazlar); yakında yavaşlar.
          const pace = 9.5 * Math.max(0.75, planet.def.move) * footTrait(this.originId).speed
          const sp = gap > 6 ? Math.max(u.spec.speed * 1.25, pace * (gap > 14 ? 1.4 : 1.08)) : Math.max(u.spec.speed * 0.9, pace * 0.6)
          this.slideToward(u.dir, anchor, sp * dt, R)
          moving = true
          vK.copy(anchor).addScaledVector(u.dir, -u.dir.dot(anchor))
          if (vK.lengthSq() > 1e-8) {
            vK.normalize()
            vL.crossVectors(u.dir, vK).normalize()
            u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
          }
        }
        if (moving) this.blockDir(u.dir, planet, u.spec.radius)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0, false, u.attack)
        continue
      }
      if (kind === 'none' && u.kind === 'worker' && c && coreDir && c.owner === u.faction) {
        this.workerTick(u, c, planet, coreDir, dt)
        continue
      }
      if (kind === 'none') {
        // Yerleşimci: üssün çevresinde dolaşır.
        if (!u.invader && coreDir) {
          const home = coreDir
          if (!u.goal) u.goal = new Vector3()
          const ord = c && c.owner === u.faction ? (c.order ?? 'serbest') : 'serbest'
          if (ord !== 'serbest' && ord !== 'hucum' && c) {
            this.formationGoal(u, c, planet, coreDir, ord, u.goal)
          } else if (u.phase > 1e8 || u.goal.lengthSq() < 0.5 || this.arc(u.dir, u.goal, R) < 1.2) {
            // Askerler sahadaki işçilere eşlik eder; yoksa üssün çevresinde dolaşır.
            const escort = u.kind === 'settler' && Math.random() < 0.65 ? this.fieldWorker(u, planet, home) : null
            if (escort) this.offsetDir(escort, Math.random() * Math.PI * 2, 3 + Math.random() * 3, R, u.goal)
            else this.offsetDir(home, Math.random() * Math.PI * 2, 4 + Math.random() * 18, R, u.goal)
            u.phase = 0
          }
          if (this.arc(u.dir, u.goal, R) > 1.2) {
            this.slideToward(u.dir, u.goal, u.spec.speed * 0.45 * dt, R)
            moving = true
            vK.copy(u.goal).addScaledVector(u.dir, -u.dir.dot(u.goal))
            if (vK.lengthSq() > 1e-8) {
              vK.normalize()
              vL.crossVectors(u.dir, vK).normalize()
              u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
            }
          }
        }
        if (moving) this.blockDir(u.dir, planet, u.spec.radius)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed * 0.5 : 0, false, u.attack)
        continue
      }
      if (!target) continue
      const gap = this.arc(u.dir, target, R)
      const hold = u.spec.reach * 0.8 + radius + u.spec.radius
      const reach = u.spec.reach + radius + u.spec.radius
      // Yaralı savunmacı (can < %30) çekirdeğe çekilir ve orada toparlanır; sonra savaşa döner.
      const ownDef = !u.invader && !u.squad && !u.brawl && c && c.owner === u.faction && coreDir && u.kind !== 'worker'
      if (ownDef && coreDir && u.hull < u.hullMax * 0.3 && (kind === 'unit' || kind === 'player') && this.arc(u.dir, coreDir, R) > 5) {
        this.slideToward(u.dir, coreDir, u.spec.speed * dt, R)
        this.blockDir(u.dir, planet, u.spec.radius)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (this.animNow(u)) this.stepRig(u.rig, u.spec.speed, false, 0)
        continue
      }
      if (ownDef && coreDir && u.hull < u.hullMax && this.arc(u.dir, coreDir, R) < 7) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.04 * dt)
      // Uzaktan atan (nişancı, tükürük) dibine gelenden geri çekilip mesafe korur.
      const ranged = u.spec.reach > 6 && (kind === 'unit' || kind === 'player')
      if (ranged && gap < u.spec.reach * 0.45) {
        vO2.copy(u.dir).multiplyScalar(2).sub(target).normalize()
        this.slideToward(u.dir, vO2, u.spec.speed * 0.8 * dt, R)
        moving = true
      } else if (gap > hold) {
        this.slideToward(u.dir, target, u.spec.speed * dt, R)
        moving = true
      }
      if (moving) this.blockDir(u.dir, planet, u.spec.radius)
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
      vK.copy(target).addScaledVector(u.dir, -u.dir.dot(target))
      if (vK.lengthSq() > 1e-8) {
        vK.normalize()
        vL.crossVectors(u.dir, vK).normalize()
        u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
      }
      if (gap <= reach && u.cool <= 0) {
        u.cool = u.spec.cool
        u.attack = 0.35
        this.attackSound(u.rig, u.root.position, 0.8)
        if (Math.random() < 0.25) this.audio.voice(u.faction, 'attack', this.earGain(u.root.position) * 0.6)
        const ordMul = !u.invader && !u.squad && c && c.owner === u.faction ? (c.order === 'hucum' ? 1.3 : 1) : 1
        const dmg = u.squad
          ? Math.round(u.spec.dmg * 1.5 * this.skillDmgMul() * (this.squadCommander ? 1.25 : 1))
          : u.invader
            ? Math.round(u.spec.dmg * (1 + (c?.wave ?? 0) * 0.04))
            : Math.round(u.spec.dmg * (1 + 0.15 * ((c?.level ?? 1) - 1)) * ordMul * (u.dmgMul ?? 1))
        if (u.spec.reach > 6) {
          vM.copy(u.root.position).addScaledVector(u.dir, 1.4)
          if (kind === 'player') vL.copy(this.pos).addScaledVector(playerDir, 1)
          else this.surfacePos(target, planet, 1.5, vL)
          this.tracers.fire(vM, vL, u.spec.color, 0.14, 0.18)
        }
        if (u.squad && (kind === 'unit' || kind === 'turret' || kind === 'core') && !this.breakPeace(kind === 'unit' && enemy ? enemy.faction : c?.owner)) continue
        if (kind === 'player') this.footHurt(dmg)
        else if (kind === 'unit' && enemy) this.hitUnit(enemy, dmg, u.dir, planet, u.faction === this.originId, 'unit', this.unitLabel(u))
        else if (kind === 'local' && prey) this.hitLocal(prey, dmg, planet, u.dir, 'unit', !u.squad)
        else if (kind === 'turret' && turret && c) {
          turret.hull -= dmg
          this.surfacePos(target, planet, 1.5, vM)
          this.sparks.burst(vM, 0xffb15a, 6, 6, 0.9, target)
          if (turret.hull <= 0) this.destroyTurret(c, turret, planet)
        } else if (kind === 'core' && c) {
          c.hull -= dmg
          this.surfacePos(target, planet, 2.2, vM)
          this.sparks.burst(vM, 0xffb15a, 6, 7, 1, target)
          this.trauma = Math.min(0.6, this.trauma + 0.05)
          if (c.hull <= 0) {
            // Senin ekibin çekirdeği yıkarsa üs patlar (B ile kendin kurarsın); başka ırk yıkarsa alır.
            this.baseLost(c, planet, u.faction === this.originId ? null : u.faction)
            return
          }
        }
      }
      if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
    }
  },

  /** Üssünden uzakta çalışan bir işçi (eşlik edilecek). */
  fieldWorker(this: Game, u: Unit, planet: Planet, home: Vector3) {
    const R = planet.def.radius
    const list = this.units.filter((w) => w.alive && w.kind === 'worker' && w.colonyId === u.colonyId && w.job !== 'back' && this.arc(w.dir, home, R) > 12)
    return list.length ? list[Math.floor(Math.random() * list.length)].dir : null
  },

  /** İşçi: en yakın yataklardan birine yürür, kazar, yükü çekirdeğe taşır. */
  workerTick(this: Game, u: Unit, c: Colony, planet: Planet, coreDir: Vector3, dt: number) {
    const R = planet.def.radius
    let moving = false
    let target: Vector3 | null = null
    if (!u.job) u.job = 'go'
    const pack = u.root.userData.pack as Mesh | undefined
    if (u.job === 'go') {
      let dep = u.depKey ? planet.deposits.find((d) => d.key === u.depKey && d.left > 0) : undefined
      if (!dep) {
        const open = planet.deposits
          .filter((d) => d.left > 0)
          .map((d) => ({ d, gap: this.arc(this.worldDir(d.dir, planet, vJ2), coreDir, R) }))
          .filter((x) => x.gap < 260)
          .sort((a, b) => a.gap - b.gap)
          .slice(0, 3)
        dep = open.length ? open[Math.floor(Math.random() * open.length)].d : undefined
        u.depKey = dep?.key
      }
      if (dep) {
        target = this.worldDir(dep.dir, planet, this.tmpTurretDir)
        if (this.arc(u.dir, target, R) > 2.4) {
          this.slideToward(u.dir, target, u.spec.speed * 0.8 * dt, R)
          moving = true
        } else {
          u.job = 'dig'
          u.jobT = 3.2
        }
      } else {
        // Yatak kalmadı: çekirdeğe yığılmazlar; üssün çevresinde devriye gezerler (savunma halkası). Irk üssü
        // ekonomiden savunma duruşuna geçer.
        if (!this.mine(c) && c.posture !== 'savunma') c.posture = 'savunma'
        let goal = u.root.userData.patrol as Vector3 | undefined
        if (!goal || this.arc(u.dir, goal, R) < 1.5 || this.arc(goal, coreDir, R) > 30) {
          const wait = (u.root.userData.patrolT as number | undefined) ?? 0
          if (goal && wait > 0) {
            u.root.userData.patrolT = wait - dt
            target = goal
          } else {
            goal = this.offsetDir(coreDir, Math.random() * Math.PI * 2, 11 + Math.random() * 13, R, new Vector3())
            u.root.userData.patrol = goal
            u.root.userData.patrolT = 2 + Math.random() * 3
          }
        }
        if (goal && this.arc(u.dir, goal, R) >= 1.5) {
          target = goal
          this.slideToward(u.dir, goal, u.spec.speed * 0.45 * dt, R)
          moving = true
        }
      }
    } else if (u.job === 'dig') {
      const dep = planet.deposits.find((d) => d.key === u.depKey)
      u.jobT = (u.jobT ?? 0) - dt
      if (dep) target = this.worldDir(dep.dir, planet, this.tmpTurretDir)
      if (u.cool <= 0) {
        u.cool = 0.75
        u.attack = 0.35
        if (dep && this.animNow(u)) {
          this.surfacePos(target as Vector3, planet, 1.2, vM)
          this.sparks.burst(vM, dep.kind === 'ore' ? 0xffb43a : 0x6af0ff, 4, 4, 0.6, target as Vector3)
        }
      }
      if ((u.jobT ?? 0) <= 0) {
        if (!dep || dep.left <= 0) {
          u.job = 'go'
          u.depKey = undefined
        } else {
          u.carry = dep.kind
          // Her iki taşımada bir yatak bir birim azalır (oyuncuya da kaynak kalsın).
          if (Math.random() < 0.5) {
            dep.left -= 1
            this.mined.set(dep.key, dep.left)
            if (dep.left <= 0) {
              dep.obj.visible = false
              this.regrow.set(dep.key, this.clockT + 300)
              u.depKey = undefined
            }
          }
          u.job = 'back'
        }
      }
    } else {
      target = coreDir
      if (this.arc(u.dir, coreDir, R) > CORE_RADIUS + 2.4) {
        this.slideToward(u.dir, coreDir, u.spec.speed * 0.7 * dt, R)
        moving = true
      } else {
        if (this.mine(c)) {
          if (u.carry === 'crystal') {
            this.crystal += 1
            this.workerHaul.crystal += 1
          } else {
            this.ore += 2
            this.workerHaul.ore += 2
          }
        } else c.store = (c.store ?? 0) + 3
        u.carry = null
        u.job = 'go'
      }
    }
    if (pack) {
      pack.visible = Boolean(u.carry)
      if (u.carry) (pack.material as MeshBasicMaterial).color.setHex(u.carry === 'ore' ? 0xffb43a : 0x6af0ff).multiplyScalar(1.6)
    }
    if (target) {
      vK.copy(target).addScaledVector(u.dir, -u.dir.dot(target))
      if (vK.lengthSq() > 1e-8) {
        vK.normalize()
        vL.crossVectors(u.dir, vK).normalize()
        u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
      }
    }
    if (moving) this.blockDir(u.dir, planet, u.spec.radius)
    u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
    if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed * 0.8 : 0, false, u.attack)
  },

  /** Mobil performans: uzak birimlerin uzuv animasyonu her 3 karede bir, çok uzaktakiler her 6 karede bir işlenir. */
  animNow(this: Game, u: Unit) {
    const d2 = u.root.position.distanceToSquared(this.pos)
    if (d2 < 30 * 30) return true
    const every = d2 < 60 * 60 ? 3 : 6
    return (this.unitFrame + (u.seq ?? 0)) % every === 0
  },

  updateTurrets(this: Game, planet: Planet, c: Colony | null, dt: number) {
    if (!c) return
    const mine = this.mine(c)
    for (const t of c.turrets) {
      if (!t.alive || t.kind === 'hava') continue
      t.cool = Math.max(0, t.cool - dt)
      const td = this.worldDir(t.dir, planet, vJ)
      this.surfacePos(td, planet, 1.7, vK)
      let target: Unit | null = null
      const lv = turretLvlMul(t.lvl ?? 1)
      // Gözcü kulesi (sv4+) taret menzilini %25 artırır; seviye de menzili açar.
      const range = TURRET_RANGE * (c.level >= 4 ? 1.25 : 1) * (1 + 0.15 * ((t.lvl ?? 1) - 1))
      let best = range
      for (const u of this.units) {
        if (!u.alive || u.faction === c.owner) continue
        // Müttefik ve dost birliklere ateş edilmez.
        if (u.faction === this.originId ? (mine || !this.hostileToPlayer(c.owner)) : mine ? !this.hostileToPlayer(u.faction) : this.pacted(u.faction, c.owner)) continue
        const d = vK.distanceTo(u.root.position)
        if (d < best) {
          best = d
          target = u
        }
      }
      let atPlayer = false
      if (!mine && this.hostileToPlayer(c.owner)) {
        const d = vK.distanceTo(this.pos)
        if (d < Math.min(best, range * 0.8)) {
          best = d
          target = null
          atPlayer = true
        }
      }
      if (!target && !atPlayer) continue
      t.root.updateWorldMatrix(true, false)
      vL.copy(atPlayer ? this.pos : (target as Unit).root.position)
      t.root.worldToLocal(vL)
      const yaw = Math.atan2(vL.x, vL.z)
      let dy = yaw - t.head.rotation.y
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      t.head.rotation.y += dy * (1 - Math.exp(-12 * dt))
      if (t.cool > 0) continue
      t.cool = turretCooldown(c.level) * (atPlayer ? 1.4 : 1)
      const dmg = turretDamage(c.level) * lv * (c.posture === 'savunma' ? 1.25 : 1)
      if (atPlayer) {
        vM.copy(this.pos).addScaledVector(td, 1)
        this.tracers.fire(vK, vM, 0xff7a5a, 0.12, 0.14)
        this.audio.laser(true)
        this.footHurt(Math.round(dmg * 0.8))
        continue
      }
      const u = target as Unit
      vM.copy(u.root.position).addScaledVector(u.dir, 0.9)
      this.tracers.fire(vK, vM, 0xffd27a, 0.1, 0.12)
      this.audio.turret(mine, this.earGain(vK))
      this.hitUnit(u, Math.round(dmg), td, planet, mine, 'turret', mine ? 'Taretin' : 'Düşman tareti')
    }
  },

  separate(this: Game, planet: Planet, c: Colony | null) {
    const R = planet.def.radius
    const list = this.sepList
    list.length = 0
    const pd = vH2.copy(this.pos).sub(planet.pos).normalize()
    const playerStart = vJ2.copy(pd)
    list.push({ dir: pd, r: PLAYER_RADIUS, kind: 1 })
    if (c) {
      list.push({ dir: this.worldDir(c.dir, planet, this.sepCore), r: CORE_RADIUS, kind: 0 })
      c.turrets.forEach((t, i) => {
        if (!t.alive) return
        if (!this.sepTurrets[i]) this.sepTurrets[i] = new Vector3()
        list.push({ dir: this.worldDir(t.dir, planet, this.sepTurrets[i]), r: TURRET_RADIUS, kind: 0 })
      })
    }
    for (const local of this.locals) if (local.alive) list.push({ dir: local.home, r: 0.8, kind: 2 })
    for (const u of this.units) if (u.alive) list.push({ dir: u.dir, r: u.spec.radius, kind: 2 })
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]
          const b = list[j]
          if (a.kind === 0 && b.kind === 0) continue
          const gap = this.arc(a.dir, b.dir, R)
          const need = a.r + b.r
          if (gap >= need) continue
          const over = need - gap + 0.001
          const lo = a.kind <= b.kind ? a : b
          const hi = lo === a ? b : a
          if (lo.kind < hi.kind) this.slideAway(hi.dir, lo.dir, over, R)
          else {
            this.slideAway(a.dir, b.dir, over * 0.5, R)
            this.slideAway(b.dir, a.dir, over * 0.5, R)
          }
        }
      }
    }
    if (pd.dot(playerStart) < 0.9999999) this.pos.copy(planet.pos).addScaledVector(pd, R + this.footAlt)
  },

  updateGround(this: Game, dt: number) {
    const planet = this.footPlanet
    if (!planet) return
    this.hitCd = Math.max(0, this.hitCd - dt)
    this.sparks.update(dt)
    this.swing.update(dt)
    const controlsOpen = !this.dom.controls.classList.contains('hidden')
    const buildEdge = this.input.pressed('KeyB') || (this.input.touchBuild && !this.buildWas)
    const turretEdge = this.input.pressed('KeyT') || (this.input.touchTurret && !this.turretWas)
    const upgradeEdge = this.input.pressed('KeyE') || (this.input.touchUpgrade && !this.upgradeWas)
    this.upgradeWas = this.input.touchUpgrade
    this.skillCd = Math.max(0, this.skillCd - dt)
    this.skillT = Math.max(0, this.skillT - dt)
    const skillEdge = this.input.pressed('KeyG') || (this.input.touchSkill && !this.skillWas)
    this.skillWas = this.input.touchSkill
    if (skillEdge && !controlsOpen) this.useSkill(planet)
    const orderEdge = this.input.pressed('KeyY') || (this.input.touchOrder && !this.orderWas)
    this.orderWas = this.input.touchOrder
    if (orderEdge && !controlsOpen) this.toggleOrders()
    if (!controlsOpen) {
      // Yerde: 4/5/6 yanındaki ekip, 7/8/9/0 üssün dizilimi.
      for (let i = 0; i < 4; i++) if (this.input.pressed(COLONY_KEYS[i].code)) this.setColonyOrder(COLONY_ORDERS[i].id)
      for (let i = 0; i < 3; i++) if (this.input.pressed(`Digit${i + 4}`)) this.setSquadOrder(SQUAD_ORDERS[i].id)
    }
    const squadEdge = this.input.pressed('KeyK') || (this.input.touchSquad && !this.squadWas)
    this.squadWas = this.input.touchSquad
    if (squadEdge && !controlsOpen) this.squadAction()
    // Anıtın yanında E kaseti oynatır (gemi yanındaysa parça takmak için U).
    if (upgradeEdge && !controlsOpen && this.nearMemorial()) this.playMemorial()
    else if (upgradeEdge && !controlsOpen && this.nearParkedShip()) this.openUpgrades()
    this.buildWas = this.input.touchBuild
    this.turretWas = this.input.touchTurret
    if (!controlsOpen) {
      if (buildEdge) this.baseAction()
      if (turretEdge) {
        const shift = this.input.down('ShiftLeft') || this.input.down('ShiftRight')
        // Dokunmatik: eksik olan tür (hava savunma yoksa önce o).
        const cc = this.colonyHere(planet)
        const auto: TurretKind = cc && cc.turrets.some((t) => t.alive && (t.kind ?? 'kara') === 'kara') && !cc.turrets.some((t) => t.alive && t.kind === 'hava') ? 'hava' : 'kara'
        this.placeTurret(shift ? 'hava' : this.input.touchTurret ? auto : 'kara')
      }
    }
    const c = this.colonyHere(planet)
    if (c) {
      this.updateColonyWave(c, planet, dt)
      this.updateSettlers(c, planet, dt)
    }
    this.updateUnits(planet, this.colonyHere(planet), dt)
    this.uprightUnits()
    this.updateTurrets(planet, this.colonyHere(planet), dt)
    this.separate(planet, this.colonyHere(planet))
    this.paintCoreBar(this.colonyHere(planet))
  },

  /** Kendi üssünün yanında: K ekibi toplar ya da yerdeki ekibi koloniye geri bırakır. */
  squadAction(this: Game) {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    const ground = this.units.filter((u) => u.alive && u.squad)
    if (!c || !this.mine(c) || this.coreDistance(c, planet) > this.coreReach(c) * 2) {
      this.toast(ground.length ? `Ekibin seninle (${ground.length}). Bir gezegene in, yerlilere ve düşman üssüne saldırsınlar.` : 'Ekip toplamak için kendi üssünün çekirdeğine yaklaş (K).')
      return
    }
    // Üs doluysa K ekibi bırakmaz: üstteki askerlerden (komutan dahil) ekibe katar.
    const baseRoom = Math.max(0, Math.floor(this.capOf(c) - c.pop))
    if (ground.length && baseRoom > 0) {
      // Üs tavanı kadarı garnizona girer; sığmayan seninle kalır.
      const room = baseRoom
      const go = ground.slice(0, room)
      for (const u of go) {
        u.squad = false
        u.colonyId = c.planetId
        u.goal = null
      }
      c.pop += go.length
      const left = ground.length - go.length
      this.toast(left ? `Üs dolu (${this.capOf(c)} kişi): ${go.length} kişi garnizona girdi, ${left} kişi seninle kaldı. Üssü geliştir (B).` : `Ekip koloniye döndü. Nüfus ${Math.floor(c.pop)}/${this.capOf(c)}.`)
      return
    }
    const pool = this.units.filter((u) => u.alive && !u.invader && !u.squad && u.colonyId === c.planetId && u.faction === this.originId && u.kind !== 'worker')
    if (pool.length < 2) {
      this.toast(ground.length ? `Üs dolu (${this.capOf(c)} kişi) ve ekibe katılacak asker yok: ekibin seninle (${ground.length}).` : 'Ekip için üste en az 2 yerleşimci olmalı. Üssü yükselt, nüfus artsın.')
      return
    }
    const heroes = pool.filter((u) => isHero(u.kind)).slice(0, SQUAD_HEROES)
    const cmd = pool.filter((u) => u.kind === 'commander')
    const minions = pool.filter((u) => !isHero(u.kind) && u.kind !== 'commander')
    // Kışla (üs sv2+) ekip sınırını 2 artırır; komutan sınıra sayılmaz.
    const limit = Math.min(this.squadWant ?? this.crewCap(), this.crewCap()) - ground.length
    const room = Math.min(limit, pool.length - 1 - cmd.length)
    const pick = [...cmd, ...[...heroes, ...minions].slice(0, Math.max(0, room))]
    for (const u of pick) {
      u.squad = true
      u.colonyId = ''
      u.goal = null
    }
    c.pop = Math.max(0, c.pop - pick.filter((u) => u.kind !== 'commander').length)
    const h = pick.filter((u) => isHero(u.kind)).length
    this.questEvent('squad')
    this.toast(`Ekibin hazır: ${pick.length} kişi${h ? ` (${h} ana karakter)` : ''}. Gemine bin; indiğin gezegende yerlilere ve düşman üssüne saldırırlar.`)
    this.audio.collect()
  },

  /** Yerdeki ekip yeni kurulan karakola katılır; katılan sayısını döndürür. */
  joinSquad(this: Game, c: Colony) {
    const all = this.units.filter((u) => u.alive && u.squad)
    const crew = all.slice(0, Math.max(0, Math.floor(this.capOf(c) - c.pop)))
    for (const u of crew) {
      u.squad = false
      u.colonyId = c.planetId
      u.goal = null
    }
    c.pop += crew.length
    return crew.length
  },

  squadSize(this: Game) {
    if (this.layer === 'ship') return this.squad.length
    let n = 0
    for (const u of this.units) if (u.alive && u.squad) n++
    return n
  },

  disembark(this: Game, planet: Planet) {
    this.clearEscorts()
    this.landedCrew = this.squad.length
    if (this.squad.length) this.toast(`${planet.def.name}: ${this.squad.length} kişilik ekibinle indin. Kalkarken (L) kimlerin bineceğini, kimlerin kalacağını seçersin.`)
    if (!this.squad.length) return
    const R = planet.def.radius
    const me = vA.copy(this.pos).sub(planet.pos).normalize().clone()
    this.squad.forEach((m, i) => {
      const dir = this.offsetDir(me, (i / this.squad.length) * Math.PI * 2, 3.5 + (i % 2) * 1.5, R, new Vector3())
      const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
      u.squad = true
      u.hullMax = m.hullMax
      u.hull = Math.max(1, m.hull)
    })
    this.squad = []
  },

  /** Eşlik gemisi yok olur. İçindeki iki kişi: kara delikte ölür; bir gezegenin yakınındaysa düşer —
   *  yükseklik arttıkça ölme olasılığı artar; sağ kalanlar gezegende mahsur kalır, inince seni bulurlar. */
  loseEscort(this: Game, i: number, why: string, noSurvivors = false) {
    const e = this.escorts[i]
    if (!e) return
    const at = e.position.clone()
    this.fx.explosion(at, 0xff8a3a, 1.6)
    e.removeFromParent()
    this.disposeMats(e)
    this.escorts.splice(i, 1)
    this.escortAi.splice(i, 1)
    // Düşen gemideki ekip: o geminin taşıdığı kadar (en çok 5).
    const crew = this.squad.splice(0, Math.min(ESCORT_CREW, Math.max(0, this.squad.length - SHIP_CREW)))
    this.audio.boom()
    if (!crew.length) {
      this.toast(why)
      return
    }
    // En yakın inilebilir gezegen (uzay savaşı ayrı bir alanda olsa da savaşın başladığı yerin gezegeni sayılır).
    const from = this.pos
    let planet: Planet | null = null
    let alt = Infinity
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = from.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        planet = p
      }
    }
    if (noSurvivors || !planet || alt > 320) {
      this.toast(`${why} İçindeki ${crew.length} kişi uzayda kayboldu.`)
      this.feed('✖', `Eşlik gemisi düştü: ${crew.length} kişi öldü`, 'bad')
      return
    }
    const live = crew.filter(() => Math.random() < clamp(1.05 - alt / 260, 0.1, 0.9))
    const dead = crew.length - live.length
    if (live.length) {
      const dir = this.toLocal(vO1.copy(from).sub(planet.pos).normalize(), planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: live })
    }
    this.toast(`${why} Ekip ${planet.def.name}'a düştü: ${dead ? `${dead} kişi öldü` : 'herkes sağ'}${live.length ? `, ${live.length} kişi mahsur — inip kurtar.` : '.'}`)
    this.feed('⚑', `${planet.def.name}: ${live.length} mahsur ekip üyesi`, live.length ? 'bad' : 'bad')
  },

  crewFall(this: Game, at: Vector3, faction: OriginId, n: number) {
    let planet: Planet | null = null
    let alt = Infinity
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = at.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        planet = p
      }
    }
    if (!planet || alt > 320) return 0
    let live = 0
    for (let i = 0; i < n; i++) if (Math.random() < clamp(1.05 - alt / 260, 0.1, 0.9)) live++
    if (!live) return 0
    // Kendi türünün üssü varsa oraya sığınırlar.
    const c = this.colonies[planet.def.id]
    if (c && c.owner === faction && !this.mine(c)) {
      this.addPop(c, live)
      this.feed('⬇', `${live} ${factionName(faction)} mürettebatı ${planet.def.name} üssüne düştü`, 'info')
      return live
    }
    const dir = this.toLocal(vO1.copy(at).sub(planet.pos).normalize(), planet, new Vector3())
    this.fallen.push({ planetId: planet.def.id, universe: this.universeId, dir, faction, n: live })
    this.fx.column(vO2.copy(planet.pos).addScaledVector(vO1, planet.def.radius), vO1, 0xff9a5a, 18, 1.2, 0.8)
    this.feed('⬇', `${live} ${factionName(faction)} mürettebatı ${planet.def.name} yüzeyine düştü (yaralı)`, 'bad')
    if (this.layer === 'foot' && this.footPlanet === planet) this.spawnFallen(planet)
    return live
  },

  /** Düşen düşman mürettebatı: o gezegene inince (ya da oradaysan hemen) düştükleri yerde yarı canla belirir, saldırır. */
  spawnFallen(this: Game, planet: Planet) {
    const here = this.fallen.filter((f) => f.planetId === planet.def.id && f.universe === this.universeId)
    if (!here.length) return
    this.fallen = this.fallen.filter((f) => !here.includes(f))
    let n = 0
    for (const f of here) {
      const w = this.worldDir(f.dir, planet, new Vector3())
      for (let i = 0; i < f.n; i++) {
        const dir = this.offsetDir(w, Math.random() * Math.PI * 2, 1.5 + Math.random() * 3, planet.def.radius, new Vector3())
        const u = this.makeUnit(i % 3 === 2 ? 'brute' : 'runner', f.faction, true, null, planet, dir)
        u.hull = Math.max(1, u.hullMax * 0.5)
        u.fallen = true
        n++
      }
    }
    if (n) this.toast(`${n} düşman mürettebatı bu gezegene düşmüştü — yaralılar ama silahlılar!`)
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    baseAction(): void;
    nearTurret(c: Colony, planet: Planet, reach?: number): Turret;
    upgradeTurret(c: Colony, planet: Planet, t: Turret): void;
    placeTurret(kind?: TurretKind): void;
    callWave(): void;
    waveGap(c: Colony): number;
    pickAttacker(c: Colony): OriginId;
    drawTroops(fac: OriginId, want: number, uid: UniId): number;
    startWave(c: Colony): void;
    finishWave(c: Colony, planet: Planet): void;
    flipOwner(c: Colony, planet: Planet | null, owner: OriginId, transfer?: boolean): void;
    baseLost(c: Colony, planet: Planet, conqueror: OriginId | null): void;
    makeUnit(kind: UnitKind, faction: OriginId, invader: boolean, c: Colony | null, planet: Planet, dir: Vector3): Unit;
    spawnInvader(c: Colony, planet: Planet, kind: InvaderKind): void;
    spawnSettler(c: Colony, planet: Planet, kind: SettlerKind): void;
    updateSettlers(c: Colony, planet: Planet, dt: number): void;
    colonyPlan(c: Colony): {
        pop: number;
        heroes: number;
        workers: number;
        soldiers: number;
    };
    surrender(c: Colony, planet: Planet): void;
    besiege(colonyId: string): void;
    killUnit(u: Unit, planet: Planet, credit: boolean): void;
    hitUnit(u: Unit, dmg: number, from: Vector3, planet: Planet, credit: boolean, by?: HitBy, who?: string): void;
    earGain(at: Vector3): number;
    unitLabel(u: Unit): string;
    hitLocal(local: Local, dmg: number, planet: Planet, from?: Vector3, by?: HitBy, quiet?: boolean): void;
    updateColonyWave(c: Colony, planet: Planet, dt: number): void;
    updateUnits(planet: Planet, c: Colony | null, dt: number): void;
    fieldWorker(u: Unit, planet: Planet, home: Vector3): Vector3;
    workerTick(u: Unit, c: Colony, planet: Planet, coreDir: Vector3, dt: number): void;
    animNow(u: Unit): boolean;
    updateTurrets(planet: Planet, c: Colony | null, dt: number): void;
    separate(planet: Planet, c: Colony | null): void;
    updateGround(dt: number): void;
    squadAction(): void;
    joinSquad(c: Colony): number;
    squadSize(): number;
    disembark(planet: Planet): void;
    loseEscort(i: number, why: string, noSurvivors?: boolean): void;
    crewFall(at: Vector3, faction: OriginId, n: number): number;
    spawnFallen(planet: Planet): void;
  }
}
