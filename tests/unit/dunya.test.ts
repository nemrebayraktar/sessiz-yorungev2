import { describe, expect, it } from 'vitest'
import { hashSeed, makeRng } from '../../src/worldgen'

describe('dünya üretimi', () => {
  it('aynı tohum aynı sayıları verir (sistemler her oyunda aynı)', () => {
    const a = makeRng(hashSeed('sessiz:gunes'))
    const b = makeRng(hashSeed('sessiz:gunes'))
    for (let i = 0; i < 20; i++) expect(a()).toBe(b())
  })
  it('farklı sistemlerin tohumu farklı', () => {
    expect(hashSeed('sessiz:gunes')).not.toBe(hashSeed('sessiz:avlu'))
  })
})
