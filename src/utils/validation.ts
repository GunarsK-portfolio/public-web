// A field rule: the message for an invalid value, '' for a valid one
export type Rule = (value: string) => string

const EMAIL = /^[a-zA-Z0-9.+_-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

export const required =
  (fieldName: string): Rule =>
  (value) =>
    value.trim() ? '' : `${fieldName} is required`

// The length and format rules pass an empty value, which `required` covers
export const email: Rule = (value) =>
  !value || EMAIL.test(value) ? '' : 'Enter a valid email address'

// Counts characters as the APIs do, so an emoji is one, not two UTF-16 units
const lengthOf = (value: string) => [...value].length

export const minLength =
  (min: number): Rule =>
  (value) =>
    !value || lengthOf(value) >= min ? '' : `Must be at least ${min} characters`

export const maxLength =
  (max: number): Rule =>
  (value) =>
    lengthOf(value) <= max ? '' : `Must be at most ${max} characters`
