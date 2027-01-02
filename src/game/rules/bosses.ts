import type { BossKind } from '../world/bosses'

interface Boss {
  // The painted miniature it is made from, and the month that was painted, if known
  figure: string
  painted?: string
  // How it fights
  trick: string
  // What its attacks are called, where not as anyone's
  names?: Record<string, string>
  // Pixels of its frames no picture fills: on either side, at the top and at the bottom
  spare: readonly [sides: number, top: number, bottom: number]
}

export const BOSSES: Record<BossKind, Boss> = {
  reviewer: {
    figure: 'Plate armour, a white hood and cloak, and a red cross on the back.',
    painted: '2025-01',
    trick:
      'Turns every third bolt or blow back on you, and calls the dead of his order to charge across the hall.',
    names: { attack: 'Flail', attack2: 'Axe' },
    spare: [22, 50, 24],
  },
  opinion: {
    figure: 'Spiked steel, a skull mask on every side of the helm, an axe and a morningstar.',
    painted: '2025-03',
    trick:
      'Comes in twos. They strike from both sides, and beat an axe white-hot until burning steel scours the room.',
    names: { attack: 'Axe', attack2: 'Morningstar' },
    spare: [3, 2, 2],
  },
  check: {
    figure: 'Steel and white cloth, a hammer-headed staff and a burning censer.',
    trick:
      'Hammers the spot you stand on, and sends the burning censer after you as soon as you leave it.',
    names: { attack: 'Hammer', attack2: 'Censer' },
    spare: [2, 5, 0],
  },
  conflict: {
    figure: 'Teal skin, a sword in one hand and an axe in the other.',
    painted: '2025-09',
    trick: 'Cuts from one side, then from the other, leaps after you, and whirls across the room.',
    spare: [14, 31, 13],
  },
  creep: {
    figure: "A bat's head on a thin pale body, with wings taller than itself.",
    painted: '2024-11',
    trick: 'Hunts you from the air, and grows larger and hits harder the longer the fight lasts.',
    spare: [4, 12, 1],
  },
  monolith: {
    figure: 'Cracked stone over a burning core, with scythes for arms.',
    painted: '2026-02',
    trick:
      'Mows with both arms, dives through the floor to burst up under you, and falls apart into three Microservices.',
    names: { attack: 'Right swing', attack2: 'Left swing' },
    spare: [2, 4, 2],
  },
  angel: {
    figure: 'Blackened plate, a red bolt across one eye, six golden wings and a long steel spear.',
    painted: '2025-04',
    trick:
      'Comes down the line of its spear, drinks every flame in the room, and lets them go as one ring of fire.',
    names: { attack: 'Slash', attack2: 'Stab' },
    spare: [35, 17, 26],
  },
  dragon: {
    figure: 'Bones and torn purple wings, perched on a ruined tower.',
    painted: '2026-01',
    trick:
      'Sweeps the room with green fire, bites, and whips its tail at whoever stands close. Fire does it only half the harm.',
    spare: [3, 0, 5],
  },
}

// What an animation is called: as its sheet has it, where the boss has no name of its own for it
export const nameOf = (boss: BossKind, animation: string) =>
  BOSSES[boss].names?.[animation] ?? animation.charAt(0).toUpperCase() + animation.slice(1)

const PHOTOS = import.meta.glob<string>('../art/minis/*.avif', {
  eager: true,
  query: '?url',
  import: 'default',
})

// Three photos of each miniature
export const photosOf = (boss: BossKind) =>
  [1, 2, 3].map((id) => {
    const url = PHOTOS[`../art/minis/${boss}-${id}.avif`]
    if (!url) throw new Error(`${boss} has no photo ${id}`)
    return { id, url, caption: '' }
  })
