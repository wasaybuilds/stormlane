import { describe, expect, it } from 'vitest'
import { formatDuration, formatRate, toLocalInputValue } from './format'

describe('formatDuration', () => {
  it.each([
    [0, '0 min'],
    [59 * 60, '59 min'],
    [3600, '1 h'],
    [63_932, '17 h 46 min'],
    [3599, '1 h'],
  ])('formats %d seconds as %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected)
  })
})

describe('formatRate', () => {
  it('shows a dash for trace amounts', () => {
    expect(formatRate(0)).toBe('–')
    expect(formatRate(0.004)).toBe('–')
    expect(formatRate(0.25)).toBe('0.25')
  })
})

describe('toLocalInputValue', () => {
  it('formats local time for a datetime-local input', () => {
    expect(toLocalInputValue(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05T09:07')
  })
})
