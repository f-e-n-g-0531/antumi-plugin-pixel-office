import type { Team } from '../office'
import { byId, control } from './controls.ts'
import type { OfficeLocale } from './locale'
import { readRoster, restoreRoster, type Roster } from './roster.ts'

export function bindRoster(
  text: OfficeLocale['text'],
  savedRoster: unknown,
  persist: (value: Roster | null) => void,
  onChange: () => void,
) {
  const rosterFile = control('rosterFile', HTMLInputElement)
  const importRoster = control('importRoster', HTMLButtonElement)
  const clearRoster = control('clearRoster', HTMLButtonElement)
  const rosterError = byId('rosterError')
  const saveError = text('无法保存名单（上限 32 KiB），上次保存的数据未变。', 'Could not save roster (32 KiB limit). Previous saved data retained.')
  clearRoster.textContent = text('清除名单', 'Clear roster')
  let teams: Team[] = []
  let roster: Roster | null = null

  function setRoster(value: Roster | null) {
    roster = value
    importRoster.textContent = roster ? text('更新名单', 'Replace roster') : text('导入名单', 'Import roster')
    clearRoster.hidden = !roster
    byId('rosterHint').textContent = roster
      ? text('状态按成员 ID 尝试匹配会话；未匹配成员显示角色图标。成员变动后请更新名单。', 'Status is best-effort matched by member ID; unmatched members show a role icon. Reimport after membership changes.')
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
      persist(value)
    } catch {
      rosterError.textContent = saveError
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
    clearSaveError() {
      if (rosterError.textContent === saveError) rosterError.textContent = ''
    },
    setTeams(visible: Team[]) {
      teams = visible
      importRoster.disabled = !teams.length
    },
  }
}
