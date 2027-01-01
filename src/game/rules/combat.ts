import { lasts, limitsOf, type Run } from '../run'
import type { Random } from '../world/rng'
import { SHIELDED, SURGE } from './abilities'
import { CLASSES } from './classes'
import type { Monster } from './monster'
import type { MonsterKind } from '../world/level'
import { MONSTERS } from './monsters'

export type Harm = 'fire' | 'force' | 'blow'

// What a blow at the hero has to get through: his armour and Shield, only Shield, or nothing
export type Force = 'light' | 'heavy' | 'sure'

// Three light blows of four hit the lightest armour, 11, and each point above it takes a little off that
export const pastArmour = (run: Run) => 0.75 - 0.025 * (CLASSES[run.cls].armour - 11)
export const hitChance = (run: Run, force: Force = 'light') =>
  (force === 'light' ? pastArmour(run) : 1) * (lasts(run, 'shield') ? SHIELDED : 1)

// Gives back what a blow took off the hero, nothing when it missed; one that is sure never does
export function hurtHero(run: Run, damage: number, force: Force = 'light'): number {
  if (force !== 'sure' && !run.random.chance(hitChance(run, force))) return 0
  const taken = lasts(run, 'surge') ? Math.max(1, Math.round(damage * SURGE.damage)) : damage
  run.health = Math.max(0, run.health - taken)
  return taken
}

export const heal = (run: Run, health: number) => {
  run.health = Math.min(limitsOf(run).health, run.health + health)
}

// What such harm comes to for a monster of that kind
export const harmTo = (kind: MonsterKind, damage: number, harm: Harm) =>
  MONSTERS[kind].resists === harm ? Math.ceil(damage / 2) : damage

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
