import { connect } from '@antumi/plugin-sdk/page'
import type { OfficeState } from '../office'
import { officeView } from './view.ts'

async function main() {
  const pageBridge = await connect()
  const view = officeView(pageBridge.locale, pageBridge.state, value => pageBridge.setState(value))
  let timer: number | undefined
  let loading = false
  let queued = false

  // One request at a time. A burst during a slow read needs only one follow-up.
  async function refresh() {
    window.clearTimeout(timer)
    if (loading) {
      queued = true
      return
    }
    loading = true
    view.refreshButton.disabled = true
    view.setBusy(true)
    do {
      queued = false
      try {
        view.update(await pageBridge.call<OfficeState>('getOfficeState'))
      } catch (error) {
        view.showError(error)
      }
    } while (queued)
    loading = false
    view.setBusy(false)
    view.refreshButton.disabled = false
  }

  function scheduleRefresh() {
    window.clearTimeout(timer)
    timer = window.setTimeout(refresh, 220)
  }

  const refreshIfVisible = () => {
    if (document.visibilityState === 'visible') void refresh()
  }
  view.refreshButton.addEventListener('click', refresh)
  pageBridge.on('conversation.created', scheduleRefresh)
  pageBridge.on('conversation.archived', scheduleRefresh)
  pageBridge.on('turn.ended', scheduleRefresh)
  pageBridge.on('request.waiting', scheduleRefresh)
  document.addEventListener('visibilitychange', refreshIfVisible)
  window.setInterval(refreshIfVisible, 15000)
  await refresh()
}

void main()
