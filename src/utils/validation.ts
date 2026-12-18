// Required field rule for Naive UI forms
export const required = (fieldName: string, trigger = 'blur') => ({
  required: true,
  message: `${fieldName} is required`,
  trigger,
})

// Email rule for Naive UI forms; rejects common invalid patterns
export const email = (trigger = 'blur') => ({
  pattern: /^[a-zA-Z0-9.+_-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  message: 'Please enter a valid email address',
  trigger,
})

// Minimum length rule for Naive UI forms
export const minLength = (min: number, trigger = 'blur') => ({
  min,
  message: `Must be at least ${min} characters`,
  trigger,
})

// Validates a Naive UI form ref; true when it passes
export async function validateForm(
  formRef: { value: { validate: () => Promise<unknown> } | null } | null
) {
  if (!formRef?.value) return false
  try {
    await formRef.value.validate()
    return true
  } catch {
    return false
  }
}
