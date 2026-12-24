export type OfficeLocale = ReturnType<typeof officeLocale>

export function officeLocale(language: string) {
  const locale = /^zh(?:[-_]|$)/i.test(language) ? 'zh-CN' : 'en'
  const text = (zh: string, en: string) => locale === 'zh-CN' ? zh : en
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  function updatedAt(at: number, today = new Date()) {
    const date = new Date(at)
    if (!at || !Number.isFinite(date.valueOf())) return '—'
    return date.toDateString() === today.toDateString() ? time.format(date) : dateTime.format(date)
  }

  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  function elapsed(at: number, now = Date.now()) {
    if (!at || !Number.isFinite(at) || at > now) return ''
    const minutes = Math.floor((now - at) / 60000)
    if (!minutes) return text('刚刚', 'Just now')
    if (minutes < 60) return relative.format(-minutes, 'minute')
    if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour')
    return relative.format(-Math.floor(minutes / 1440), 'day')
  }
  return { locale, text, time: time.format, updatedAt, elapsed }
}
