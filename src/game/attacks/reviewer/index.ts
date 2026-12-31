import type { Attacks } from '../../rules/act'
import { AXE_BLOW } from './axe'
import { EXECUTION } from './execution'
import { MACE_BLOW } from './mace'
import { RANK } from './rank'

// The Code Reviewer, a skeleton knight with a mace and a long axe
export const ATTACKS: Attacks = { blows: [AXE_BLOW, MACE_BLOW], specials: [EXECUTION, RANK] }
