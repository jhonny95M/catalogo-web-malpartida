import { compactSoles, niceTicks } from './chart-scale'

describe('niceTicks', () => {
  it('returns 0..max on round steps covering the largest value', () => {
    expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4])
    expect(niceTicks(137)).toEqual([0, 50, 100, 150])
    expect(niceTicks(980)).toEqual([0, 250, 500, 750, 1000])
    expect(niceTicks(4200)).toEqual([0, 2000, 4000, 6000])
  })
})

describe('compactSoles', () => {
  it('abbreviates thousands', () => {
    expect(compactSoles(500)).toBe('S/ 500')
    expect(compactSoles(2500)).toBe('S/ 2.5k')
  })
})
