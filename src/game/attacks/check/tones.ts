import { scatterOf } from '../../art/bursts'
import { FIRE, STEEL } from '../../art/palette'
import { GROUNDS } from '../debris'

// Iron as it gets hot, from dark red to white
export const HEAT = ['#5c1a12', ...FIRE, STEEL[3]] as const
// A floor of each kind torn up and what lies under it, from dark to light; and black
export const EARTH = {
  ...GROUNDS,
  stone: ['#1c1420', '#2f2430', '#453740', '#5f5058', '#857682'],
} as const
export const PIT = '#0d0912'
// The third and the fourth of these in the light of the iron, and an edge that catches it
export const LIT = {
  soil: ['#674a30', '#a4703d'],
  wood: ['#944c2a', '#cd7337'],
  stone: ['#50393c', '#7f5746'],
} as const
export const GLINT = '#d8965a'

// Always the same for the same number, from 0 to 1: what is painted by it looks as if by chance
export const chanceOf = scatterOf(12.9898, 4.1, 43758.5)
