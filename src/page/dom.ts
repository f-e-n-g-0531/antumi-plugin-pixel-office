export function byId(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error('Missing element: ' + id)
  return element
}

export function control<T extends HTMLElement>(id: string, type: new () => T) {
  const element = byId(id)
  if (!(element instanceof type)) throw new Error('Unexpected control: ' + id)
  return element
}
