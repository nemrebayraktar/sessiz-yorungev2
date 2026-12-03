import { describe, expect, it } from 'vitest'
import { adaptResolution, type ResState } from '../../src/game/cozunurluk'

const run = (st: ResState, dt: number, frames: number) => {
  for (let i = 0; i < frames; i++) adaptResolution(st, dt)
}

describe('otomatik çözünürlük', () => {
  it('yavaş karede düşer ama 0,8 / tabanın %60 altına inmez', () => {
    const st = { pr: 1.5, prMax: 1.5, slow: 0, fastRun: 0 }
    run(st, 0.04, 5000)
    expect(st.pr).toBeGreaterThanOrEqual(0.9 - 1e-9)
    const lo = { pr: 1, prMax: 1, slow: 0, fastRun: 0 }
    run(lo, 0.04, 5000)
    expect(lo.pr).toBeGreaterThanOrEqual(0.8)
  })
  it('60 Hz ekranda (16,7 ms) rahatlayınca tam çözünürlüğe geri çıkar', () => {
    const st = { pr: 1.5, prMax: 1.5, slow: 0, fastRun: 0 }
    run(st, 0.04, 5000)
    expect(st.pr).toBeLessThan(1.5)
    run(st, 1 / 60, 60 * 40)
    expect(st.pr).toBeCloseTo(1.5)
  })
  it('kısa takılmalar çözünürlüğü düşürmez', () => {
    const st = { pr: 1.5, prMax: 1.5, slow: 0, fastRun: 0 }
    for (let i = 0; i < 600; i++) adaptResolution(st, i % 20 === 0 ? 0.04 : 1 / 60)
    expect(st.pr).toBe(1.5)
  })
})
