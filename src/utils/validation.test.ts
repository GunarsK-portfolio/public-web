import { describe, it, expect, vi } from 'vitest'
import { required, email, minLength, validateForm } from './validation'

describe('validation utilities', () => {
  // ========================================
  // required
  // ========================================

  describe('required', () => {
    it('should return rule with correct field name', () => {
      const rule = required('Email')
      expect(rule.required).toBe(true)
      expect(rule.message).toBe('Email is required')
      expect(rule.trigger).toBe('blur')
    })

    it('should use custom trigger', () => {
      const rule = required('Name', 'change')
      expect(rule.trigger).toBe('change')
    })
  })

  // ========================================
  // email
  // ========================================

  describe('email', () => {
    it('should return rule with email pattern', () => {
      const rule = email()
      expect(rule.pattern).toBeInstanceOf(RegExp)
      expect(rule.message).toBe('Please enter a valid email address')
      expect(rule.trigger).toBe('blur')
    })

    it('should use custom trigger', () => {
      const rule = email('change')
      expect(rule.trigger).toBe('change')
    })

    it('should match valid emails', () => {
      const rule = email()
      expect(rule.pattern.test('user@example.com')).toBe(true)
      expect(rule.pattern.test('user.name@domain.org')).toBe(true)
      expect(rule.pattern.test('user+tag@sub.domain.co')).toBe(true)
    })

    it('should reject invalid emails', () => {
      const rule = email()
      expect(rule.pattern.test('invalid')).toBe(false)
      expect(rule.pattern.test('missing@domain')).toBe(false)
      expect(rule.pattern.test('@nodomain.com')).toBe(false)
    })
  })

  // ========================================
  // minLength
  // ========================================

  describe('minLength', () => {
    it('should return rule with minimum length', () => {
      const rule = minLength(5)
      expect(rule.min).toBe(5)
      expect(rule.message).toBe('Must be at least 5 characters')
      expect(rule.trigger).toBe('blur')
    })

    it('should use custom trigger', () => {
      const rule = minLength(3, 'change')
      expect(rule.trigger).toBe('change')
    })
  })

  // ========================================
  // validateForm
  // ========================================

  describe('validateForm', () => {
    it('should return false if formRef is null', async () => {
      expect(await validateForm(null)).toBe(false)
    })

    it('should return false if formRef.value is null', async () => {
      expect(await validateForm({ value: null })).toBe(false)
    })

    it('should return true when validation passes', async () => {
      const validate = vi.fn().mockResolvedValue(undefined)
      expect(await validateForm({ value: { validate } })).toBe(true)
      expect(validate).toHaveBeenCalled()
    })

    it('should return false when validation fails', async () => {
      const validate = vi.fn().mockRejectedValue(new Error('Validation failed'))
      expect(await validateForm({ value: { validate } })).toBe(false)
    })
  })
})
