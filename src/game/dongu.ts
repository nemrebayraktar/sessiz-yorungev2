// Ana döngü, harita güncellemesi, giriş ve kamera (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Group, Mesh, SpriteMaterial, Vector3 } from 'three'
import { type Rig } from '../meshes'
import { ORIGINS, homeSystem, type UniId } from '../origins'
import { FEET } from '../creatures'
import { tickPlanet } from '../planets'
import { spinShip } from '../ships'
import { TIPS, type UpId, type Enemy, vA, vB, vC, vF, qA, SUN_FAR, vO4, vO5, AXIS_X, AXIS_Y, AXIS_Z, clamp, lerp, smoothstep, quatFromForward, shipForward, shipRight, shipUp, levelWings, stabilizeFull } from './shared'

export const donguMethods = {
  updateIntro(this: Game, dt: number) {
    this.introT += dt
    this.syncLine()
    if (this.introT > 5 && !this.bangPlayed) {
      this.bangPlayed = true
      this.audio.bang()
    }
    const flash = this.introT > 4.7 && this.introT < 6.3 ? Math.sin(clamp((this.introT - 4.7) / 1.5, 0, 1) * Math.PI) : 0
    this.dom.flash.style.opacity = String(flash)
    this.stepIntroParticles(dt)
    const p1 = smoothstep(12, 24, this.introT)
    const p2 = smoothstep(24, 36, this.introT)
    this.camera.position.set(lerp(lerp(0, 55, p1), 140, p2), lerp(lerp(12, 30, p1), 54, p2), lerp(lerp(86, 100, p1), 130, p2))
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(0, 0, 0)
    this.diskMat.uniforms.uAlpha.value = smoothstep(18, 26, this.introT)
    if (this.introT > 37.8) this.finishIntro()
  },

  updateTitle(this: Game, dt: number) {
    this.titleSpin += dt * 0.065
    const a = this.titleSpin
    this.camera.position.set(Math.cos(a) * 178, 58, Math.sin(a) * 168)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(0, 2, 0)
    this.diskMat.uniforms.uAlpha.value = 1
    if (this.mode === 'title' && this.skipLock <= 0 && this.input.pressed('Space') && this.dom.controls.classList.contains('hidden')) {
      this.openSelect()
    }
  },

  updateMap(this: Game, dt: number) {
    this.updatePlanets(dt)
    if (this.fall) {
      this.tickFall(dt)
      return
    }
    if (this.cine) {
      this.tickCine(dt)
      this.refreshHud()
      return
    }
    // Karşılaşma diyaloğu ya da fotoğraf modu açıkken dünya durur.
    const reading = this.readingOpen()
    if (this.holdPose || this.encounter || this.photo || this.briefing || reading) {
      if (this.encounter) this.encounterKeys()
      const ok = this.input.pressed('Enter') || this.input.pressed('Space') || this.input.pressed('NumpadEnter')
      if (this.briefing && ok) this.closeBriefing()
      else if (reading && ok) this.closeReading()
      if (this.layer !== 'foot') {
        this.visual.root.position.copy(this.pos)
        this.visual.root.quaternion.copy(this.quat)
      } else this.poseWalker()
      const sample = this.sampleTime(this.pos)
      this.tf = sample.tf
      this.worldScale = sample.worldScale
      this.refreshHud()
      return
    }
    this.questTick(dt)
    this.tickDiplo(dt)
    spinShip(this.visual.root, dt)
    for (const e of this.escorts) spinShip(e, dt)
    this.transitionLock = Math.max(0, this.transitionLock - dt)
    if (this.route && !this.isHome()) this.ambushCd -= dt
    if (this.route && !this.isHome() && this.ambushCd <= 0 && this.fleets.length < 2 && this.mode === 'map') {
      this.ambushCd = 32
      this.raiseAmbush()
    }
    if (this.layer === 'foot') this.updateFoot(dt)
    else {
      this.flight(dt, true)
      this.setFocus(this.pickFocus())
      this.updateLocals(dt)
      this.updateShipGround(dt)
    }
    this.updateGroundWar(dt)
    this.updateParties(dt)
    this.pumpCatalog()
    const sample = this.sampleTime(this.pos)
    this.tf = sample.tf
    this.worldScale = sample.worldScale
    const worldDt = dt * this.worldScale
    this.properTime += dt
    this.coordTime += worldDt
    this.accrueIncome(dt)
    this.scoreTick += dt
    if (this.scoreTick >= 3) {
      this.scoreTick = 0
      this.addScore(1)
    }
    this.grace = Math.max(0, this.grace - dt)
    this.gateWarnT = Math.max(0, this.gateWarnT - dt)
    // Eğitimde ev sistemi sakin: keşif gemisi görevine kadar gürültü filo çağırmaz.
    if (this.grace <= 0 && (!this.isHome() || this.tutorialAt('gate'))) this.checkBands()
    this.updateFleets(worldDt)
    this.updateWar(dt, worldDt)
    if (this.layer === 'ship') this.updateSkirmish(dt)
    this.updateEscorts(dt)
    this.keepHomePatrols(dt)
    this.updateLoot(dt)
    this.updateOutpostGuns(dt)
    this.updateFragments(worldDt)
    this.updateShots(dt)
    this.fragTimer += worldDt
    if (this.fragTimer > 6.5 && this.frags.filter((f) => f.alive).length < 12) {
      this.fragTimer = 0
      this.spawnFragment()
    }
    if (this.layer === 'ship' && this.pos.length() > this.mapLimit) this.edgeReturn(dt)
    this.edgeToastCd = Math.max(0, this.edgeToastCd - dt)
    if (this.hazards()) return
    if (this.tipsOn) {
      this.tipT -= dt
      if (this.tipT <= 0 && this.tipI < TIPS.length) {
        this.toast(TIPS[this.tipI])
        this.tipI++
        this.tipT = 6.2
      }
    }
    this.pollGear()
    // F: savaşta hedefe kilitlen (kilitliyken roketler güdümlü). Çatışmaya girmek için tuş yok: ateş etmen yeter.
    if (this.layer === 'ship' && this.input.pressed('KeyF') && this.fighting()) this.toggleLock()
    else if (this.layer === 'ship' && this.input.pressed('KeyF') && this.nearestFleet(160)) this.toast('Çatışma için ateş et (barıştaysanız barış bozulur). F savaşta hedefe kilitlenir; I ile konuşursun.')
    // I: iletişim. Yakındaki filoyla konuş (karşılaşma diyaloğu); savaş sırasında değil.
    const talkEdge = this.input.pressed('KeyI') || (this.input.touchTalk && !this.talkWas)
    this.talkWas = this.input.touchTalk
    if (this.layer === 'ship' && this.mode === 'map' && talkEdge && !this.fighting() && !this.encounter) {
      const near = this.nearestFleet(160)
      if (near && near.fleet.faction && near.fleet.state !== 'leave' && !near.fleet.gariban) this.openEncounter(near.fleet)
      else this.toast('Konuşacak filo yok (160 birim içinde olmalı).')
    }
    // Dokunmatik "Konuş" yalnız yakında konuşulabilir bir filo varken görünür (ana düğme sayısı az kalsın).
    const canTalk = this.layer === 'ship' && this.mode === 'map' && !this.fighting() && !this.encounter && Boolean(this.nearestFleet(160)?.fleet.faction)
    if (canTalk !== this.talkReady) {
      this.talkReady = canTalk
      document.body.classList.toggle('talk-ready', canTalk)
    }
    if (this.input.pressed('KeyU')) this.openUpgrades()
    // V: sessiz süzülme, T: tarama (gemide), O: diplomasi, P: fotoğraf modu.
    const silentEdge = this.input.pressed('KeyV') || (this.input.touchSilent && !this.silentWas)
    this.silentWas = this.input.touchSilent
    if (this.layer === 'ship' && silentEdge) this.toggleSilent()
    const scanEdge = (this.layer === 'ship' && this.input.pressed('KeyT')) || (this.input.touchScan && !this.scanWas)
    this.scanWas = this.input.touchScan
    if (scanEdge) this.scan()
    if (this.input.pressed('KeyO')) this.openDiplo()
    this.shipTactics(dt)
    this.raidTick(dt)
    this.botLaunch(dt)
    this.bomberTick(dt)
    this.oppTick(dt)
    this.autosave(dt)
    if (this.input.pressed('KeyP')) this.openPhoto()
    if (this.layer === 'ship' && (this.input.pressed('KeyC') || (this.input.touchCam && !this.camWas))) this.toggleCam()
    this.camWas = this.input.touchCam
    if (this.input.pressed('KeyN')) this.toggleRadar()
    if (this.layer === 'ship') this.useAbilities(dt)
    else {
      this.cd1 = Math.max(0, this.cd1 - dt)
      this.cd2 = Math.max(0, this.cd2 - dt)
    }
    this.updateWell(dt)
    this.audio.setMood(this.vis, this.tf)
    this.refreshHud()
  },

  updateCombat(this: Game, dt: number) {
    if (this.holdPose) {
      this.visual.root.position.copy(this.pos)
      this.visual.root.quaternion.copy(this.quat)
      for (const e of this.enemies) {
        e.root.position.copy(e.pos)
        e.root.quaternion.copy(e.quat)
      }
      this.refreshHud()
      return
    }
    this.combatTime += dt
    this.flight(dt, false)
    this.tf = 1
    this.worldScale = 1
    this.properTime += dt
    this.coordTime += dt
    this.scoreTick += dt
    if (this.scoreTick >= 3) {
      this.scoreTick = 0
      this.addScore(1)
    }
    if (this.pos.length() > 260) {
      const pull = this.pos.length() - 260
      this.vel.addScaledVector(this.pos, (-pull * 0.8 * dt) / this.pos.length())
    }
    for (const e of this.enemies) this.updateEnemy(e, dt)
    this.routCheck()
    this.updateEscorts(dt)
    this.updateShots(dt)
    this.updateGates(dt)
    if (this.input.pressed('KeyC')) this.toggleCam()
    if (this.input.pressed('KeyF') && this.canFlee()) this.flee()
    this.pollGear()
    this.useAbilities(dt)
    this.updateWell(dt)
    this.audio.setMood(this.vis, 1)
    this.refreshHud()
  },

  updateUpgrade(this: Game) {
    if (this.dom.controls.classList.contains('hidden')) {
      const keys: UpId[] = ['hull', 'shield', 'weapon', 'engine', 'stealth', 'rocket']
      keys.forEach((id, i) => {
        if (this.input.pressed(`Digit${i + 1}`)) {
          this.upSlot = id
          this.renderUpgrades()
        }
      })
      if (this.input.pressed('KeyR')) this.repairShip()
    }
    this.refreshHud()
  },

  flight(this: Game, dt: number, gravity: boolean) {
    this.steer(dt)
    if (this.forceAim && this.enemies.length) this.aimAssist(dt)
    const axes = this.axes(true)
    const move = Math.abs(axes.f) + Math.abs(axes.s) * 0.75 + Math.abs(axes.u) * 0.75
    // Takviye (Shift) yalnız ileri giderken: geri vitesle hızlanılmaz.
    this.boosting = axes.boost && move > 0.04 && axes.f >= 0
    if (this.silent && axes.boost) this.boosting = false
    const quiet = this.silent ? 0.24 : 1
    const thrust = 62 * this.engineMul * (this.boosting ? 2.35 : 1) * quiet
    const strafe = 40 * this.engineMul * (axes.boost && !this.silent ? 1.35 : 1) * quiet
    shipForward(this.quat, vA)
    shipRight(this.quat, vB)
    shipUp(this.quat, vC)
    const coast = move > 0.04 ? 0.05 : 0.2
    this.vel.multiplyScalar(1 - dt * coast)
    // Geri itiş ileri itişin üçte biri; geri hız gemi hız sınırının %30'unu geçmez.
    this.vel.addScaledVector(vA, axes.f * thrust * (axes.f < 0 ? 0.32 : 0.9) * dt)
    this.vel.addScaledVector(vB, axes.s * strafe * 0.9 * dt)
    this.vel.addScaledVector(vC, axes.u * strafe * 0.9 * dt)
    if (gravity) this.pullGravity(dt)
    this.powerT = Math.max(0, this.powerT - dt)
    this.applyHeat(dt)
    const cap = this.silent ? Math.min(this.speedCap(), 34) : this.speedCap()
    if (this.vel.length() > cap) this.vel.setLength(cap)
    // Burun yönü yeniden alınır: çekim/ısı hesapları vA'yı geçici olarak kullanıyor (eskiden hız patlıyordu).
    shipForward(this.quat, vO4)
    const back = this.vel.dot(vO4)
    const backCap = cap * 0.3
    if (back < -backCap) this.vel.addScaledVector(vO4, -back - backCap)
    this.pos.addScaledVector(this.vel, dt)
    this.visual.root.position.copy(this.pos)
    // Geri tepme: gemi gövdesi atışla bir an geri kayar, yayla yerine döner.
    if (this.recoil > 0.001) {
      this.visual.root.position.addScaledVector(vO4, -this.recoil * 0.7)
      this.recoil *= Math.exp(-14 * dt)
    }
    this.visual.root.quaternion.copy(this.quat)
    // Hasarlı gemi duman ve alev izi bırakır (her simülasyon adımında; çizimden bağımsız).
    vO5.copy(this.pos).addScaledVector(vO4, -1.6)
    this.damageTrail(this.playerSmoke, vO5, this.hull / this.hullMax, dt)

    const firing = (this.input.mouseDown || this.input.touchFire || this.autoFire) && this.fireCd <= 0
    let gain = 0
    if (firing && this.silent) {
      this.silent = false
      this.toast('Ateş ettin: sessiz süzülme bozuldu.')
    }
    if (move > 0.04) gain += (this.silent ? 1.1 : 16) * move * (this.boosting ? 2.15 : 1)
    if (firing) gain += this.weaponNoise()
    // Kendi sisteminde az, yabancı sistemde çok duyulursun.
    gain *= this.stealthMul * this.visMul()
    if (this.cloakT > 0) {
      this.cloakT -= dt
      gain *= 0.12
      this.vis = Math.max(0, this.vis - 12 * dt)
    }
    if (gain > 0.01) this.vis = Math.min(100, this.vis + gain * dt)
    const fade = this.silent ? 10 : this.isHome() ? 8 : this.visMul() < 1 ? 6.5 : 4.5
    if (gain <= 0.01 || this.silent) this.vis = Math.max(0, this.vis - fade * dt)
    this.tickVisNotice()
    this.tickScan(dt)

    this.fireCd = Math.max(0, this.fireCd - dt)
    if (firing) this.firePrimary()
    // Çarpma kalkanı (pasif): çok yaklaşan düşmana kalkan her 0,8 sn'de bir şimşekle çarpar.
    if (this.fighting()) {
      this.thornT -= dt
      if (this.thornT <= 0) {
        this.thornT = 0.8
        for (const e of this.enemies) {
          if (!e.alive || e.pos.distanceTo(this.pos) > 8) continue
          this.zap(this.pos, e.pos, 0x9adfff)
          this.hurtEnemy(e, 3 + this.up.shield * 2)
        }
      }
    }
    this.hitCd = Math.max(0, this.hitCd - dt)
    if (this.hitCd <= 0) this.shield = Math.min(this.shieldMax, this.shield + this.regenRate() * dt)
    if (this.isHome() && this.hitCd <= 0) this.hull = Math.min(this.hullMax, this.hull + 1.3 * dt)
    this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.6)
    this.visual.shieldMat.uniforms.uFlash.value = this.shieldFlash
    this.visual.shieldMat.uniforms.uLevel.value = this.shieldMax > 0 ? this.shield / this.shieldMax : 0
    const throttle = clamp(move, 0, 1) * (this.silent ? 0.25 : 1)
    const showPlume = throttle > 0.01 && this.camMode !== 'cockpit'
    this.visual.plumes.forEach((plume, i) => {
      plume.visible = showPlume
      plume.scale.y = 0.2 + throttle * (this.boosting ? 1.9 : 1.05)
      this.visual.plumeMats[i].opacity = showPlume ? 0.28 + throttle * 0.55 : 0
      this.visual.plumeMats[i].color.set(this.boosting ? 0xfff1e2 : 0xffc49a)
    })
    this.visual.engineLight.intensity = showPlume ? (this.boosting ? 12 : 5) * throttle : 0
    this.muzzleT -= dt
    const muz = this.visual.muzzle.material as SpriteMaterial
    this.visual.muzzle.visible = this.muzzleT > 0 && !this.visual.cockpit.visible
    muz.opacity = this.muzzleT > 0 ? 0.95 : 0
    this.audio.setThrust(throttle * (this.boosting ? 1.45 : 1))
    if (this.hull < 30 && !this.hullWarned) {
      this.hullWarned = true
      this.toast('Gövde kritik.')
    }
    if (this.hull > 55) this.hullWarned = false
  },

  steer(this: Game, dt: number) {
    const sens = 0.00185 * this.save.settings.sens
    const follow = 1 - Math.exp(-12 * dt)
    // Bak modu: gemi yavaşken fare/sürükleme gemiyi değil kamerayı döndürür.
    const lookEdge = this.input.touchLook && !this.lookWas
    this.lookWas = this.input.touchLook
    if (lookEdge) {
      this.lookMode = !this.lookMode
      this.toast(this.lookMode ? 'Bak modu: sürükleyerek gemini çevresinden izle. Tekrar bas ya da hızlan: kapanır.' : 'Bak modu kapandı.')
    }
    if (this.lookMode && (this.vel.length() > 8 || this.input.touchFire || this.input.mouseDown)) this.lookMode = false
    document.querySelector('[data-act="look"]')?.classList.toggle('lit', this.lookMode)
    if (this.orbitKey() && this.vel.length() < 8) {
      this.shipOrbitYaw -= this.input.mouseX * 0.004 * this.save.settings.sens
      this.shipOrbitPitch = clamp(this.shipOrbitPitch + this.input.mouseY * 0.004 * this.save.settings.sens, -1.1, 1.1)
      this.input.mouseX = 0
      this.input.mouseY = 0
    } else {
      this.shipOrbitYaw *= Math.exp(-4 * dt)
      this.shipOrbitPitch *= Math.exp(-4 * dt)
    }
    this.yawSm = lerp(this.yawSm, -this.input.mouseX * sens, follow)
    this.pitchSm = lerp(this.pitchSm, -this.input.mouseY * sens * (this.save.settings.invert ? -1 : 1), follow)
    const pitch = this.pitchSm
    let yaw = this.yawSm
    if (this.touchy() && this.input.stickX) {
      const dead = this.save.settings.stickDead
      const a = Math.abs(this.input.stickX)
      if (a > dead) yaw -= Math.sign(this.input.stickX) * ((a - dead) / (1 - dead)) * 1.7 * this.save.settings.stickSens * dt
    }
    // Q/E: basılı tutuldukça sürekli yuvarlanır (takla atarak uçulabilir). Otomatik düzleme yok.
    let roll = 0
    if (this.input.down('KeyQ') || this.input.touchRollL) roll += 2.8 * dt
    if (this.input.down('KeyE') || this.input.touchRollR) roll -= 2.8 * dt
    if (this.save.settings.easy && !roll) {
      qA.setFromAxisAngle(AXIS_Y, yaw)
      this.quat.premultiply(qA)
      qA.setFromAxisAngle(AXIS_X, pitch)
      this.quat.multiply(qA)
      // Kolay modda burun ~80°'den fazla dikleşmez: takla yok, ters dönme yok.
      shipForward(this.quat, vF)
      if (Math.abs(vF.y) > 0.985 && Math.sign(vF.y) === Math.sign(pitch)) {
        qA.setFromAxisAngle(AXIS_X, -pitch)
        this.quat.multiply(qA)
      }
      levelWings(this.quat, dt, 8)
    } else {
      qA.setFromAxisAngle(AXIS_Y, yaw)
      this.quat.multiply(qA)
      qA.setFromAxisAngle(AXIS_X, pitch)
      this.quat.multiply(qA)
      qA.setFromAxisAngle(AXIS_Z, roll)
      this.quat.multiply(qA)
    }
    // Burnu hedefe çeken yumuşak nişan yalnız kolay modda: normalde gemi tam baktığın yere bakar.
    if (this.enemies.length && !this.forceAim && this.save.settings.easy) this.softAim(dt)
    if (this.input.down('KeyR')) this.stabilizeT = 1.15
    if (this.stabilizeT > 0) {
      this.stabilizeT -= dt
      stabilizeFull(this.quat, dt)
    }
    this.quat.normalize()
  },

  aimAssist(this: Game, dt: number) {
    const target = this.enemies.find((e) => e.alive)
    if (!target) return
    const dist = vA.subVectors(target.pos, this.pos).length()
    vB.copy(target.pos).addScaledVector(target.vel, dist / 215)
    vC.subVectors(vB, this.pos)
    if (vC.lengthSq() < 1e-6) return
    vC.normalize()
    quatFromForward(qA, vC)
    this.quat.slerp(qA, 1 - Math.exp(-14 * dt))
  },

  softAim(this: Game, dt: number) {
    shipForward(this.quat, vA)
    let best: Enemy | null = null
    let bestDot = 0.95
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue
      vB.subVectors(enemy.pos, this.pos)
      const dist = vB.length()
      if (dist > 170 || dist < 0.5) continue
      vB.multiplyScalar(1 / dist)
      const dot = vA.dot(vB)
      if (dot > bestDot) {
        bestDot = dot
        best = enemy
      }
    }
    this.lockTarget = best
    if (!best) return
    vC.subVectors(best.pos, this.pos).normalize()
    quatFromForward(qA, vC)
    this.quat.slerp(qA, 1 - Math.exp(-2.2 * dt))
  },

  /** Yerinde uzay savaşı: canlı düşman gemisi var mı. */
  fighting(this: Game) {
    return this.enemies.some((e) => e.alive)
  },

  isHome(this: Game) {
    return this.universeId === homeSystem(this.originId)
  },

  foreignHome(this: Game, id: UniId) {
    if (id === homeSystem(this.originId)) return false
    return ORIGINS.some((origin) => homeSystem(origin.id) === id)
  },

  raiseAmbush(this: Game) {
    this.ambushes += 1
    this.ambushCd = 32
    const at = this.pos.clone().add(new Vector3(36, 8, -28))
    this.spawnFleet(2, 1, at, 'hunt')
    this.toast('Pusu. Bu sistemin avcıları yola çıktı.')
  },

  /** Kendi ekseninde dönüş: yüzey hızı sabit (~2,4 birim/sn). Sabit açısal hız büyük gezegenlerde
   * yüzeyi (ve üstündeki karakolları) saniyede 30–60 birim akıtıyordu. */
  spinRateOf(this: Game, radius: number) {
    return Math.min(0.12, 2.4 / Math.max(1, radius))
  },

  regrowDeposits(this: Game) {
    for (const [key, at] of this.regrow) {
      if (this.clockT < at) continue
      this.regrow.delete(key)
      this.mined.delete(key)
      for (const p of this.planets)
        for (const d of p.deposits)
          if (d.key === key) {
            d.left = d.kind === 'ore' ? 5 : 3
            d.obj.visible = true
            d.obj.scale.setScalar(1.7)
          }
    }
  },

  updatePlanets(this: Game, dt: number) {
    this.regrowT -= dt
    if (this.regrowT <= 0) {
      this.regrowT = 3
      if (this.regrow.size) this.regrowDeposits()
    }
    for (const planet of this.planets) {
      // Üstünde yürüdüğün gezegen kendi ekseninde dönmez: üs, taretler ve yürüyüş aynı zeminde kalır.
      const standing = this.layer === 'foot' && this.footPlanet === planet
      if (!standing) planet.spin += dt * planet.spinRate
      const a = this.clockT * planet.rate
      const x = planet.anchor.x
      const z = planet.anchor.z
      const c = Math.cos(a)
      const s = Math.sin(a)
      planet.mesh.position.set(x * c - z * s, planet.anchor.y, x * s + z * c)
      planet.mesh.rotation.y = planet.spin
      tickPlanet(planet.mesh, planet.mesh.children[0] as Mesh, SUN_FAR, this.clockT, dt)
    }
  },

  stepRig(this: Game, rig: Rig, speed: number, jumping: boolean, punch: number) {
    const moving = speed > 0.25 && !jumping
    const t = this.clockT + (rig.root.id % 17) * 0.37 // her gövde biraz farklı fazda
    const st = rig.style
    const freq = st === 'waddle' ? 3.4 : st === 'hop' ? 6.5 : st === 'purple' ? 4.6 : st === 'stalk' ? 2.8 : st === 'float' ? 3 : 8
    const amp = st === 'waddle' ? 0.38 : st === 'hop' ? 1.05 : st === 'stalk' ? 0.55 : st === 'float' ? 0.22 : 0.72
    const swing = moving ? Math.sin(t * freq) * amp : 0
    rig.legL.rotation.x = jumping ? -0.95 : swing
    rig.legR.rotation.x = jumping ? -0.95 : -swing
    const form = rig.root.userData.form as string | undefined
    // Paytak yürüyüş: bacaklar dışa açılır (eskiden içe dönüp çapraz duruyordu). Garibanlar aynen kalır.
    const pig = form === 'gariban' || form === 'garibanBoss'
    const splay = st !== 'waddle' ? 0 : pig ? 0.4 : -0.16
    rig.legL.rotation.z = splay
    rig.legR.rotation.z = -splay
    const punchK = punch > 0 && !form ? Math.sin(clamp(1 - punch / 0.36, 0, 1) * Math.PI) : 0
    const reach = st === 'stalk' ? 0.35 : 0 // Gölge kollarını hep biraz önde tutar
    rig.armL.rotation.x = jumping ? -1.2 : -swing * 0.8 - reach
    rig.armR.rotation.x = punchK > 0.04 ? -1.6 * punchK : jumping ? -1.2 : swing * 0.8 - reach
    rig.head.rotation.x = jumping ? -0.25 : 0
    rig.head.rotation.z = (st === 'waddle' || st === 'purple') && moving ? Math.sin(t * freq) * 0.18 : 0
    const hips = rig.hips
    if (hips) {
      const bounce = Math.abs(Math.sin(t * freq))
      let y = FEET
      if (st === 'hop') y += moving ? bounce * 0.3 : Math.abs(Math.sin(t * 2.2)) * 0.04
      else if (st === 'float') y += 0.26 + Math.sin(t * 2.1) * 0.08
      else if (moving) y += bounce * (st === 'stalk' ? 0.05 : 0.06)
      hips.position.y = y
      hips.rotation.x = st === 'stalk' ? 0.14 + (moving ? 0.08 : 0) : 0
      hips.rotation.z = st === 'waddle' && moving ? Math.sin(t * freq) * 0.12 : 0
      const breathe = 1 + Math.sin(t * 2.4) * 0.025
      hips.scale.set(1, breathe, 1)
    }
    // Taban poz: saldırı animasyonunun değiştirdiği eksenleri sıfırla.
    rig.armL.rotation.z = 0
    rig.armR.rotation.z = 0
    rig.armL.scale.set(1, 1, 1)
    rig.armR.scale.set(1, 1, 1)
    if (hips) {
      hips.rotation.y = 0
      hips.position.z = 0
    }
    if (punch > 0) this.attackPose(rig, clamp(1 - punch / 0.36, 0, 1))
    const cape = rig.root.userData.cape as Group[] | undefined
    if (cape) {
      // Kumaş: hıza göre arkaya savrulur, bölümden bölüme gecikmeli dalga ilerler; yanlara hafif salınır.
      const flare = moving ? 0.22 + Math.min(1, speed / 6) * 0.35 : 0.04
      cape.forEach((seg, k) => {
        const wave = Math.sin(t * (moving ? 6.5 : 2.2) - k * 0.95) * (moving ? 0.16 : 0.05) * (0.6 + k * 0.2)
        seg.rotation.x = (k === 0 ? flare : flare * 0.35) + wave
        seg.rotation.z = Math.sin(t * (moving ? 3.2 : 1.4) - k * 0.7) * (moving ? 0.05 : 0.02) * (k + 1) * 0.5
      })
    }
    const hair = rig.root.userData.hair as Group[] | undefined
    if (hair) {
      // Uzun ince saç: yürürken arkaya savrulur, dururken hafifçe dalgalanır.
      hair.forEach((h, k) => {
        if (h.userData.hx === undefined) h.userData.hx = h.rotation.x
        const sway = Math.sin(t * (moving ? 5.5 : 1.8) - k * 0.6) * (moving ? 0.08 : 0.03)
        h.rotation.x = (h.userData.hx as number) + (moving ? 0.18 + Math.min(1, speed / 6) * 0.2 : 0) + sway
      })
    }
    if (rig.wiggle) {
      rig.wiggle.forEach((obj, k) => {
        if (obj.userData.wz === undefined) obj.userData.wz = obj.rotation.z
        obj.rotation.z = (obj.userData.wz as number) + Math.sin(t * (moving ? 7 : 3) + k * 1.3) * (moving ? 0.22 : 0.1)
        // Tombiş kanatçıkları çırpar (yürürken ve saldırırken hızlı).
        if (obj.name === 'wing') {
          if (obj.userData.wy === undefined) obj.userData.wy = obj.rotation.y
          const side = (obj.userData.side as number) ?? 1
          obj.rotation.y = (obj.userData.wy as number) + side * Math.sin(t * (moving || punch > 0 ? 16 : 6)) * (moving || punch > 0 ? 0.55 : 0.2)
        }
      })
    }
    if (form === 'cherub') {
      // Bebek yürüyüşü: koca kafa iki yana sallanır ve başını sallar, gövde yalpalar; kollar hevesle öne açık,
      // dururken yavaşça nefes alıp etrafına bakar.
      const wob = Math.sin(t * freq * 1.25)
      rig.head.rotation.z = moving ? wob * 0.17 : Math.sin(t * 1.1) * 0.05
      rig.head.rotation.y = moving ? 0 : Math.sin(t * 0.6) * 0.35
      if (!punch) rig.head.rotation.x = jumping ? -0.25 : moving ? Math.abs(wob) * 0.1 - 0.04 : Math.sin(t * 1.7) * 0.04
      if (hips) hips.rotation.z = moving ? wob * 0.1 : 0
      if (punch <= 0) {
        const open = moving ? 0.55 + Math.sin(t * freq * 2.5) * 0.12 : 0.25 + Math.sin(t * 2) * 0.05
        rig.armL.rotation.z = open
        rig.armR.rotation.z = -open
        rig.armL.rotation.x = jumping ? -1.4 : moving ? -0.7 - swing * 0.3 : -0.2
        rig.armR.rotation.x = jumping ? -1.4 : moving ? -0.7 + swing * 0.3 : -0.2
      }
    }
  },

  /** Irka özgü saldırı: p = 0 (başlangıç) → 1 (bitiş). Kurulma (wind) ve vuruş (strike) eğrileri. */
  attackPose(this: Game, rig: Rig, p: number) {
    const form = rig.root.userData.form as string | undefined
    const hips = rig.hips
    const wind = p < 0.4 ? Math.sin((p / 0.4) * Math.PI * 0.5) * (p < 0.4 ? 1 : 0) : Math.max(0, 1 - (p - 0.4) / 0.2)
    const strike = p < 0.35 ? 0 : Math.sin(clamp((p - 0.35) / 0.65, 0, 1) * Math.PI)
    const both = (x: number) => {
      rig.armL.rotation.x = x
      rig.armR.rotation.x = x
    }
    switch (form) {
      case 'astronaut': // düz yumruk: geri çek, gövdeyi çevirip vur
        rig.armR.rotation.x = 0.8 * wind - 1.9 * strike
        rig.armL.rotation.x = 0.5 * strike
        if (hips) {
          hips.rotation.y = -0.35 * wind + 0.45 * strike
          hips.position.z = 0.15 * strike
        }
        break
      case 'colonist': // iki elle tepeden balyoz
        both(-2.8 * wind * (1 - strike) - 0.5 * strike)
        if (hips) hips.rotation.x = -0.15 * wind + 0.35 * strike
        break
      case 'shade': { // atılıp ısırır, pençeyle savurur
        if (hips) {
          hips.rotation.x += -0.15 * wind + 0.32 * strike
          hips.position.z = 0.4 * strike
        }
        rig.head.rotation.x = -0.45 * wind + 0.35 * strike
        const jaw = rig.head.getObjectByName('jaw')
        if (jaw) {
          if (jaw.userData.y0 === undefined) jaw.userData.y0 = jaw.position.y
          jaw.position.y = (jaw.userData.y0 as number) - 0.16 * wind * (1 - strike)
        }
        both(-1.4 * strike)
        rig.armL.rotation.z = 0.5 * strike
        rig.armR.rotation.z = -0.5 * strike
        break
      }
      case 'bighead': // kafa atar
        if (hips) {
          hips.rotation.x = -0.18 * wind + 0.3 * strike
          hips.position.z = 0.25 * strike
        }
        rig.head.rotation.x = -0.25 * wind + 0.45 * strike
        both(0.6 * strike)
        break
      case 'crystal': // dönerek keser
        if (hips) hips.rotation.y = p * Math.PI * 2
        rig.armL.rotation.z = 1.3 * Math.max(wind, strike)
        rig.armR.rotation.z = -1.3 * Math.max(wind, strike)
        break
      case 'belly': // göbekle iter
        if (hips) {
          hips.position.z = -0.15 * wind + 0.5 * strike
          hips.scale.set(1 + 0.18 * strike, 1 - 0.14 * strike + 0.06 * wind, 1 + 0.2 * strike)
          hips.rotation.x = -0.25 * wind + 0.1 * strike
        }
        both(0.5 * wind)
        break
      case 'sprout': // sarmaşık kırbaç: kol uzar ve yandan çarpar
        rig.armR.rotation.z = -1.5 * wind + 1.4 * strike
        rig.armR.rotation.x = -1.3 * strike
        rig.armR.scale.set(1, 1 + 1.1 * strike, 1)
        if (hips) hips.rotation.y = 0.3 * wind - 0.3 * strike
        break
      case 'golem': // iki yumrukla yeri döver
        both(-3.0 * wind * (1 - strike) - 0.4 * strike)
        if (hips) {
          hips.position.y += 0.22 * wind * (1 - strike)
          hips.rotation.x = 0.45 * strike
          hips.scale.set(1 + 0.12 * strike, 1 - 0.12 * strike, 1 + 0.12 * strike)
        }
        break
      case 'cherub': { // Tombiş: kocaman kafayla tos vurur, iki minik elle şaplak atar, havada zıplar
        if (hips) {
          hips.position.z = -0.12 * wind + 0.45 * strike
          hips.position.y += 0.3 * Math.sin(Math.min(1, p * 1.4) * Math.PI)
          hips.rotation.x = -0.3 * wind + 0.5 * strike
          hips.scale.set(1 + 0.12 * strike, 1 - 0.1 * strike + 0.08 * wind, 1 + 0.12 * strike)
        }
        rig.head.rotation.x = -0.4 * wind + 0.6 * strike
        rig.armL.rotation.x = -2.2 * wind * (1 - strike) - 0.6 * strike
        rig.armR.rotation.x = -2.2 * wind * (1 - strike) - 0.6 * strike
        rig.armL.rotation.z = 0.6 * wind
        rig.armR.rotation.z = -0.6 * wind
        break
      }
      case 'regal': // asasını kaldırıp büyü yapar, süzülür
        rig.armR.rotation.x = -2.6 * Math.max(wind, strike)
        rig.armL.rotation.x = -0.8 * strike
        rig.head.rotation.x = -0.25 * wind
        if (hips) hips.position.y += 0.25 * Math.max(wind, strike)
        break
      case 'yeti': // kükreyip iki kolla ezer
        both(-2.5 * wind * (1 - strike) - 1.1 * strike)
        rig.head.rotation.x = -0.5 * wind + 0.2 * strike
        if (hips) hips.rotation.x = -0.2 * wind + 0.4 * strike
        break
      case 'wild': // sıçrayıp pençeler
        if (hips) {
          hips.position.z = 0.55 * strike
          hips.position.y += 0.35 * Math.sin(strike * Math.PI * 0.5) * (1 - p)
          hips.rotation.x = -0.3 * wind + 0.4 * strike
        }
        both(-1.5 * strike - 0.4 * wind)
        break
      default:
        rig.armR.rotation.x = -1.6 * Math.sin(p * Math.PI)
    }
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    updateIntro(dt: number): void;
    updateTitle(dt: number): void;
    updateMap(dt: number): void;
    updateCombat(dt: number): void;
    updateUpgrade(): void;
    flight(dt: number, gravity: boolean): void;
    steer(dt: number): void;
    aimAssist(dt: number): void;
    softAim(dt: number): void;
    fighting(): boolean;
    isHome(): boolean;
    foreignHome(id: UniId): boolean;
    raiseAmbush(): void;
    spinRateOf(radius: number): number;
    regrowDeposits(): void;
    updatePlanets(dt: number): void;
    stepRig(rig: Rig, speed: number, jumping: boolean, punch: number): void;
    attackPose(rig: Rig, p: number): void;
  }
}
