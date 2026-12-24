import { lasts, limitsOf, type Run } from '../run'
import type { Random } from '../world/rng'
import { SHIELDED, SURGE } from './abilities'
import { CLASSES } from './classes'
import type { Monster } from './monster'
import { MONSTERS } from './monsters'

export type Harm = 'fire' | 'force' | 'blow'

// Three blows of four hit the lightest armour, 11, and each point above it takes a little off that
export const hitChance = (run: Run) =>
  (0.75 - 0.025 * (CLASSES[run.cls].armour - 11)) * (lasts(run, 'shield') ? SHIELDED : 1)

// Gives back what a blow took off the hero, nothing when it missed; what is sure never does
export function hurtHero(run: Run, damage: number, isSure = false): number {
  if (!isSure && !run.random.chance(hitChance(run))) return 0
  const taken = lasts(run, 'surge') ? Math.max(1, Math.round(damage * SURGE.damage)) : damage
  run.health = Math.max(0, run.health - taken)
  return taken
}

export const heal = (run: Run, health: number) => {
  run.health = Math.min(limitsOf(run).health, run.health + health)
}

// What a wound does to a monster: down is dead for a moment, and then up again
export function wound(
  random: Random,
  monster: Pick<Monster, 'kind' | 'health' | 'hasRisen'>,
  damage: number,
  harm: Harm
): 'hurt' | 'down' | 'dead' {
  monster.health = Math.max(0, monster.health - damage)
  if (monster.health > 0) return 'hurt'
  const rises = MONSTERS[monster.kind].rises && !monster.hasRisen
  if (!rises || (harm === 'fire' && random.chance(0.5))) return 'dead'
  monster.hasRisen = true
  return 'down'
}
