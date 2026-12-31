import type { Attacks } from '../../rules/act'
import { BENEATH } from './beneath'
import { RIFT } from './rift'
import { SCYTHES } from './scythes'
import { TRIO } from './trio'

// The Monolith, a golem of stone whose arms end in blades
export const ATTACKS: Attacks = { blows: [SCYTHES, TRIO], specials: [BENEATH, RIFT] }
