// Apart from the levels, since the routes need it and load with every page

// The painted miniatures, in the order they are shown in
export const BOSS_KINDS = [
  'reviewer',
  'opinion',
  'check',
  'conflict',
  'creep',
  'monolith',
  'angel',
  'dragon',
] as const
export type BossKind = (typeof BOSS_KINDS)[number]
export const isBossKind = (value: unknown): value is BossKind =>
  BOSS_KINDS.some((kind) => kind === value)
