// The thing itself, or a failed test that names what is missing
export function found<T>(thing: T | null | undefined, name: string): T {
  if (thing === null || thing === undefined) throw new Error(`No ${name}`)
  return thing
}
