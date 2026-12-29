// Search already filters the floor. Enter moves directly to the first result.
export function bindSearchJump(search: HTMLInputElement, office: HTMLElement) {
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !search.value.trim()) return
    const first = office.querySelector<HTMLButtonElement>('.employee')
    if (!first) return
    event.preventDefault()
    first.focus()
  })
}
