/** Pure helpers for the admin's featured-signer order. The array order IS the display order. */
export function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function moveUp<T extends { id: string }>(list: T[], id: string): T[] {
  const i = list.findIndex((x) => x.id === id)
  return i > 0 ? reorder(list, i, i - 1) : [...list]
}

export function moveDown<T extends { id: string }>(list: T[], id: string): T[] {
  const i = list.findIndex((x) => x.id === id)
  return i >= 0 && i < list.length - 1 ? reorder(list, i, i + 1) : [...list]
}
