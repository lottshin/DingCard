import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DECORATIONS } from '../freeform/decorations'
import { ICONS } from '../freeform/iconLibrary'
import { TEXT_STYLE_PRESETS } from '../freeform/textStyles'
import { TEMPLATE_FORMATS } from './formats'
import { TEMPLATE_REGISTRY, templatesForWorkspace } from './registry'

// The README's numbers are typed by hand: 0.60.0 shipped "84 套模板" in the
// header line after the registry reached 88. These read the code instead.
const english = readFileSync('README.md', 'utf8')
const chinese = readFileSync('README.zh-CN.md', 'utf8')
const mcpSource = readFileSync('mcp/src/index.ts', 'utf8')
const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']

/** A count as the READMEs spell it: 九, 十, 十四, 二十三. */
function han(value: number): string {
  if (value < 10) return DIGITS[value]
  const tens = Math.floor(value / 10)
  const ones = value % 10
  return `${tens === 1 ? '' : DIGITS[tens]}十${ones === 0 ? '' : DIGITS[ones]}`
}

describe('README counts', () => {
  const freeform = templatesForWorkspace('freeform')
  const looks = templatesForWorkspace('markdown').length
  const decks = freeform.filter((template) => template.kind === 'deck').length
  const posters = freeform.filter((template) => template.kind === 'poster').length
  const tools = mcpSource.match(/^\s*server\.tool\(/gm)?.length ?? 0

  it('match the template registry in the English default README', () => {
    expect(english).toContain(`<strong>${TEMPLATE_REGISTRY.length}</strong> templates`)
    expect(english).toContain(`<strong>${tools}</strong> MCP tools`)
    expect(english).toContain(`<strong>${TEMPLATE_FORMATS.length}</strong> preset sizes`)
    expect(english).toContain(`**${TEMPLATE_REGISTRY.length} templates, all maintained in this repository.**`)
    expect(english).toContain(`**${looks} Markdown looks**`)
    expect(english).toContain(`**${decks} three-page deck series**`)
    expect(english).toContain(`**${posters} single-page templates** in ${TEMPLATE_FORMATS.length} sizes`)
    expect(english).toContain(`with ${tools} tools`)
    expect(english).toContain(`${TEXT_STYLE_PRESETS.length} text styles`)
    expect(english).toContain(`${ICONS.length} searchable line icons`)
    expect(english).toContain(`${DECORATIONS.length} hand-drawn lines, stickers and labels`)
  })

  it('match the template registry in the Chinese README', () => {
    expect(chinese).toContain(`<strong>${TEMPLATE_REGISTRY.length}</strong> 套模板`)
    expect(chinese).toContain(`**${TEMPLATE_REGISTRY.length} 套模板，都在仓库里维护。**`)
    expect(chinese).toContain(`**Markdown 长文版式** ${looks} 套`)
    expect(chinese).toContain(`${han(looks)}套长文版式`)
    expect(chinese).toContain(`自由画布有${han(decks)}套`)
    expect(chinese).toContain(`**单页模板** ${posters} 张，覆盖 ${TEMPLATE_FORMATS.length} 种尺寸`)
    expect(chinese).toContain(`<strong>${TEMPLATE_FORMATS.length}</strong> 种预设尺寸`)
  })

  it('match the MCP tools and the canvas libraries in the Chinese README', () => {
    expect(tools).toBeGreaterThan(0)
    expect(chinese).toContain(`<strong>${tools}</strong> 个 MCP 工具`)
    expect(chinese).toContain(`提供 ${tools} 个工具`)
    expect(chinese).toContain(`${TEXT_STYLE_PRESETS.length} 种花字`)
    expect(chinese).toContain(`${ICONS.length} 个可搜索的线性图标`)
    expect(chinese).toContain(`${DECORATIONS.length} 个手绘线条、贴纸和标签`)
  })
})
