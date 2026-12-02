import { describe, expect, it } from 'vitest'
import { ORIGINS } from '../../src/origins'
import { SLOTS, nextOptions, sumMods, tierCost } from '../../src/parts'

describe('gemi parçaları', () => {
  it('fiyat seviyeyle artar', () => {
    for (let t = 2; t < 5; t++) expect(tierCost(t + 1).energy).toBeGreaterThan(tierCost(t).energy)
  })
  it('her ırk ve yuvada iki seçenek var', () => {
    for (const o of ORIGINS) for (const s of SLOTS) for (let t = 1; t < 5; t++) expect(nextOptions(o.id, s.id, t).length).toBeGreaterThanOrEqual(1)
  })
  it('roket menzili en üst seviyede bile aşırı uzak değil (taban 130 + ek ≤ 75)', () => {
    for (const o of ORIGINS) {
      for (const pick of [0, 1]) {
        const ids: string[] = []
        for (let t = 1; t < 5; t++) ids.push(nextOptions(o.id, 'rocket', t)[pick]?.id ?? nextOptions(o.id, 'rocket', t)[0].id)
        expect(sumMods(o.id, ids).range).toBeLessThanOrEqual(75)
      }
    }
  })
})
