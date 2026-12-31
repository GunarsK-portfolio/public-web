export interface Random {
  // Both ends included
  int: (from: number, to: number) => number
  // Any number from the first up to the second
  between: (from: number, to: number) => number
  pick: <T>(items: readonly T[]) => T
  shuffle: <T>(items: readonly T[]) => T[]
  // True this share of the time
  chance: (share: number) => boolean
}

// Mulberry32: the same seed always gives the same level
export function createRandom(seed: number): Random {
  let state = seed >>> 0
  // From 0 up to 1
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1))
  const between = (from: number, to: number) => from + next() * (to - from)
  const pick = <T>(items: readonly T[]) => {
    if (!items.length) throw new Error('Nothing to pick from')
    return items[int(0, items.length - 1)] as T
  }
  const shuffle = <T>(items: readonly T[]) => {
    const rest = [...items]
    return items.map(() => rest.splice(int(0, rest.length - 1), 1)[0] as T)
  }
  const chance = (share: number) => next() < share
  return { int, between, pick, shuffle, chance }
}
