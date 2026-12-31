import { describe, expect, it } from 'vitest'
import { found } from '../../../__tests__/found'
import { put, startBosses } from '../../../__tests__/fight'
import type { Attack } from '../../rules/act'
import { ATTACKS } from '.'

const LONGEST = 8
// Until all that lies on the floor has gone
const STAYS = 5
const { blows, specials } = ATTACKS
const CASES = [...blows, ...specials].map((attack) => [attack.name, attack] as const)

// Both of them at it, and nothing after it
function begin(attack: Attack) {
  const { fight, boss, play } = startBosses(put('opinion', 14, 6), put('opinion', 7, 6))
  fight.stage.begin(boss, attack, specials.includes(attack))
  return { stage: fight.stage, boss, other: found(fight.monsters[1], 'other'), play }
}

describe.each(CASES)('opinion %s', (_, attack) => {
  it('takes both of them, and goes on without the one that falls', () => {
    const { boss, other, play } = begin(attack)
    expect(other.actor?.act).toBe(boss.actor?.act)
    play(1)
    other.enter('dead')
    play(0.5)
    expect(boss.actor).toBeDefined()
    expect(other.actor).toBeUndefined()
  })

  it('comes to its end whenever the other falls', () => {
    for (let at = 0.05; at < 4; at += 0.2) {
      const { stage, boss, other, play } = begin(attack)
      play(at)
      other.enter('dead')
      play(LONGEST - at)
      expect([boss.state, boss.lift]).toEqual(['chasing', 0])
      play(STAYS)
      expect(stage.things).toEqual([])
      expect(stage.isLively).toBe(false)
    }
  })
})
