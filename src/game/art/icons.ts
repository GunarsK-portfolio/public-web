import { stepAt } from '../iso'
import type { ActionId } from '../types'
import { BLOOD, FIRE, FROST, GOLD, INK, LEAF, MIST, STEEL, WOOD } from './palette'
import { Px } from './px'

export const ICON_SIZE = 16

// The type asks for one for each button
const ICONS: Record<ActionId, (px: Px) => Px> = {
  firebolt: (px) =>
    px
      .ellipse(8, 9, 4.5, 5, FIRE[0])
      .ellipse(8.3, 9.3, 3.2, 3.6, FIRE[1])
      .ellipse(8.6, 9.8, 2, 2.2, FIRE[2])
      .ellipse(8.8, 10, 1, 1, FIRE[3])
      .dots(5, 5, ['#'], FIRE[0])
      .dots(7, 3, ['#'], FIRE[1])
      .dots(11, 4, ['#'], FIRE[1])
      .dots(9, 2, ['#'], FIRE[2]),
  missile: (px) => {
    for (const [x, y] of [
      [3, 12],
      [7, 9],
      [3, 6],
    ] as const)
      px.line(x, y, x + 6, y - 4, FROST[1], 2).line(x + 5, y - 3, x + 7, y - 5, STEEL[3], 2)
    return px
  },
  shield: (px) =>
    px
      .polygon(
        [
          [8, 1],
          [14, 4],
          [14, 9],
          [8, 15],
          [2, 9],
          [2, 4],
        ],
        FROST[2]
      )
      .polygon(
        [
          [8, 3],
          [12, 5],
          [12, 9],
          [8, 13],
          [4, 9],
          [4, 5],
        ],
        FROST[0]
      )
      .line(8, 4, 8, 11, FROST[1])
      .line(5, 6, 11, 6, FROST[1]),
  step: (px) =>
    px
      .ellipse(8, 8, 6, 6, MIST[0])
      .ellipse(8, 8, 4.5, 4.5, MIST[1])
      .ellipse(9, 7, 3, 3, MIST[2])
      .ellipse(10, 6, 1.4, 1.4, STEEL[3])
      .dots(3, 13, ['#'], MIST[2])
      .dots(13, 3, ['#'], MIST[2]),
  fireball: (px) =>
    px
      .ellipse(8, 8, 7, 7, FIRE[0])
      .ellipse(8, 8, 5.5, 5.5, FIRE[1])
      .ellipse(8.5, 7.5, 3.8, 3.8, FIRE[2])
      .ellipse(9, 7, 2, 2, FIRE[3]),
  // A sword, its point up
  strike: (px) =>
    px
      .line(3, 13, 12, 4, STEEL[2], 2)
      .line(4, 12, 13, 3, STEEL[3])
      .line(2, 10, 6, 14, GOLD[0], 2)
      .line(2, 14, 3, 13, WOOD[0], 2),
  // A heart with a breath of green
  wind: (px) =>
    px
      .ellipse(5.5, 6, 3.2, 3.2, BLOOD[0])
      .ellipse(10.5, 6, 3.2, 3.2, BLOOD[0])
      .polygon(
        [
          [2.5, 7],
          [13.5, 7],
          [8, 14],
        ],
        BLOOD[0]
      )
      .ellipse(5, 5, 1.2, 1.2, BLOOD[1])
      .line(8, 2, 8, 6, LEAF[1])
      .line(6, 4, 10, 4, LEAF[1]),
  // A sword and the arc it sweeps
  cleave: (px) => {
    for (let i = 0; i < 7; i++) {
      const way = stepAt(i * 0.55 - 2.4)
      const at = (away: number) =>
        [Math.round(8 + way.x * away), Math.round(10 + way.y * away)] as const
      px.dots(...at(6), ['#'], STEEL[i % 2 ? 2 : 3]).dots(...at(5), ['#'], STEEL[1])
    }
    return px.line(8, 10, 13, 5, STEEL[2], 2).line(7, 11, 9, 9, GOLD[0], 2)
  },
  // A shoulder plate driving in, the rush behind it
  shove: (px) =>
    px
      .ellipse(10, 7.5, 5, 4.5, STEEL[0])
      .ellipse(9.6, 7, 4, 3.5, STEEL[1])
      .ellipse(8.6, 5.6, 1.6, 1, STEEL[2])
      .dots(8, 5, ['#'], STEEL[3])
      .polygon(
        [
          [5, 11],
          [15, 11],
          [14, 13],
          [6, 13],
        ],
        STEEL[0]
      )
      .line(6, 11, 14, 11, STEEL[2])
      .line(1, 5, 4, 5, STEEL[2])
      .line(0, 8, 4, 8, STEEL[3])
      .line(1, 11, 3, 11, STEEL[2]),
  surge: (px) =>
    px
      .polygon(
        [
          [9, 1],
          [4, 9],
          [8, 9],
          [6, 15],
          [12, 6],
          [8, 6],
          [10, 1],
        ],
        FIRE[2]
      )
      .polygon(
        [
          [9, 3],
          [6, 8],
          [9, 8],
          [8, 12],
          [11, 7],
          [8, 7],
        ],
        FIRE[3]
      ),
  potion: (px) =>
    px
      .dots(6, 1, ['####', '####', '####'], WOOD[1])
      .dots(7, 4, ['##', '##'], STEEL[1])
      .ellipse(8, 10.5, 5.5, 5, STEEL[1])
      .ellipse(8, 11, 4.5, 4, BLOOD[0])
      .ellipse(8, 9.5, 4.5, 1.5, BLOOD[1])
      .dots(6, 9, ['#'], STEEL[3]),
}

export const iconOf = (id: ActionId) => ICONS[id](new Px(ICON_SIZE, ICON_SIZE)).outline(INK).canvas
