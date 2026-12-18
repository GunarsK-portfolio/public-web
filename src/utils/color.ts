// Hue (0-360), saturation and lightness (0-100) of #RGB or #RRGGBB; anything else is mid grey
const toHsl = (hex: string | undefined) => {
  const digits = hex?.replace(/^#/, '') ?? ''
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(full)
  if (!match) return { h: 0, s: 0, l: 50 }

  const [r = 0, g = 0, b = 0] = match.slice(1).map((pair) => parseInt(pair, 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l: l * 100 }

  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  // Sixths of the wheel, from whichever channel is strongest
  const sixths =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: sixths * 60, s: s * 100, l: l * 100 }
}

// Paints round the colour wheel, then by saturation, then by lightness
export const sortByHue = <T extends { colorHex?: string }>(paints: T[]) =>
  paints
    .map((paint) => ({ paint, hsl: toHsl(paint.colorHex) }))
    .sort((a, b) => a.hsl.h - b.hsl.h || a.hsl.s - b.hsl.s || a.hsl.l - b.hsl.l)
    .map(({ paint }) => paint)
