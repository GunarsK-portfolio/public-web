// A label and value pair; one without a value shows nothing, its label included
export const hasValue = (field: { value?: unknown }) => Boolean(field.value)
