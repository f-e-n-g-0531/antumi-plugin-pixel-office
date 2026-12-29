import { byId } from './dom.ts'
import type { OfficeLocale } from './locale'

// Present the host refresh lifecycle without owning requests or their data.
export function bindSyncStatus(office: HTMLElement, { text, time }: OfficeLocale) {
  const indicator = byId('live')
  const label = byId('liveText')
  const notice = byId('notice')
  const lastSync = byId('lastSync')
  const setBusy = (busy: boolean) => office.setAttribute('aria-busy', String(busy))
  label.textContent = text('实时同步', 'Live sync')
  lastSync.textContent = text('等待连接…', 'Connecting…')

  return {
    setBusy,
    connected(at: number) {
      indicator.className = 'live connected'
      label.textContent = text('实时同步', 'Live sync')
      lastSync.textContent = text(`上次同步 · ${time(at)}`, `Last sync · ${time(at)}`)
      indicator.title = lastSync.textContent
      lastSync.className = 'last-sync'
      notice.textContent = ''
      setBusy(false)
    },
    stale(hasSnapshot: boolean) {
      indicator.className = 'live stale'
      indicator.removeAttribute('title')
      label.textContent = text('同步失败', 'Sync paused')
      lastSync.textContent = hasSnapshot
        ? text('同步失败 · 显示上次数据', 'Sync failed · showing last data')
        : text('同步失败 · 等待重试', 'Sync failed · waiting to retry')
      lastSync.className = 'last-sync stale'
      notice.textContent = text('暂时无法读取办公室数据。请稍后重试。', 'Could not read office data. Try again shortly.')
      notice.className = 'notice error'
      setBusy(false)
    },
  }
}
