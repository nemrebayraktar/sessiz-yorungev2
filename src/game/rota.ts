// Kapı ağı hesapları: saf fonksiyonlar (sahne ya da Game gerekmez; birim testleri tarayıcısız çalışır).
import { UNIVERSES, type UniId } from '../origins'

/** Her sistemin hedefe kaç kapı uzak olduğu (ulaşılamayan sistem haritada yok). */
export function gateDistances(goal: UniId): Map<UniId, number> {
  const dist = new Map<UniId, number>([[goal, 0]])
  const queue: UniId[] = [goal]
  while (queue.length) {
    const cur = queue.shift() as UniId
    for (const h of UNIVERSES[cur].holes) {
      if (h.kind !== 'worm' || !h.to || dist.has(h.to)) continue
      dist.set(h.to, (dist.get(cur) ?? 0) + 1)
      queue.push(h.to)
    }
  }
  return dist
}

/** from'dan hedefe en az kapıyla giden komşu sistemler (eşitse hepsi; ilk sıradaki varsayılan). */
export function gateOptions(from: UniId, goal: UniId): UniId[] {
  if (from === goal) return []
  const dist = gateDistances(goal)
  const here = dist.get(from)
  if (here === undefined) return []
  return UNIVERSES[from].holes.filter((h) => h.kind === 'worm' && h.to && dist.get(h.to) === here - 1).map((h) => h.to as UniId)
}

/** İki sistem arası kapı sayısı (-1: yol yok). */
export function hopCount(from: UniId, goal: UniId): number {
  return gateDistances(goal).get(from) ?? -1
}
