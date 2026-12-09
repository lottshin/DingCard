import { useState } from 'react'
import { t } from '../i18n'
import { ColorPickerButton } from './PaintField'
import type { CutoutModelId, CutoutMode, CutoutProgress } from './imageCutoutAi'

export interface CutoutRunRequest {
  mode: CutoutMode
  model: CutoutModelId
  tolerance: number
  trim: boolean
  outlineWidth: number
  outlineColor: string
  addDropShadow: boolean
}

interface ImageCutoutPanelProps {
  disabled: boolean
  busy: boolean
  progress: CutoutProgress | null
  statusNote: string | null
  onRun: (request: CutoutRunRequest) => void
  onRefine: () => void
}

const OUTLINE_PRESETS = [0, 12, 20, 32] as const

function progressLabel(progress: CutoutProgress | null): string {
  if (!progress) return t('正在处理…')
  if (progress.stage === 'loading-runtime') return t('正在加载抠图引擎…')
  if (progress.stage === 'downloading-model') {
    if (typeof progress.progress === 'number') {
      return t('首次下载模型 {pct}%…', { pct: Math.round(progress.progress * 100) })
    }
    return t('首次下载模型中…')
  }
  if (progress.stage === 'inferring') return t('AI 抠图计算中…')
  return t('正在优化边缘…')
}

export function ImageCutoutPanel({
  disabled,
  busy,
  progress,
  statusNote,
  onRun,
  onRefine,
}: ImageCutoutPanelProps) {
  const [model, setModel] = useState<CutoutModelId>('hd')
  const [tolerance, setTolerance] = useState(36)
  const [outlineWidth, setOutlineWidth] = useState<number>(0)
  const [outlineColor, setOutlineColor] = useState('#ffffff')
  const [trim, setTrim] = useState(true)
  const [addDropShadow, setAddDropShadow] = useState(false)

  const locked = disabled || busy

  const trigger = (mode: CutoutMode, override?: Partial<CutoutRunRequest>) => {
    onRun({
      mode,
      model,
      tolerance,
      trim,
      outlineWidth,
      outlineColor,
      addDropShadow,
      ...override,
    })
  }

  return (
    <div className="cutout-panel" data-testid="image-cutout-panel">
      <div className="inspector-actions cutout-primary-actions">
        <button
          className="ghost cutout-ai-btn"
          type="button"
          data-testid="freeform-cutout-ai"
          disabled={locked}
          onClick={() => trigger('ai')}
        >
          {busy ? t('处理中…') : t('AI 智能抠图')}
        </button>
        <button
          className="ghost"
          type="button"
          data-testid="freeform-cutout-solid"
          disabled={locked}
          onClick={() => trigger('solid')}
          title={t('0 MB 毫秒级去除白底或纯色背景')}
        >
          {t('纯色去背')}
        </button>
      </div>

      <div className="inspector-actions">
        <button
          className="ghost"
          type="button"
          data-testid="freeform-cutout-refine"
          disabled={locked}
          onClick={onRefine}
          title={t('打开魔棒点消、橡皮擦与原图还原画笔手动精修细节')}
        >
          {t('手动精修')}
        </button>
        <button
          className="ghost"
          type="button"
          data-testid="freeform-cutout-sticker"
          disabled={locked}
          onClick={() => trigger('auto', { outlineWidth: outlineWidth > 0 ? outlineWidth : 16 })}
          title={t('对当前透明抠图或纯色底图一键套用圆滑贴纸描边')}
        >
          {t('一键贴纸白边')}
        </button>
      </div>

      <div className="field-label">{t('AI 模型')}</div>
      <div className="seg stretch" role="group" aria-label={t('AI 抠图模型')}>
        <button
          type="button"
          className={model === 'hd' ? 'seg-btn on' : 'seg-btn'}
          data-testid="cutout-model-hd"
          disabled={locked}
          onClick={() => setModel('hd')}
          title={t('高精度开源模型（BiRefNet 约 94 MB，主体识别与镂空细线全能，首次下载后本地缓存）')}
        >
          {t('精细高清')}
        </button>
        <button
          type="button"
          className={model === 'general' ? 'seg-btn on' : 'seg-btn'}
          data-testid="cutout-model-general"
          disabled={locked}
          onClick={() => setModel('general')}
          title={t('极速轻量通用物体（约 4.4 MB，首次下载后本地缓存）')}
        >
          {t('极速轻量')}
        </button>
        <button
          type="button"
          className={model === 'portrait' ? 'seg-btn on' : 'seg-btn'}
          data-testid="cutout-model-portrait"
          disabled={locked}
          onClick={() => setModel('portrait')}
          title={t('人像与发丝细节（约 6.3 MB，首次下载后本地缓存）')}
        >
          {t('人像发丝')}
        </button>
      </div>

      <div className="field-label">{t('贴纸描边')}</div>
      <div className="cutout-outline-row">
        <div className="seg stretch" role="group" aria-label={t('贴纸描边粗细')}>
          {OUTLINE_PRESETS.map((size) => (
            <button
              key={size}
              type="button"
              className={outlineWidth === size ? 'seg-btn on' : 'seg-btn'}
              data-testid={`cutout-outline-${size}`}
              disabled={locked}
              onClick={() => setOutlineWidth(size)}
            >
              {size === 0 ? t('无') : `${size}px`}
            </button>
          ))}
        </div>
        <ColorPickerButton
          label={t('贴纸描边颜色')}
          color={outlineColor}
          onChange={setOutlineColor}
        />
      </div>

      <label className="cutout-slider-row">
        <span className="cutout-slider-label">
          <span>{t('去背容差')}</span>
          <span className="cutout-slider-value">{tolerance}</span>
        </span>
        <input
          type="range"
          min={8}
          max={100}
          step={2}
          value={tolerance}
          disabled={locked}
          data-testid="cutout-tolerance"
          aria-label={t('去背容差')}
          onChange={(event) => setTolerance(Number(event.currentTarget.value))}
        />
      </label>

      <div className="cutout-toggles">
        <label className={trim ? 'cutout-pill-toggle is-on' : 'cutout-pill-toggle'}>
          <input
            type="checkbox"
            checked={trim}
            disabled={locked}
            data-testid="cutout-trim-toggle"
            onChange={(event) => setTrim(event.currentTarget.checked)}
          />
          <span className="cutout-pill-dot" aria-hidden="true" />
          <span>{t('紧裁透明边')}</span>
        </label>
        <label className={addDropShadow ? 'cutout-pill-toggle is-on' : 'cutout-pill-toggle'}>
          <input
            type="checkbox"
            checked={addDropShadow}
            disabled={locked}
            data-testid="cutout-shadow-toggle"
            onChange={(event) => setAddDropShadow(event.currentTarget.checked)}
          />
          <span className="cutout-pill-dot" aria-hidden="true" />
          <span>{t('附带投影')}</span>
        </label>
      </div>

      {(busy || statusNote) && (
        <div className="cutout-status" role="status" data-testid="cutout-status">
          {busy ? progressLabel(progress) : statusNote}
        </div>
      )}
    </div>
  )
}
