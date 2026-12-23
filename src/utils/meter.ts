// How much of something there is, as the page writes it
export const figureOf = (value: number, max?: number) =>
  max === undefined ? `${value}` : `${value} / ${max}`

// What tells a screen reader of a meter
export const meterOf = (name: string, value: number, max: number, min = 0) => ({
  role: 'meter',
  'aria-label': name,
  'aria-valuemin': min,
  'aria-valuenow': value,
  'aria-valuemax': max,
  'aria-valuetext': figureOf(value, max),
})
