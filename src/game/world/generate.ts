import { carve } from './carve'
import { furnish } from './furnish'
import type { Level } from './level'
import { populate } from './populate'
import { createRandom } from './rng'
import { SETTINGS, type SettingId } from './settings'

export function generate(
  seed: number,
  setting: SettingId,
  { projects }: { projects: number }
): Level {
  const random = createRandom(seed)
  const carved = carve(random, SETTINGS[setting])
  const objects = furnish(random, SETTINGS[setting], carved, projects)
  const monsters = populate(random, SETTINGS[setting], carved)
  return { seed, setting, ...carved, objects, monsters }
}
