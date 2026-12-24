import { vitalsOf } from '../game/rules/report'
import { startRun } from './run'

const vitals = vitalsOf(startRun('fighter'))

// A fighter at the start of a run, a little hurt
export const VITALS = { ...vitals, health: vitals.health - 7, experience: 50 }
