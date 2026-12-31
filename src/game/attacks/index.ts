import type { Attacks } from '../rules/act'
import type { MonsterKind } from '../world/level'

// Each boss's are a chunk of their own, which comes with its level and not with the game
const CHUNKS = import.meta.glob<Attacks>('./*/index.ts', { import: 'ATTACKS' })
const chunkOf = (kind: MonsterKind) => CHUNKS[`./${kind}/index.ts`]

const loaded = new Map<MonsterKind, Attacks>()

export const attacksOf = (kind: MonsterKind) => loaded.get(kind)

// One without any of its own is always ready
export const hasAttacks = (kind: MonsterKind) => !chunkOf(kind) || loaded.has(kind)

export async function loadAttacks(kind: MonsterKind) {
  const attacks = await chunkOf(kind)?.()
  if (attacks) loaded.set(kind, attacks)
}
