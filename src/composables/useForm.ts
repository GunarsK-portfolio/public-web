import { computed, reactive, ref } from 'vue'
import type { Rule } from '../utils/validation'

interface FormOptions<K extends string> {
  fields: Record<K, string>
  rules: Partial<Record<K, Rule[]>>
  // Sends the values; a rejection keeps them in the form
  submit: (values: Record<K, string>) => Promise<void>
}

// Errors show once the form is submitted, then clear as each field is fixed; never on blur
export const useForm = <K extends string>(options: FormOptions<K>) => {
  const values = reactive({ ...options.fields }) as Record<K, string>
  const submitted = ref(false)
  const sending = ref(false)
  // The <form>, to focus its first invalid field by name
  const form = ref<HTMLFormElement | null>(null)

  const keys = Object.keys(options.fields) as K[]

  const errors = computed(
    () =>
      Object.fromEntries(
        keys.map((key) => {
          const message = submitted.value
            ? ((options.rules[key] ?? []).map((rule) => rule(values[key])).find(Boolean) ?? '')
            : ''
          return [key, message]
        })
      ) as Record<K, string>
  )

  // True once sent; false when a field is invalid or a send is running
  const submit = async () => {
    if (sending.value) return false
    submitted.value = true
    const invalid = keys.find((key) => errors.value[key])
    if (invalid) {
      const field = form.value?.elements.namedItem(invalid)
      if (field instanceof HTMLElement) field.focus()
      return false
    }
    sending.value = true
    try {
      await options.submit({ ...values })
      Object.assign(values, options.fields)
      submitted.value = false
      return true
    } finally {
      sending.value = false
    }
  }

  return { form, values, errors, sending, submit }
}
