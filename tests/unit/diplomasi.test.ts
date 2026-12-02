import { describe, expect, it } from 'vitest'
import { bump, friendly, newRelation, stance } from '../../src/diplomacy'

describe('ilişki durumları', () => {
  it('eşikler: savaş ≤ −30, gergin < 10, barış ≥ 10', () => {
    const r = newRelation()
    r.rel = -30
    expect(stance(r)).toBe('savaş')
    r.rel = 0
    expect(stance(r)).toBe('gergin')
    r.rel = 10
    expect(stance(r)).toBe('barış')
    expect(friendly(r)).toBe(true)
  })
  it('ilişki 55 altına düşünce ittifak, 25 altına düşünce ticaret biter', () => {
    const r = newRelation()
    r.rel = 70
    r.trade = true
    r.ally = true
    bump(r, -10)
    expect(r.ally).toBe(true)
    bump(r, -10)
    expect(r.ally).toBe(false)
    expect(r.trade).toBe(true)
    bump(r, -30)
    expect(r.trade).toBe(false)
  })
  it('ilişki −100…100 arasında kalır', () => {
    const r = newRelation()
    bump(r, 500)
    expect(r.rel).toBe(100)
    bump(r, -900)
    expect(r.rel).toBe(-100)
  })
})
