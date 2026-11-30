import type { OriginId } from './origins'

/* Irkların savaş profili: uzay savaşında nasıl saldırdıkları, gemilerinin görünüşü ve caydırıcı yetenekleri.
   İlk karşılaşmadaki tanıtım kartı, seçim ekranı ve düşman filosu kurulumu buradan okur. */

export type EnemyAttack = 'bolt' | 'homing' | 'goo' | 'well' | 'gate'

export type WarProfile = {
  /** Gelişmişlik: genç, gelişmiş, kadim. Caydırıcı yetenekler yalnız kadim/gelişmiş ırklarda. */
  tier: 'genç' | 'gelişmiş' | 'kadim'
  fleet: string
  tactic: string
  /** Sıradan gemilerin silah karışımı. */
  attacks: EnemyAttack[]
  /** Amiral gemisi kara delik açar (yalnız kadim). */
  well?: boolean
  /** Amiral gemisi geçit açıp takviye çağırır. */
  gate?: boolean
  deterrent?: string
  /** Gemi gövde rengi: savaşta hangi ırkla dövüştüğün renkten anlaşılır. */
  color: number
}

export const WAR: Record<OriginId, WarProfile> = {
  earth: { tier: 'genç', fleet: 'Gri, dengeli savaş uçakları.', tactic: 'Düz lazer ve güdümlü füze; avcı ve kalkanlı karışık.', attacks: ['bolt', 'homing'], color: 0xc8d0dc },
  mars: { tier: 'genç', fleet: 'Pas kırmızısı, kalın zırhlı gemiler.', tactic: 'Yakına gelir, ağır lazer yağdırır; zırhları sağlam.', attacks: ['bolt', 'bolt', 'homing'], color: 0xc4623a },
  proxima: { tier: 'gelişmiş', fleet: 'Obsidyen, sivri gölge gemiler.', tactic: 'Yapışkan zehir topları ve hızlı avcılar; seni yavaşlatıp kuşatır.', attacks: ['goo', 'bolt'], color: 0x5a4a7a },
  alpha: {
    tier: 'gelişmiş',
    fleet: 'Parlak gümüş diskler.',
    tactic: 'Güdümlü füze ve lazer. Amiral gemisi geçit açar: arkasından takviye gemiler çıkar.',
    attacks: ['homing', 'bolt'],
    gate: true,
    deterrent: 'Geçit: amiral gemisi savaşın ortasında takviye çağırır. Önce amirali düşür.',
    color: 0xd8e4f0,
  },
  trappist: { tier: 'gelişmiş', fleet: 'Işıyan kristal gemiler.', tactic: 'Uzaktan güdümlü kristal füzeler; bombacıları çok.', attacks: ['homing', 'homing', 'bolt'], color: 0x7ae0ff },
  k218: { tier: 'genç', fleet: 'Yüzgeçli, okyanus mavisi gemiler.', tactic: 'Jel topları ve yakın lazer; dağınık sürü halinde gelir.', attacks: ['goo', 'bolt', 'bolt'], color: 0x3a8ac8 },
  kepler186: { tier: 'genç', fleet: 'Canlı ağaç gövdeli gemiler.', tactic: 'Yavaş ama dayanıklı; kalkanlıları çok, lazerle dövüşür.', attacks: ['bolt', 'goo'], color: 0x6aa84a },
  gliese: { tier: 'gelişmiş', fleet: 'Lav damarlı kaya gövdeli ağır gemiler.', tactic: 'Ağır bombacılar ve güdümlü lav füzeleri; yavaş ama sert.', attacks: ['homing', 'bolt'], color: 0x8a3a1a },
  tombis: {
    tier: 'gelişmiş',
    fleet: 'Yuvarlak, altın kurdeleli beşik gemiler.',
    tactic: 'Kalabalık sürü: kalkanlı beşikler önde, arkadan tatlı ama sert ninni topları. Altın kuzenleri gibi süzülürler.',
    attacks: ['goo', 'homing', 'bolt'],
    color: 0xf6c6a0,
  },
  kepler452: {
    tier: 'kadim',
    fleet: 'Altın kaplı, süslü saray gemileri.',
    tactic: 'Kusursuz lazer ve füze. Amiral gemisi gerçek bir kara delik açar.',
    attacks: ['bolt', 'homing'],
    well: true,
    deterrent: 'Kara delik: amiral gemisi önünde bir kara delik açar; olay ufkuna düşen her gemi (sen, eşliğin, hatta kendileri) parçalanır. Uyarı gelince uzaklaş.',
    color: 0xe8c060,
  },
}

/* Irk karakteri: yapay zekânın neye öncelik verdiği ve ne sıklıkla hamle yaptığı (saniye).
   Saldırgan baskın ve gemiye, yayılmacı karakola, savunmacı tarete ve askere, tüccar zenginliğe ve ittifaka yatkın. */
export type Temper = 'saldırgan' | 'yayılmacı' | 'savunmacı' | 'tüccar'
export const CHARACTER: Record<OriginId, { kind: Temper; tempo: number; blurb: string }> = {
  earth: { kind: 'tüccar', tempo: 24, blurb: 'Ticaret ve ittifakla büyür; gerektiğinde savaşır.' },
  mars: { kind: 'savunmacı', tempo: 26, blurb: 'Zırhlı kaleler kurar, yurdunu bırakmaz; kaybettiğini geri ister.' },
  proxima: { kind: 'saldırgan', tempo: 20, blurb: 'Gölgeden vurur; zayıf gördüğü üssü hemen basar.' },
  alpha: { kind: 'tüccar', tempo: 24, blurb: 'Hesaplı: ittifak kurar, ancak kesin kazanacağı savaşa girer.' },
  trappist: { kind: 'yayılmacı', tempo: 20, blurb: 'Her boş gezegene kristal diker; hızla yayılır.' },
  k218: { kind: 'tüccar', tempo: 24, blurb: 'Sakin ve zengin; dalga yükselince sert vurur.' },
  kepler186: { kind: 'yayılmacı', tempo: 21, blurb: 'Kökleri sabırla her gezegene uzanır.' },
  gliese: { kind: 'saldırgan', tempo: 22, blurb: 'Yalnız güçlüler konuşur: sürekli savaş arar.' },
  kepler452: { kind: 'saldırgan', tempo: 18, blurb: 'Kadim ve hırslı: savaştığı ırkın yan kolonilerinden ana üssüne kadar her şeyini alır, kökünden kazır.' },
  tombis: { kind: 'savunmacı', tempo: 25, blurb: 'Yurduna bağlı; gülerek savunur, kuzenlerine yaslanır.' },
}
