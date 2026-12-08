import { t } from '../i18n'
import { ColorPickerButton } from './PaintField'
import {
  HIGHLIGHTER_COLORS,
  HIGHLIGHTER_WIDTHS,
  PEN_COLORS,
  PEN_WIDTHS,
  type BrushMode,
  type FreehandBrushStyle,
} from './freehandDraw'

interface FreeformDrawPanelProps {
  brush: FreehandBrushStyle
  onChange: (next: FreehandBrushStyle) => void
  onClose: () => void
}

export function FreeformDrawPanel({ brush, onChange, onClose }: FreeformDrawPanelProps) {
  const isHighlighter = brush.mode === 'highlighter'
  const palette = isHighlighter ? HIGHLIGHTER_COLORS : PEN_COLORS
  const widths = isHighlighter ? HIGHLIGHTER_WIDTHS : PEN_WIDTHS

  const switchMode = (mode: BrushMode) => {
    if (mode === brush.mode) return
    if (mode === 'highlighter') {
      onChange({ mode: 'highlighter', color: '#fde047', strokeWidth: 32, opacity: 0.48 })
    } else {
      onChange({ mode: 'pen', color: '#1c1b19', strokeWidth: 8, opacity: 1 })
    }
  }

  return (
    <div className="draw-panel" data-testid="freeform-draw-panel">
      <div className="field-label">{t('画笔类型')}</div>
      <div className="seg stretch" role="group" aria-label={t('画笔类型')}>
        <button
          type="button"
          className={brush.mode === 'pen' ? 'seg-btn on' : 'seg-btn'}
          data-testid="draw-mode-pen"
          onClick={() => switchMode('pen')}
        >
          {t('钢笔')}
        </button>
        <button
          type="button"
          className={brush.mode === 'highlighter' ? 'seg-btn on' : 'seg-btn'}
          data-testid="draw-mode-highlighter"
          onClick={() => switchMode('highlighter')}
        >
          {t('荧光笔')}
        </button>
      </div>

      <div className="field-label">{t('笔触颜色')}</div>
      <div className="draw-color-row">
        <div className="draw-swatches" role="group" aria-label={t('常用画笔颜色')}>
          {palette.map((color) => (
            <button
              key={color}
              type="button"
              className={brush.color.toLowerCase() === color ? 'draw-swatch on' : 'draw-swatch'}
              style={{ background: color }}
              aria-label={color}
              data-testid={`draw-color-${color.slice(1)}`}
              onClick={() => onChange({ ...brush, color })}
            />
          ))}
        </div>
        <ColorPickerButton
          label={t('自定义画笔颜色')}
          color={brush.color}
          onChange={(color) => onChange({ ...brush, color })}
        />
      </div>

      <label className="cutout-slider-row">
        <span className="cutout-slider-label">
          <span>{t('笔触粗细')}</span>
          <span className="cutout-slider-value">{brush.strokeWidth}px</span>
        </span>
        <input
          type="range"
          min={isHighlighter ? 12 : 2}
          max={isHighlighter ? 80 : 40}
          step={1}
          value={brush.strokeWidth}
          data-testid="draw-width-slider"
          aria-label={t('笔触粗细')}
          onChange={(event) => onChange({ ...brush, strokeWidth: Number(event.currentTarget.value) })}
        />
      </label>

      <div className="seg stretch" role="group" aria-label={t('笔触预设粗细')}>
        {widths.map((w) => (
          <button
            key={w}
            type="button"
            className={brush.strokeWidth === w ? 'seg-btn on' : 'seg-btn'}
            data-testid={`draw-width-${w}`}
            onClick={() => onChange({ ...brush, strokeWidth: w })}
          >
            {w}px
          </button>
        ))}
      </div>

      <p className="draw-hint">{t('直接在画布上按住拖拽绘制，支持手写批注与圈画重点；按 Esc 退出画笔。')}</p>

      <button
        type="button"
        className="accent draw-done-btn"
        data-testid="draw-done"
        onClick={onClose}
      >
        {t('完成绘制')}
      </button>
    </div>
  )
}
