import { describe, it, expect } from 'vitest'
import { required, email, minLength, maxLength } from './validation'

describe('validation rules', () => {
  it('required names the field when it is blank', () => {
    expect(required('Email')('  ')).toBe('Email is required')
    expect(required('Email')('a')).toBe('')
  })

  it('email accepts addresses and rejects the rest', () => {
    for (const valid of ['user@example.com', 'user.name@domain.org', 'user+tag@sub.domain.co']) {
      expect(email(valid)).toBe('')
    }
    for (const invalid of ['invalid', 'missing@domain', '@nodomain.com']) {
      expect(email(invalid)).toBe('Enter a valid email address')
    }
  })

  it('minLength and maxLength bound the length', () => {
    expect(minLength(5)('abcd')).toBe('Must be at least 5 characters')
    expect(minLength(5)('abcde')).toBe('')
    expect(maxLength(3)('abcd')).toBe('Must be at most 3 characters')
    expect(maxLength(3)('abc')).toBe('')
  })

  it('counts an emoji as one character, as the APIs do', () => {
    expect(maxLength(3)('ab\u{1F600}')).toBe('')
    expect(minLength(3)('ab\u{1F600}')).toBe('')
  })

  it('leaves an empty value to required', () => {
    expect([email(''), minLength(5)('')]).toEqual(['', ''])
  })
})
