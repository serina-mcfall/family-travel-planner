import { describe, it, expect } from 'vitest'
import { nameKey } from './places'

describe('nameKey', () => {
  it('makes the same key for the same place however it is typed', () => {
    expect(nameKey('  Wellington ')).toBe('wellington')
    expect(nameKey('NEW   York')).toBe('new york')
    expect(nameKey('Napier\tCity')).toBe('napier city')
  })
})
