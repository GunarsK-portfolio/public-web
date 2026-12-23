// 1 scroll, 2 scrolls
export const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
