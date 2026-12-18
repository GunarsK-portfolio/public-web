import { describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
import { useForm } from './useForm'
import { required, email } from '../utils/validation'

const setup = (submit = vi.fn().mockResolvedValue(undefined)) => ({
  submit,
  form: useForm({
    fields: { name: '', email: '' },
    rules: { name: [required('Name')], email: [required('Email'), email] },
    submit,
  }),
})

describe('useForm', () => {
  it('shows no error before the first submit', () => {
    const { form } = setup()
    form.values.email = 'not-an-email'
    expect(form.errors.value).toEqual({ name: '', email: '' })
  })

  it('shows errors on submit, then clears each as it is fixed', async () => {
    const { form, submit } = setup()
    expect(await form.submit()).toBe(false)
    expect(form.errors.value).toEqual({ name: 'Name is required', email: 'Email is required' })
    expect(submit).not.toHaveBeenCalled()

    form.values.name = 'Kaladin'
    await nextTick()
    expect(form.errors.value.name).toBe('')
  })

  it('focuses the first invalid field', async () => {
    const { form } = setup()
    const element = document.createElement('form')
    element.innerHTML = '<input name="name"><input name="email">'
    document.body.append(element)
    form.form.value = element
    form.values.name = 'Kaladin'

    await form.submit()
    expect(document.activeElement).toBe(element.elements.namedItem('email'))
    element.remove()
  })

  it('sends the values and clears the form', async () => {
    const { form, submit } = setup()
    Object.assign(form.values, { name: 'Kaladin', email: 'k@bridge4.rs' })

    expect(await form.submit()).toBe(true)
    expect(submit).toHaveBeenCalledWith({ name: 'Kaladin', email: 'k@bridge4.rs' })
    expect(form.values).toEqual({ name: '', email: '' })
    expect(form.errors.value.name).toBe('')
  })

  it('keeps the values when sending fails', async () => {
    const { form } = setup(vi.fn().mockRejectedValue(new Error('offline')))
    Object.assign(form.values, { name: 'Kaladin', email: 'k@bridge4.rs' })

    await expect(form.submit()).rejects.toThrow('offline')
    expect(form.values.name).toBe('Kaladin')
    expect(form.sending.value).toBe(false)
  })
})
