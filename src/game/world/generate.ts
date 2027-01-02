import { carve } from './carve'
import { furnish } from './furnish'
import type { BossKind } from './bosses'
import { keeperOf, type Level } from './level'
import { LAIRS } from './names'
import { populate } from './populate'
import { createRandom } from './rng'
import { SETTINGS, type SettingId } from './settings'

interface Wishes {
  projects: number
  // One he starts in front of, in a place that has it
  boss?: BossKind | undefined
}

export function generate(seed: number, setting: SettingId, { projects, boss }: Wishes): Level {
  const random = createRandom(seed)
  const carved = carve(random, SETTINGS[setting])
  // Nothing keeps him from a boss he came for
  if (boss) carved.seal = []
  const objects = furnish(random, SETTINGS[setting], carved, projects)
  const monsters = populate(random, SETTINGS[setting], carved, boss)
  const keeper = keeperOf(monsters)
  carved.lair.name = keeper && LAIRS[keeper.kind]
  return { setting, ...carved, objects, monsters }
}
