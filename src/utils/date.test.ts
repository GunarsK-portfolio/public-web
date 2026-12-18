import { describe, it, expect } from 'vitest'
import { formatDate, formatDateRange, yearsOfExperience } from './date'

describe('date utilities', () => {
  // ========================================
  // formatDate
  // ========================================

  describe('formatDate', () => {
    it('formats an ISO date as "Mon YYYY"', () => {
      expect(formatDate('2015-08-01')).toBe('Aug 2015')
      expect(formatDate('2023-12-15')).toBe('Dec 2023')
      expect(formatDate('2020-01-01')).toBe('Jan 2020')
    })

    it('reads a full ISO datetime', () => {
      expect(formatDate('2015-08-15T10:30:00Z')).toBe('Aug 2015')
    })

    it('is empty for a missing date', () => {
      expect(formatDate('')).toBe('')
      expect(formatDate(null)).toBe('')
      expect(formatDate(undefined)).toBe('')
    })

    it('is empty for a date it cannot read', () => {
      expect(formatDate('invalid-date')).toBe('')
      expect(formatDate('not-a-date')).toBe('')
    })
  })

  // ========================================
  // formatDateRange
  // ========================================

  describe('formatDateRange', () => {
    it('joins the start and end dates', () => {
      expect(formatDateRange('2015-08-01', '2020-06-01')).toBe('Aug 2015 - Jun 2020')
    })

    it('ends in "Present" when ongoing', () => {
      expect(formatDateRange('2015-08-01', null, true)).toBe('Aug 2015 - Present')
      expect(formatDateRange('2020-01-01', '2023-12-01', true)).toBe('Jan 2020 - Present')
    })

    it('is empty without a start date', () => {
      expect(formatDateRange('', '2020-06-01')).toBe('')
      expect(formatDateRange(null, '2020-06-01')).toBe('')
    })

    it('is empty for a start date it cannot read', () => {
      expect(formatDateRange('invalid', '2020-06-01')).toBe('')
    })

    it('leaves the end blank without an end date when not ongoing', () => {
      // When endDate is null and isOngoing is false, formatDate(null) returns ''
      expect(formatDateRange('2015-08-01', null, false)).toBe('Aug 2015 - ')
    })
  })

  describe('yearsOfExperience', () => {
    const today = new Date('2026-12-18T00:00:00Z')
    const jobs = (...starts: string[]) => starts.map((startDate) => ({ startDate }))

    it('counts whole years from the earliest start, in any order', () => {
      expect(yearsOfExperience(jobs('2022-03-01T00:00:00Z', '2019-02-01T00:00:00Z'), today)).toBe(7)
    })

    it('counts a year only once its anniversary has passed', () => {
      expect(yearsOfExperience(jobs('2019-12-18T00:00:00Z'), today)).toBe(7)
      expect(yearsOfExperience(jobs('2019-12-19T00:00:00Z'), today)).toBe(6)
    })

    it('is 0 without experience', () => {
      expect(yearsOfExperience([], today)).toBe(0)
    })
  })
})
