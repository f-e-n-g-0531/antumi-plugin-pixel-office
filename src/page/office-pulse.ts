type PulseInput = {
  mode: 'conversations' | 'teams'
  total: number
  active: number
  waiting: number
  attention: number
  favorites?: number
  teams?: number
  missing?: number
  seats?: number | null
  hour?: number
}

/** Creates a small, deterministic office-radio line from the visible summary. */
export type OfficeMood = 'quiet' | 'working' | 'attention' | 'teamwork' | 'needs-roster'

export function officeMood(input: PulseInput): OfficeMood {
  if (input.mode === 'teams') return input.missing ? 'needs-roster' : 'teamwork'
  if (!input.total) return 'quiet'
  if (input.waiting || input.attention) return 'attention'
  return input.active ? 'working' : 'quiet'
}

export function officePulse(
  text: (zh: string, en: string) => string,
  input: PulseInput,
) {
  const hour = input.hour ?? new Date().getHours()
  if (input.mode === 'teams') {
    if (!input.teams) return text('还没有可读取的团队，先邀请一支队伍进来吧。', 'No readable teams yet. Invite a crew to the floor.')
    if (input.missing) {
      return text(`${input.missing} 个团队还没有名单，办公室正在等他们报到。`, `${input.missing} team${input.missing === 1 ? '' : 's'} need a roster before they can check in.`)
    }
    if (input.seats === null || input.seats === undefined) {
      return text('团队已就绪，但成员名单还没有导入。', 'Teams are ready, but member rosters have not been imported yet.')
    }
    const seats = input.seats
    return text(
      `${input.teams} 个团队、${seats} 个席位已就绪。今天的协作能量很充足。`,
      `${input.teams} team${input.teams === 1 ? '' : 's'} and ${seats} seat${seats === 1 ? '' : 's'} are ready. Collaboration energy is high.`,
    )
  }

  if (!input.total) return text('办公室还在等第一位同事到岗。', 'The office is waiting for its first arrival.')
  if (input.waiting) {
    return text(`${input.waiting} 位同事正在等你发号施令。`, `${input.waiting} teammate${input.waiting === 1 ? '' : 's'} are waiting for your next move.`)
  }
  if (input.attention) {
    return text(`广播提醒：有 ${input.attention} 件小事值得回头看一眼。`, `Office radio: ${input.attention} item${input.attention === 1 ? '' : 's'} deserve a second look.`)
  }
  if (input.active) {
    return hour >= 18 || hour < 7
      ? text('夜班灯亮着，正在工作的同事依然稳稳推进。', 'The night shift is glowing and work is moving steadily.')
      : text('键盘声此起彼伏，办公室正在把想法变成成果。', 'Keyboards are humming while ideas become deliverables.')
  }
  if (input.favorites) return text(`安静的一刻：${input.favorites} 位关注对象都在等下一次更新。`, `A quiet moment: ${input.favorites} starred teammate${input.favorites === 1 ? '' : 's'} await the next update.`)
  return hour >= 12 && hour < 14
    ? text('午间休息时间，去公共区走走也不错。', 'It is lunch break. A stroll through the commons sounds good.')
    : text('一切安静有序，适合整理下一步计划。', 'All is calm and orderly. A good moment to plan the next move.')
}
