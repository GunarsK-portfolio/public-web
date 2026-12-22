import type { Walk } from '../game/world/grid'

// A level drawn in text: '#' stops both the walk and the sight
export function map(...rows: string[]) {
  const walk: Walk = (x, y) => (rows[y]?.[x] ?? '#') !== '#'
  return { walk, size: { width: rows[0]?.length ?? 0, height: rows.length } }
}
