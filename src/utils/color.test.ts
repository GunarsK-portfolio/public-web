import { describe, it, expect } from 'vitest'
import { sortByHue } from './color'

const names = (paints: { name: string }[]) => paints.map((paint) => paint.name)

describe('sortByHue', () => {
  it('orders paints round the colour wheel, reading #RGB as #RRGGBB', () => {
    const paints = [
      { name: 'blue', colorHex: '#00F' },
      { name: 'red', colorHex: '#ff0000' },
      { name: 'green', colorHex: '#00ff00' },
      { name: 'magenta', colorHex: '#ff00ff' },
    ]
    expect(names(sortByHue(paints))).toEqual(['red', 'green', 'blue', 'magenta'])
  })

  it('breaks a hue tie by saturation, then by lightness', () => {
    const paints = [
      { name: 'light red', colorHex: '#ff8080' },
      { name: 'dull red', colorHex: '#bf4040' },
      { name: 'dark red', colorHex: '#800000' },
    ]
    expect(names(sortByHue(paints))).toEqual(['dull red', 'dark red', 'light red'])
  })

  it('places a paint without a valid colour as mid grey', () => {
    const paints = [
      { name: 'white', colorHex: '#ffffff' },
      { name: 'none' },
      { name: 'black', colorHex: '#000000' },
      { name: 'bad', colorHex: 'red' },
    ]
    expect(names(sortByHue(paints))).toEqual(['black', 'none', 'bad', 'white'])
  })
})
