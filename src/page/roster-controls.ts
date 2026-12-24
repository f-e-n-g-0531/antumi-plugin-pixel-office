import type { Team } from '../office'
import { byId, control } from './controls.ts'
import type { OfficeLocale } from './locale'
import { readRoster, restoreRoster, rosterState, type Roster } from './roster.ts'

export function bindRoster(
  text: OfficeLocale['text'],
  savedRoster: unknown,
  persist: (value: unknown) => void,
  onChange: () => void,
) {
  const rosterFile = control('rosterFile', HTMLInputElement)
  const importRoster = control('importRoster', HTMLButtonElement)
  const clearRoster = control('clearRoster', HTMLButtonElement)
  const rosterError = byId('rosterError')
  clearRoster.textContent = text('清除名单', 'Clear roster')
  let teams: Team[] = []
  let roster: Roster | null = null

  function setRoster(value: Roster | null) {
    roster = value
    importRoster.textContent = roster ? text('更新名单', 'Replace roster') : text('导入名单', 'Import roster')
    clearRoster.hidden = !roster
    byId('rosterHint').textContent = roster
      ? text('插件无法读取成员的实时工作状态，动画仅供展示。成员变动后请更新名单。', 'Live member status is unavailable. Animations are illustrative. Reimport after membership changes.')
      : text('Antumi 仅提供团队名称。可从「配置迁移」导出团队 JSON，导入后名单保存在本地。', 'Antumi supplies team names only. Export teams from Config transfer, then import the JSON to save a local roster.')
  }

  try {
    setRoster(savedRoster ? restoreRoster(savedRoster) : null)
  } catch {
    setRoster(null)
    rosterError.textContent = text('请重新导入名单。', 'Please import the roster again.')
  }

  importRoster.addEventListener('click', () => rosterFile.click())

  function saveRoster(value: Roster | null) {
    rosterError.textContent = ''
    try {
      persist(rosterState(value))
    } catch {
      rosterError.textContent = text('名单超过 32 KiB，仅本次打开有效。', 'Roster exceeds 32 KiB. Available only until this page closes.')
      persist(null)
    }
    setRoster(value)
    onChange()
  }

  let revision = 0
  clearRoster.addEventListener('click', () => {
    revision++
    saveRoster(null)
  })
  rosterFile.addEventListener('change', async () => {
    const file = rosterFile.files?.[0]
    rosterFile.value = ''
    if (!file) return
    const current = ++revision
    if (file.size > 8 * 1024 * 1024) {
      rosterError.textContent = text('文件超过 8 MiB，请仅导出团队。', 'File exceeds 8 MiB. Export only teams.')
      return
    }
    try {
      const content = await file.text()
      if (current !== revision) return
      const next = readRoster(JSON.parse(content), teams)
      if (next.teams.length) saveRoster(next)
      else rosterError.textContent = text('没有匹配当前团队的名单。', 'No roster matches the current teams.')
    } catch {
      if (current !== revision) return
      rosterError.textContent = text('无法读取名单，请选择 Antumi 导出的团队配置或办公室名单。', 'Choose an Antumi team export or Office roster.')
    }
  })

  return {
    current: () => roster,
    setTeams(visible: Team[]) {
      teams = visible
      importRoster.disabled = !teams.length
    },
  }
}
