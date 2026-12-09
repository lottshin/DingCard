import { memo, useMemo, useState, type DragEvent } from 'react'
import { useLang, t } from '../i18n'
import { SearchIcon, ShapePreviewIcon } from '../ui/icons'
import { COLLAGE_LAYOUTS, collageById } from './collageLayouts'
import { MOCKUP_PRESETS, mockupById, type MockupPreset } from './mockups'
import {
  DECORATION_CATEGORIES,
  DECORATIONS,
  createDecorationNode,
  decorationBounds,
  searchDecorations,
  type DecorationDefinition,
} from './decorations'
import { FreeformSlidePreview } from './FreeformSlidePreview'
import { ICONS, searchIcons } from './icons'
import type { FreeformLineElement, FreeformShapeElement, FreeformSlide } from './types'

/** Something the Elements panel puts on the page, by click or by dragging it onto the canvas. */
export type ElementPick =
  | { kind: 'shape'; id: FreeformShapeElement['shape'] }
  | { kind: 'line'; id: FreeformLineElement['lineKind']; bothEnds?: boolean }
  | { kind: 'qrcode' }
  | { kind: 'chart' }
  | { kind: 'table' }
  | { kind: 'timeline' }
  | { kind: 'progress' }
  | { kind: 'collage'; id: string }
  | { kind: 'mockup'; id: string }
  | { kind: 'decoration'; id: string }
  | { kind: 'icon'; id: string }

/** The drag data type an element tile carries onto the canvas. */
export const ELEMENT_DRAG_TYPE = 'application/x-dingcard-element'

export const SHAPES: Array<{ id: FreeformShapeElement['shape']; label: string }> = [
  { id: 'rect', label: '矩形' },
  { id: 'ellipse', label: '圆形' },
  { id: 'triangle', label: '三角形' },
  { id: 'diamond', label: '菱形' },
  { id: 'pentagon', label: '五边形' },
  { id: 'hexagon', label: '六边形' },
  { id: 'star', label: '五角星' },
  { id: 'heart', label: '心形' },
  { id: 'bubble', label: '对话气泡' },
]

/** Line presets; 双向箭头 is an arrow with caps on both ends. */
export const LINES: Array<{ id: FreeformLineElement['lineKind']; label: string; bothEnds?: boolean }> = [
  { id: 'line', label: '直线' },
  { id: 'arrow', label: '箭头' },
  { id: 'arrow', label: '双向箭头', bothEnds: true },
]

/** Whether a drag carries an element tile (the data itself is only readable on drop). */
export function carriesElement(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types).includes(ELEMENT_DRAG_TYPE)
}

/** The element a drop carries, or null for anything else. */
export function droppedElement(dataTransfer: DataTransfer): ElementPick | null {
  try {
    const value = JSON.parse(dataTransfer.getData(ELEMENT_DRAG_TYPE)) as Record<string, unknown>
    // The QR and chart picks are id-less: one insert, nothing to choose.
    if (value.kind === 'qrcode') return { kind: 'qrcode' }
    if (value.kind === 'chart') return { kind: 'chart' }
    if (typeof value.id !== 'string') return null
    const id = value.id
    if (value.kind === 'shape' && SHAPES.some((shape) => shape.id === id)) {
      return { kind: 'shape', id: id as FreeformShapeElement['shape'] }
    }
    if (value.kind === 'line' && LINES.some((line) => line.id === id && !!line.bothEnds === !!value.bothEnds)) {
      return { kind: 'line', id: id as FreeformLineElement['lineKind'], ...(value.bothEnds === true ? { bothEnds: true } : {}) }
    }
    if (value.kind === 'collage' && collageById(id)) return { kind: 'collage', id }
    if (value.kind === 'mockup' && mockupById(id)) return { kind: 'mockup', id }
    if (value.kind === 'decoration' && DECORATIONS.some((decoration) => decoration.id === id)) {
      return { kind: 'decoration', id }
    }
    if (value.kind === 'icon' && ICONS.some((icon) => icon.id === id)) return { kind: 'icon', id }
    return null
  } catch {
    return null
  }
}

function dragProps(pick: ElementPick) {
  return {
    draggable: true,
    onDragStart: (event: DragEvent<HTMLButtonElement>) => {
      event.dataTransfer.setData(ELEMENT_DRAG_TYPE, JSON.stringify(pick))
      event.dataTransfer.effectAllowed = 'copy'
    },
  }
}

/** A decoration alone on a see-through page, for its tile. */
function previewSlide(decoration: DecorationDefinition, language: 'zh' | 'en'): FreeformSlide {
  const bounds = decorationBounds(decoration)
  const width = 240
  const height = (bounds.height * width) / bounds.width
  // Room for a turned stamp or a shadow.
  const margin = 18
  let n = 0
  return {
    id: `decoration-preview-${decoration.id}`,
    name: decoration.zh,
    width: Math.round(width + margin * 2),
    height: Math.round(height + margin * 2),
    background: { type: 'transparent' },
    nodes: [createDecorationNode(decoration, { x: margin, y: margin, width, language }, () => `decoration-preview-${decoration.id}-${n++}`)],
  }
}

function MockupPreviewGlyph({ preset }: { preset: MockupPreset }) {
  const frameFill = preset.dark ? '#27272a' : '#f4f4f5'
  const frameStroke = preset.dark ? '#52525b' : '#cbd5e1'
  const screenFill = preset.dark ? '#0f172a' : '#ffffff'
  if (preset.kind === 'phone') {
    return (
      <svg className="mockup-preview-glyph" viewBox="0 0 28 36" aria-hidden="true">
        <rect x="6" y="2" width="16" height="32" rx="4" fill={frameFill} stroke={frameStroke} strokeWidth="1.4" />
        <rect x="8" y="4.5" width="12" height="27" rx="2.2" fill={screenFill} />
        <rect x="11.5" y="6" width="5" height="1.5" rx="0.75" fill="#09090b" />
      </svg>
    )
  }
  if (preset.kind === 'browser') {
    return (
      <svg className="mockup-preview-glyph" viewBox="0 0 38 28" aria-hidden="true">
        <rect x="2" y="3" width="34" height="22" rx="3" fill={frameFill} stroke={frameStroke} strokeWidth="1.3" />
        <circle cx="6" cy="7" r="1.2" fill="#ff5f57" />
        <circle cx="9.5" cy="7" r="1.2" fill="#febc2e" />
        <circle cx="13" cy="7" r="1.2" fill="#28c840" />
        <rect x="3.5" y="10" width="31" height="13.5" rx="1.5" fill={screenFill} />
      </svg>
    )
  }
  if (preset.kind === 'laptop') {
    return (
      <svg className="mockup-preview-glyph" viewBox="0 0 40 28" aria-hidden="true">
        <rect x="6" y="4" width="28" height="17" rx="2.4" fill={frameFill} stroke={frameStroke} strokeWidth="1.3" />
        <rect x="8" y="6" width="24" height="13" rx="1.2" fill={screenFill} />
        <rect x="2" y="21" width="36" height="3" rx="1.5" fill="#a1a1aa" />
      </svg>
    )
  }
  return (
    <svg className="mockup-preview-glyph" viewBox="0 0 38 28" aria-hidden="true">
      <rect x="3" y="3" width="32" height="22" rx="3.4" fill={frameFill} stroke={frameStroke} strokeWidth="1.4" />
      <rect x="6" y="5.5" width="26" height="17" rx="1.8" fill={screenFill} />
    </svg>
  )
}

function matchesLabel(label: string, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const haystack = `${label} ${t(label)}`.toLowerCase()
  return words.every((word) => haystack.includes(word))
}

/**
 * The Elements panel: shapes, lines, the decoration library and the icon set,
 * under one search. It keeps its own query, so typing never re-renders the
 * editor around it; give it a stable `onPick` so editor renders skip it too.
 */
export const FreeformElementsPanel = memo(function FreeformElementsPanel({
  onPick,
}: {
  onPick: (pick: ElementPick) => void
}) {
  const lang = useLang()
  const language = lang === 'en' ? 'en' : 'zh'
  const [query, setQuery] = useState('')
  const searching = query.trim().length > 0
  const shapes = useMemo(() => SHAPES.filter((shape) => !searching || matchesLabel(shape.label, query)), [query, searching, lang])
  const lines = useMemo(() => LINES.filter((line) => !searching || matchesLabel(line.label, query)), [query, searching, lang])
  const collages = useMemo(() => COLLAGE_LAYOUTS.filter((layout) => !searching || matchesLabel(layout.label, query)), [query, searching, lang])
  const mockups = useMemo(() => MOCKUP_PRESETS.filter((preset) => !searching || matchesLabel(preset.label, query) || preset.en.toLowerCase().includes(query.trim().toLowerCase())), [query, searching, lang])
  const decorations = useMemo(() => searchDecorations(query), [query])
  const icons = useMemo(() => searchIcons(query), [query])
  const utilities = useMemo(() => [
    { id: 'qrcode', label: '二维码' },
    { id: 'chart', label: '图表' },
    { id: 'table', label: '表格' },
    { id: 'timeline', label: '时间线' },
    { id: 'progress', label: '进度' },
  ].filter((utility) => !searching || matchesLabel(utility.label, query)), [query, searching, lang])
  const previews = useMemo(() => new Map(DECORATIONS.map((decoration) => [decoration.id, previewSlide(decoration, language)])), [language])
  const nothing = shapes.length + lines.length + collages.length + mockups.length + decorations.length + icons.length + utilities.length === 0

  return (
    <>
      <label className="search-field freeform-element-search">
        <SearchIcon />
        <input
          type="search"
          value={query}
          placeholder={t('搜索元素')}
          aria-label={t('搜索元素')}
          data-testid="freeform-element-search"
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      {shapes.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('形状')}</div>
          <div className="freeform-element-tiles" role="group" aria-label={t('形状')}>
            {shapes.map((shape) => (
              <button
                key={shape.id}
                type="button"
                className="freeform-element-tile"
                data-testid={`insert-shape-${shape.id}`}
                {...dragProps({ kind: 'shape', id: shape.id })}
                onClick={() => onPick({ kind: 'shape', id: shape.id })}
              >
                <ShapePreviewIcon shape={shape.id} />
                <span>{t(shape.label)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {lines.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('线条')}</div>
          <div className="freeform-element-tiles" role="group" aria-label={t('线条')}>
            {lines.map((line) => (
              <button
                key={line.bothEnds ? 'arrow-both' : line.id}
                type="button"
                className="freeform-element-tile"
                data-testid={`insert-line-${line.bothEnds ? 'arrow-both' : line.id}`}
                {...dragProps({ kind: 'line', id: line.id, bothEnds: line.bothEnds })}
                onClick={() => onPick({ kind: 'line', id: line.id, bothEnds: line.bothEnds })}
              >
                <ShapePreviewIcon shape={line.bothEnds ? 'arrowBoth' : line.id} />
                <span>{t(line.label)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {utilities.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('实用')}</div>
          <div className="freeform-element-tiles" role="group" aria-label={t('实用')}>
            {utilities.map((utility) => (
              <button
                key={utility.id}
                type="button"
                className="freeform-element-tile"
                data-testid={`insert-${utility.id}`}
                {...dragProps(utility.id === 'qrcode' || utility.id === 'chart' || utility.id === 'table' || utility.id === 'timeline' || utility.id === 'progress'
                  ? { kind: utility.id }
                  : { kind: 'chart' })}
                onClick={() => onPick(utility.id === 'qrcode' || utility.id === 'chart' || utility.id === 'table' || utility.id === 'timeline' || utility.id === 'progress'
                  ? { kind: utility.id }
                  : { kind: 'chart' })}
              >
                <ShapePreviewIcon shape={utility.id} />
                <span>{t(utility.label)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {collages.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('拼图')}</div>
          <div className="freeform-element-tiles" role="group" aria-label={t('拼图')}>
            {collages.map((layout) => (
              <button
                key={layout.id}
                type="button"
                className="freeform-element-tile"
                data-testid={`insert-collage-${layout.id}`}
                {...dragProps({ kind: 'collage', id: layout.id })}
                onClick={() => onPick({ kind: 'collage', id: layout.id })}
              >
                <span
                  className="collage-preview"
                  aria-hidden="true"
                  style={{ aspectRatio: `${layout.aspect}` }}
                >
                  {layout.cells.map((cell, index) => (
                    <span
                      key={index}
                      style={{
                        left: `${cell.x * 100}%`,
                        top: `${cell.y * 100}%`,
                        width: `${cell.width * 100}%`,
                        height: `${cell.height * 100}%`,
                      }}
                    />
                  ))}
                </span>
                <span>{t(layout.label)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {mockups.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('设备样机')}</div>
          <div className="freeform-element-tiles" role="group" aria-label={t('设备样机')}>
            {mockups.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="freeform-element-tile"
                data-testid={`insert-mockup-${preset.id}`}
                {...dragProps({ kind: 'mockup', id: preset.id })}
                onClick={() => onPick({ kind: 'mockup', id: preset.id })}
              >
                <MockupPreviewGlyph preset={preset} />
                <span>{t(preset.label)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {DECORATION_CATEGORIES.map((category) => {
        const group = decorations.filter((decoration) => decoration.category === category.id)
        if (group.length === 0) return null
        const label = language === 'en' ? category.en : category.zh
        return (
          <div key={category.id} className="freeform-decoration-group">
            <div className="freeform-drawer-section">{label}</div>
            <div className={`freeform-decoration-grid is-${category.id}`} role="group" aria-label={label}>
              {group.map((decoration) => {
                const name = language === 'en' ? decoration.en : decoration.zh
                const wide = category.id === 'label'
                return (
                  <button
                    key={decoration.id}
                    type="button"
                    className="freeform-decoration-tile"
                    data-testid={`insert-decoration-${decoration.id}`}
                    aria-label={name}
                    title={name}
                    {...dragProps({ kind: 'decoration', id: decoration.id })}
                    onClick={() => onPick({ kind: 'decoration', id: decoration.id })}
                  >
                    <FreeformSlidePreview
                      slide={previews.get(decoration.id)!}
                      frameWidth={wide ? 72 : 46}
                      frameHeight={wide ? 48 : 46}
                      className="freeform-decoration-preview"
                    />
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {icons.length > 0 && (
        <>
          <div className="freeform-drawer-section">{t('图标')}</div>
          <div className="freeform-icon-grid" role="group" aria-label={t('图标')}>
            {icons.map((icon) => {
              const name = lang === 'en' ? icon.en : icon.zh
              return (
                <button
                  key={icon.id}
                  type="button"
                  className="freeform-icon-tile"
                  data-testid={`insert-icon-${icon.id}`}
                  aria-label={name}
                  title={name}
                  {...dragProps({ kind: 'icon', id: icon.id })}
                  onClick={() => onPick({ kind: 'icon', id: icon.id })}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={icon.d} />
                  </svg>
                </button>
              )
            })}
          </div>
        </>
      )}
      {nothing && <p className="freeform-element-empty" data-testid="freeform-element-empty">{t('没有找到元素')}</p>}
    </>
  )
})
