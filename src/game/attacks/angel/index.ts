import type { Attacks } from '../../rules/act'
import { CLEFT } from './cleft'
import { FIRES } from './fires'
import { LATE_BLOW } from './late'
import { POINT } from './point'

// The Deadline, an archangel with a spear
export const ATTACKS: Attacks = { blows: [POINT, LATE_BLOW], specials: [FIRES, CLEFT] }
