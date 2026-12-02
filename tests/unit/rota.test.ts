import { describe, expect, it } from 'vitest'
import { UNIVERSES, type UniId } from '../../src/origins'
import { gateDistances, gateOptions, hopCount } from '../../src/game/rota'

const ids = Object.keys(UNIVERSES) as UniId[]

describe('kapı ağı', () => {
  it('her kapı iki yönlü', () => {
    for (const a of ids)
      for (const h of UNIVERSES[a].holes)
        if (h.kind === 'worm' && h.to) expect(UNIVERSES[h.to].holes.some((x) => x.kind === 'worm' && x.to === a)).toBe(true)
  })
  it('her sistemden her sisteme yol var', () => {
    for (const a of ids) for (const b of ids) expect(hopCount(a, b)).toBeGreaterThanOrEqual(0)
  })
  it('Kızıl Sığ → Kepler-186: iki eşit yol (Proxima, Soluk), 2 kapı', () => {
    expect(hopCount('kizil', 'kepler186')).toBe(2)
    expect(new Set(gateOptions('kizil', 'kepler186'))).toEqual(new Set(['proxima', 'soluk']))
  })
  it('seçenekler hep hedefe bir adım yaklaştırır', () => {
    for (const a of ids)
      for (const b of ids) {
        if (a === b) continue
        const d = gateDistances(b)
        for (const o of gateOptions(a, b)) expect(d.get(o)).toBe((d.get(a) ?? 0) - 1)
      }
  })
})
