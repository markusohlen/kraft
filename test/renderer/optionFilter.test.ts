import { describe, expect, it } from 'vitest'
import { filterOptions, visibleChoice } from '../../src/renderer/src/optionFilter'

const options = [
  { value: 'develop', label: 'origin/develop' },
  { value: 'release/1.2.0', label: 'origin/release/1.2.0' },
  { value: 'main', label: 'origin/main' },
  { value: 'feature/KRA-12-login', label: 'origin/feature/KRA-12-login' }
]

describe('filtering options', () => {
  it('shows every option for an empty query', () => {
    expect(filterOptions(options, '')).toEqual(options)
    expect(filterOptions(options, '   ')).toEqual(options)
  })

  it('matches any part of the label, ignoring case', () => {
    expect(filterOptions(options, 'REL').map((option) => option.value)).toEqual(['release/1.2.0'])
    expect(filterOptions(options, 'kra-12').map((option) => option.value)).toEqual(['feature/KRA-12-login'])
  })

  it('needs every word to match, in any order', () => {
    expect(filterOptions(options, 'login feature').map((option) => option.value)).toEqual(['feature/KRA-12-login'])
    expect(filterOptions(options, 'login main')).toEqual([])
  })

  it('keeps the original order', () => {
    expect(filterOptions(options, 'origin/').map((option) => option.value)).toEqual(['develop', 'release/1.2.0', 'main', 'feature/KRA-12-login'])
  })
})

describe('the choice while filtering', () => {
  it('stays when it is still shown', () => {
    expect(visibleChoice('main', options)).toBe('main')
  })

  it('moves to the first shown option when it is filtered away', () => {
    expect(visibleChoice('main', filterOptions(options, 'rel'))).toBe('release/1.2.0')
  })

  it('is null when nothing is shown', () => {
    expect(visibleChoice('main', [])).toBeNull()
  })
})
