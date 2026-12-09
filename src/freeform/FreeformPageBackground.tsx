import { store } from '../storage'
import { FramedImage } from './FramedImage'
import { isDarkSlideBackground, slideTextureOverlayStyle } from './paint'
import type { ImageDecodeReport } from './imageReadiness'
import type { FreeformSlide } from './types'

/**
 * The scene path key a page's picture reports its decode under: no node
 * owns it, so it takes the page root's (empty) path, `scenePathKey([])`.
 */
export const PAGE_BACKGROUND_PATH_KEY = '[]'

/**
 * Page background layers drawn under every scene node inside the artboard:
 * - Picture page background (v16), framed like an image node.
 * - Optional tactile texture overlay (grain / paper / halftone) above any background.
 */
export function FreeformPageBackground({
  slide,
  presentationOnly = false,
  scopeGeneration,
  onDecodeReport,
}: {
  slide: FreeformSlide
  presentationOnly?: boolean
  scopeGeneration?: number
  onDecodeReport?: (report: ImageDecodeReport) => void
}) {
  const background = slide.background
  const hasImage = background.type === 'image'
  const texture = slide.texture
  if (!hasImage && !texture) return null
  const resolvedSrc = hasImage ? store.images.resolve(background.src) : ''
  const reports = !presentationOnly && scopeGeneration !== undefined && onDecodeReport !== undefined
  return (
    <>
      {hasImage && (
        <div
          className="freeform-page-background"
          data-testid={presentationOnly ? undefined : 'freeform-page-background'}
          aria-hidden="true"
        >
          <FramedImage
            logicalSrc={background.src}
            resolvedSrc={resolvedSrc}
            fit={background.fit}
            framing={background.framing}
            frameWidth={slide.width}
            frameHeight={slide.height}
            className="freeform-page-background-image"
            alt=""
            decodeIdentity={reports
              ? {
                  scopeGeneration,
                  slideId: slide.id,
                  scenePathKey: PAGE_BACKGROUND_PATH_KEY,
                  logicalSrc: background.src,
                  resolvedSrc,
                }
              : undefined}
            onDecodeReport={reports ? onDecodeReport : undefined}
          />
        </div>
      )}
      {texture && (
        <div
          className="freeform-page-texture"
          data-testid={presentationOnly ? undefined : 'freeform-page-texture'}
          data-texture-kind={texture.kind}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            ...slideTextureOverlayStyle(texture, isDarkSlideBackground(background)),
          }}
        />
      )}
    </>
  )
}
