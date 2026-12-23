import type { Random } from '../world/rng'

// So many dice of so many sides, and what is added to them
export interface Dice {
  count: number
  sides: number
  plus?: number
}

// times: how often the dice are thrown; what is added counts once
export function roll(random: Random, { count, sides, plus = 0 }: Dice, times = 1): number {
  let sum = plus
  for (let die = 0; die < count * times; die++) sum += random.int(1, sides)
  return sum
}

// As the SRD writes them: 1d10 + 3
export const written = ({ count, sides, plus }: Dice, times = 1) =>
  `${count * times}d${sides}${plus ? ` + ${plus}` : ''}`
