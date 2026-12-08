// Browser-side runner for the editor's one-click layout check: mounts each
// slide 1:1 in a temporary offscreen container with the exact presentation-only
// renderer used by exports and MCP check_document, measures real glyph/box/mask
// geometry, and returns the exact same LayoutIssue[] list.

import { createRoot } from 'react-dom/client'
import { FreeformPageBackground } from './FreeformPageBackground'
import { FreeformSceneNodeView } from './FreeformSceneNodeView'
import { mapFreeformImageSources } from './imageAssets'
import { waitForFramedImages } from './imageReadiness'
import { inspectArtboard, type InspectedSlide } from './layoutInspect'
import { layoutIssues, type LayoutIssue } from './layoutIssues'
import { slideBackgroundToCss } from './paint'
import type { FreeformDocument } from './types'

const CHECK_IMAGE_WAIT_MS = 2_500

function waitForDoubleFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

export async function runEditorLayoutCheck(
  doc: FreeformDocument,
  resolveImage: (src: string) => string,
): Promise<LayoutIssue[]> {
  if (doc.slides.length === 0) return []
  const materialized = mapFreeformImageSources(doc, (src) => resolveImage(src) || src)

  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;opacity:0;z-index:-1;'
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    if ('fonts' in document) {
      await document.fonts.ready.catch(() => undefined)
    }
    const inspected: InspectedSlide[] = []
    for (const slide of materialized.slides) {
      root.render(
        <div
          className="freeform-artboard"
          data-layout-check-slide={slide.id}
          style={{
            width: slide.width,
            height: slide.height,
            background: slideBackgroundToCss(slide.background),
          }}
        >
          <div className="freeform-artwork-clip">
            <FreeformPageBackground slide={slide} presentationOnly />
            <FreeformSceneNodeView
              nodes={slide.nodes}
              slideId={slide.id}
              presentationOnly
              activeParentPath={[]}
              selectedPaths={[]}
              onNodePointerDown={() => undefined}
              onNodeDoubleClick={() => undefined}
              onTextChange={() => undefined}
              onTextFocus={() => undefined}
            />
          </div>
        </div>,
      )
      await waitForDoubleFrame()
      const artboard = host.querySelector<HTMLElement>('[data-layout-check-slide]')
      if (!artboard) continue
      const waited = await waitForFramedImages(artboard, { timeoutMs: CHECK_IMAGE_WAIT_MS })
      await waitForDoubleFrame()
      const imageError = waited.ok
        ? null
        : waited.reason === 'timeout'
          ? '图片加载超时'
          : '图片加载失败'
      inspected.push(inspectArtboard(artboard, slide.id, imageError))
    }
    return layoutIssues(materialized, inspected)
  } finally {
    root.unmount()
    host.remove()
  }
}
