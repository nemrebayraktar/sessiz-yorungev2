import type { OriginId } from './origins'
import type { Temper } from './races'

/* İttifak kuralları: savaşa çağrı, asker ödünç (fetih payı anlaşmalı) ve anlaşmanın sonu (pay, tazminat).
   Saf fonksiyonlar: durum game.ts'te. Her karar gerekçesiyle döner (diplomasi ekranında ve ırk geçmişinde yazılır). */

export type Party = OriginId

/** Savaşa çağrı: `from`, `foe` ile savaşta; müttefiki `to`yu yanına çağırır. Karar bir süre sonra (düşünür). */
export type WarCall = { id: number; from: Party; to: Party; foe: Party; t: number; made: number }

/** Asker ödünç anlaşması: `lender`, `borrower`a `troops` asker verir; borrower `need` fetih yapınca bunlardan
 *  biri lender'ındır. Süre dolarsa ve fetih eksikse lender tazminat ister. */
export type Contract = {
  id: number
  lender: Party
  borrower: Party
  troops: number
  need: number
  foe: Party | null
  state: 'ask' | 'offer' | 'travel' | 'active' | 'due' | 'done' | 'failed' | 'lost' | 'refused'
  /** Karar ya da yanıt beklerken geri sayım (sn). */
  t: number
  made: number
  start: number
  deadline: number
  /** Anlaşmadan sonra borrower'ın aldığı gezegenler (sırayla). */
  won: string[]
  /** Pay olarak istenen gezegen. */
  owed?: string
  sortie?: number
  /** Karşı teklif: lender daha sıkı şart istedi (need). */
  counter?: number
  note?: string
}

export const LOAN_TIME = 900
export const CALL_ANSWER = 75
export const DUE_ANSWER = 120

/** Savaşa çağrıya karar. Puan > 0 kabul. */
export function judgeCall(o: {
  kind: Temper
  rel: number
  myPower: number
  callerPower: number
  foePower: number
  myFree: number
  commonFoe: boolean
  pactWithFoe: boolean
  roll: number
}): { accept: boolean; why: string; score: number } {
  if (o.pactWithFoe) return { accept: false, why: 'Onlarla da anlaşmamız var; iki dosta birden kılıç çekmeyiz.', score: -3 }
  const win = (o.myPower + o.callerPower) / Math.max(1, o.foePower)
  let s = (o.rel - 45) / 60
  s += o.commonFoe ? 1.6 : 0
  s += Math.max(-1.2, Math.min(1.2, (win - 1.1) * 0.9))
  s += o.kind === 'saldırgan' ? 0.45 : o.kind === 'yayılmacı' ? 0.15 : o.kind === 'savunmacı' ? -0.15 : -0.3
  s -= o.myFree < 4 ? 0.7 : 0
  s += (o.roll - 0.5) * 0.9
  if (s > 0) return { accept: true, why: o.commonFoe ? 'Ortak düşmanımız: yanınızdayız.' : win > 1.6 ? 'Birlikte ezeriz. Geliyoruz.' : 'Söz sözdür. Geliyoruz.', score: s }
  const why = o.myFree < 4 ? 'Askerimiz az; kendi üslerimizi boşaltamayız.' : win < 0.9 ? 'Bu savaşı birlikte de kazanamayız.' : o.rel < 45 ? 'Size o kadar güvenmiyoruz.' : 'Bu bizim savaşımız değil.'
  return { accept: false, why, score: s }
}

/** Asker ödünç isteğine karar: kabul, ret ya da karşı teklif (daha az fetihte bir pay). */
export function judgeLoan(o: {
  kind: Temper
  greed: number
  rel: number
  trust: number
  lenderFree: number
  troops: number
  need: number
  borrowerPower: number
  foePower: number
  roll: number
}): { accept: boolean; counter?: number; offer?: number; why: string } {
  if (o.rel < 25) return { accept: false, why: 'Sana asker emanet edecek kadar güvenmiyoruz.' }
  if (o.lenderFree < 3) return { accept: false, why: 'Askerimiz az; verecek kimse yok.' }
  if (o.lenderFree < o.troops + 2) {
    const offer = Math.max(0, o.lenderFree - 2)
    if (offer >= 3) return { accept: false, offer, why: `Bu kadarını veremeyiz; en çok ${offer} asker.` }
    return { accept: false, why: 'Askerimiz az; kendi üslerimizi boşaltamayız.' }
  }
  const win = (o.borrowerPower + o.troops) / Math.max(1, o.foePower)
  if (win < 0.6 + (o.kind === 'tüccar' ? 0.12 : 0)) return { accept: false, why: 'Kazanamayacağın bir savaşa asker vermeyiz.' }
  // İstenen pay: kaç fetihte bir gezegen. Açgözlü ve az güvenen daha sık pay ister.
  const want = (o.troops / 12) * (1 + o.greed * 0.7) * (o.rel < 50 ? 1.25 : 1) * (o.trust < 40 ? 1.2 : 1) * (0.85 + o.roll * 0.3)
  const maxNeed = Math.max(2, Math.min(5, Math.floor(1 / Math.min(0.5, Math.max(0.15, want)))))
  if (o.need > maxNeed) return { accept: false, counter: maxNeed, why: `${o.troops} asker için ${maxNeed} fetihte bir gezegen isteriz.` }
  return { accept: true, why: o.kind === 'tüccar' ? 'Anlaştık. Hesap kitap şaşmasın.' : 'Askerlerimiz yola çıkıyor.' }
}

/** Pay zamanı: borrower (bot) payı verir mi? Güçlenen ve açgözlü olan bazen sözünden döner. */
export function judgeHonor(o: { kind: Temper; greed: number; rel: number; trust: number; ratio: number; roll: number }) {
  let s = 0.55 + (o.rel - 50) / 120 + (o.trust - 50) / 150 - o.greed * 0.35 - Math.max(0, o.ratio - 1.5) * 0.25
  s += o.kind === 'tüccar' ? 0.2 : o.kind === 'saldırgan' ? -0.1 : 0
  return s + (o.roll - 0.5) * 0.4 > 0.25
}

/** Tazminat: başarısız anlaşmada ölen/geri dönmeyen her asker için. */
export function compensation(troops: number) {
  return { energy: troops * 6, ore: Math.ceil(troops / 3) }
}
