import { fill, type Run } from '../run'
import type { ContentId } from '../world/level'

// A figure for each level
export type ByLevel = readonly [number, number, number, number, number]

// The experience each level needs, as the SRD has it
const THRESHOLDS: ByLevel = [0, 300, 900, 2700, 6500]
// The level the seal opens at
export const SEAL_LEVEL = 4
// For a room found, and for an object read for the first time: loot, coffee and the hoard are worth enough by themselves
export const FINDING = 50
export const readingOf = (content: ContentId | undefined) =>
  !content || ['loot', 'shrine', 'contact'].includes(content) ? 0 : 150

// What a level took, and what the next one takes, if there is one
export const spanOf = (level: number) => ({
  levelStart: THRESHOLDS[level - 1] ?? 0,
  levelEnd: THRESHOLDS[level],
})

const levelAt = (experience: number) => THRESHOLDS.filter((least) => experience >= least).length

// A new level fills both globes; tells whether there was one
export function gain(run: Run, experience: number): boolean {
  run.experience += experience
  const level = levelAt(run.experience)
  if (level === run.level) return false
  run.level = level
  fill(run)
  return true
}
