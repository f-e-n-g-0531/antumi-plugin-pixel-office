import { byId } from '../controls.ts'
import type { OfficeLocale } from '../locale'
import { isOutfit } from '../wardrobe.ts'

export function bindStudio(text: OfficeLocale['text'], state: unknown, changed: () => void) {
  const saved = state && typeof state === 'object' && 'roster' in state ? state : {}
  const outfits = new Map<string, string>()
  if ('outfits' in saved && Array.isArray(saved.outfits)) {
    for (const pair of saved.outfits) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && /^[cm]:./.test(pair[0]) && isOutfit(pair[1])) {
        outfits.set(pair[0], pair[1])
      }
    }
  }

  function dropdown(id: string, title: string) {
    const label = document.createElement('label')
    label.className = 'filter-control'
    const select = document.createElement('select')
    select.id = id
    label.append(title, select)
    return { label, select }
  }
  const scene = dropdown('scene', text('环境', 'Setting'))
  scene.select.add(new Option(text('原木', 'Oak'), 'oak'))
  scene.select.add(new Option(text('森林', 'Forest'), 'forest'))
  scene.select.add(new Option(text('海岸', 'Coast'), 'coast'))
  if ('scene' in saved && (saved.scene === 'forest' || saved.scene === 'coast')) scene.select.value = saved.scene
  byId('clock').before(scene.label)
  document.body.dataset.scene = scene.select.value
  scene.select.onchange = () => {
    document.body.dataset.scene = scene.select.value
    changed()
  }

  const editor = document.createElement('details')
  editor.id = 'outfitEditor'
  const summary = document.createElement('summary')
  summary.textContent = text('人物装扮', 'Customize appearance')
  editor.append(summary)
  const fields = [
    ['cut', text('发型', 'Haircut'), text('短发 马尾 波波头 卷发 辫子 碎发', 'Short Ponytail Bob Curls Braid Shag')],
    ['shirt', text('服装', 'Clothes'), text('连帽衫 马甲 条纹 围巾 背带裤 棒球衫 领带 水手服 风衣 格纹', 'Hoodie Vest Stripes Scarf Overalls Varsity Tie Sailor Parka Plaid')],
    ['hat', text('头饰', 'Headwear'), text('无 鸭舌帽 毛线帽 嫩芽 蝴蝶结 贝雷帽 猫耳', 'None Cap Beanie Sprout Bow Beret Cat-ears')],
    ['glasses', text('眼镜', 'Glasses'), text('无 圆框 方框 墨镜', 'None Round Square Shades')],
    ['color', text('衣色', 'Shirt color'), text('紫 青 橙 蓝 粉 绿 红 米白 靛蓝 黄绿', 'Purple Teal Orange Blue Pink Green Red Cream Indigo Lime')],
    ['hair', text('发色', 'Hair color'), text('深棕 栗色 藏蓝 橘棕 黑 紫 蓝绿 粉 金 银', 'Brown Chestnut Navy Copper Black Purple Teal Pink Blond Silver')],
  ].map(([id, title, choices]) => {
    const { label, select } = dropdown('outfit-' + id, title)
    select.add(new Option(text('默认', 'Default'), '-'))
    choices.split(' ').forEach((name, index) => select.add(new Option(name, String(index))))
    editor.append(label)
    return select
  })
  const reset = document.createElement('button')
  reset.type = 'button'
  reset.className = 'refresh'
  reset.textContent = text('恢复默认装扮', 'Reset appearance')
  editor.append(reset)
  byId('favoriteError').before(editor)
  let key = ''
  const defaults = '------'
  editor.onchange = () => {
    const code = fields.map(select => select.value).join('')
    if (code === defaults) outfits.delete(key)
    else if (isOutfit(code)) outfits.set(key, code)
    changed()
  }
  reset.onclick = () => {
    outfits.delete(key)
    changed()
  }
  return {
    outfits,
    customize(seat: HTMLButtonElement) {
      const next = (seat.classList.contains('member') ? 'm:' : 'c:') + seat.dataset.person
      if (key !== next) editor.open = false
      key = next
      const code = outfits.get(key) ?? defaults
      fields.forEach((field, i) => { if (field.value !== code[i]) field.value = code[i] })
      reset.disabled = code === defaults
    },
    extras() {
      return {
        ...(outfits.size && { outfits: Array.from(outfits) }),
        ...(scene.select.value !== 'oak' && { scene: scene.select.value }),
      }
    },
    updateTime(date: Date) {
      const hour = date.getHours()
      document.body.dataset.period = hour < 6 || hour >= 20 ? 'night' : hour < 9 ? 'dawn' : hour < 17 ? 'day' : 'dusk'
    },
  }
}
