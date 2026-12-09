import { t } from '../i18n'
import type { EdgeFadeDirection } from './imageCutout'
import { IMAGE_MASK_PRESETS, type ImageMaskPresetId } from './imageMasks'
import type { ExtractedImagePalette } from './imagePalette'
import type { Palette } from './restyle'

interface ImageToolsPanelProps {
  disabled: boolean
  busy: boolean
  activeMask: ImageMaskPresetId | null
  canEdgeFade: boolean
  extractedPalette: ExtractedImagePalette | null
  onApplyMask: (mask: ImageMaskPresetId) => void
  onEdgeFade: (direction: EdgeFadeDirection) => void
  onExtractPalette: () => void
  onApplyPalette: (palette: Palette) => void
}

const EDGE_FADES: ReadonlyArray<{ id: EdgeFadeDirection; shortLabel: string; label: string }> = [
  { id: 'bottom', shortLabel: '底边', label: '底边渐隐' },
  { id: 'top', shortLabel: '顶边', label: '顶边渐隐' },
  { id: 'left', shortLabel: '左边', label: '左边渐隐' },
  { id: 'right', shortLabel: '右边', label: '右边渐隐' },
  { id: 'vignette', shortLabel: '四周', label: '四周柔边' },
]

export function ImageToolsPanel({
  disabled,
  busy,
  activeMask,
  canEdgeFade,
  extractedPalette,
  onApplyMask,
  onEdgeFade,
  onExtractPalette,
  onApplyPalette,
}: ImageToolsPanelProps) {
  const locked = disabled || busy

  return (
    <div className="image-tools-panel" data-testid="image-tools-panel">
      <div className="field-label">{t('快捷蒙版')}</div>
      <div className="image-mask-grid" role="group" aria-label={t('图片形状蒙版')}>
        {IMAGE_MASK_PRESETS.map((preset) => {
          const active = activeMask === preset.id
          return (
            <button
              key={preset.id}
              type="button"
              className={active ? 'image-mask-tile on' : 'image-mask-tile'}
              data-testid={`image-mask-${preset.id}`}
              aria-pressed={active}
              disabled={locked}
              title={t(preset.label)}
              onClick={() => onApplyMask(preset.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={preset.previewPath} fill="currentColor" />
              </svg>
              <span>{t(preset.label)}</span>
            </button>
          )
        })}
      </div>

      {canEdgeFade && (
        <>
          <div className="field-label">{t('边缘渐隐')}</div>
          <div className="image-fade-row" role="group" aria-label={t('图片边缘渐隐')}>
            {EDGE_FADES.map((item) => (
              <button
                key={item.id}
                type="button"
                className="ghost image-fade-btn"
                data-testid={`image-fade-${item.id}`}
                disabled={locked}
                title={t(item.label)}
                aria-label={t(item.label)}
                onClick={() => onEdgeFade(item.id)}
              >
                {t(item.shortLabel)}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="field-label">{t('主图配色')}</div>
      <div className="inspector-actions">
        <button
          type="button"
          className="ghost"
          data-testid="image-extract-palette"
          disabled={locked}
          onClick={onExtractPalette}
        >
          {t('从图片提取配色')}
        </button>
      </div>

      {extractedPalette && (
        <div className="image-palette-result" data-testid="image-palette-result">
          <div className="image-palette-swatches" aria-label={t('提取的主色板')}>
            {extractedPalette.swatches.map((hex) => (
              <span
                key={hex}
                className="image-palette-dot"
                style={{ background: hex }}
                title={hex.toUpperCase()}
              />
            ))}
          </div>
          <div className="inspector-actions">
            <button
              type="button"
              className="ghost"
              data-testid="image-apply-palette-light"
              disabled={locked}
              onClick={() => onApplyPalette(extractedPalette.light)}
            >
              {t('套用浅色配色')}
            </button>
            <button
              type="button"
              className="ghost"
              data-testid="image-apply-palette-dark"
              disabled={locked}
              onClick={() => onApplyPalette(extractedPalette.dark)}
            >
              {t('套用深色配色')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
