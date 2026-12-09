// Interactive cutout refinement dialog: magic-wand hole eraser, soft erase
// brush, and lossless original-pixel restore brush on a toggleable
// checkerboard / dark / light canvas stage with local undo history.

import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { CloseIcon } from '../ui/icons'
import {
  floodEraseAtPoint,
  loadImageToPixels,
  paintAlphaBrushStroke,
  pixelsToPngDataUrl,
  trimTransparentBounds,
} from './imageCutout'

export interface CutoutOriginalBackup {
  src: string
  trimOffset?: { x: number; y: number; sourceWidth: number; sourceHeight: number }
}

export interface CutoutRefineApplyResult {
  dataUrl: string
  trimOffset?: { x: number; y: number; sourceWidth: number; sourceHeight: number }
}

interface CutoutRefineDialogProps {
  currentSrc: string
  originalBackup: CutoutOriginalBackup | null
  onCancel: () => void
  onApply: (result: CutoutRefineApplyResult) => void
}

type RefineTool = 'wand' | 'erase' | 'restore'
type BackdropMode = 'checker' | 'dark' | 'light'

const MAX_UNDO_STEPS = 16

export function CutoutRefineDialog({
  currentSrc,
  originalBackup,
  onCancel,
  onApply,
}: CutoutRefineDialogProps) {
  const [tool, setTool] = useState<RefineTool>('wand')
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker')
  const [brushSize, setBrushSize] = useState(32)
  const [tolerance, setTolerance] = useState(38)
  const [trimOnApply, setTrimOnApply] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [undoDepth, setUndoDepth] = useState(0)
  const [cursor, setCursor] = useState<{ x: number; y: number; displayDiameter: number } | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const workingRef = useRef<Uint8ClampedArray | null>(null)
  const originalRef = useRef<Uint8ClampedArray | null>(null)
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 })
  const alignedWithOriginalRef = useRef(true)
  const undoStackRef = useRef<Uint8ClampedArray[]>([])
  const paintingRef = useRef<{ pointerId: number; last: { x: number; y: number } } | null>(null)

  const flushToCanvas = useCallback(() => {
    const canvas = canvasRef.current
    const working = workingRef.current
    const { width, height } = sizeRef.current
    if (!canvas || !working || width <= 0 || height <= 0) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(width, height)
    img.data.set(working)
    ctx.putImageData(img, 0, 0)
  }, [])

  const pushUndo = useCallback(() => {
    const working = workingRef.current
    if (!working) return
    undoStackRef.current.push(new Uint8ClampedArray(working))
    if (undoStackRef.current.length > MAX_UNDO_STEPS) {
      undoStackRef.current.shift()
    }
    setUndoDepth(undoStackRef.current.length)
  }, [])

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop()
    if (!prev) return
    workingRef.current = prev
    setUndoDepth(undoStackRef.current.length)
    flushToCanvas()
  }, [flushToCanvas])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    undoStackRef.current = []
    setUndoDepth(0)

    void (async () => {
      try {
        const current = await loadImageToPixels(currentSrc, 1800)
        if (cancelled) return

        let workW = current.width
        let workH = current.height
        let workRgba = current.rgba
        let origRgba: Uint8ClampedArray = new Uint8ClampedArray(current.rgba)
        let alignedWithOriginal = !originalBackup?.src

        if (originalBackup?.src) {
          try {
            const orig = await loadImageToPixels(originalBackup.src, 1800)
            if (cancelled) return
            const off = originalBackup.trimOffset
            if (
              off
              && orig.width === off.sourceWidth
              && orig.height === off.sourceHeight
              && off.x + current.width <= orig.width
              && off.y + current.height <= orig.height
            ) {
              // Expand trimmed cutout back into the original full canvas so Restore recovers any cropped edge.
              workW = orig.width
              workH = orig.height
              const expanded = new Uint8ClampedArray(workW * workH * 4)
              for (let y = 0; y < current.height; y += 1) {
                const srcStart = y * current.width * 4
                const dstStart = ((off.y + y) * workW + off.x) * 4
                expanded.set(current.rgba.subarray(srcStart, srcStart + current.width * 4), dstStart)
              }
              workRgba = expanded
              origRgba = orig.rgba
              alignedWithOriginal = true
            } else if (orig.width === current.width && orig.height === current.height) {
              origRgba = orig.rgba
              alignedWithOriginal = true
            }
          } catch {
            // Fall back to starting cutout snapshot if original backup cannot be decoded.
          }
        }

        sizeRef.current = { width: workW, height: workH }
        workingRef.current = workRgba
        originalRef.current = origRgba
        alignedWithOriginalRef.current = alignedWithOriginal
        setLoading(false)
        requestAnimationFrame(() => flushToCanvas())
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('图片加载失败，请重试'))
          setLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [currentSrc, originalBackup, flushToCanvas])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        handleUndo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel, handleUndo])

  const imagePointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const { width, height } = sizeRef.current
    if (!canvas || width <= 0 || height <= 0) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const scaleX = width / rect.width
    const scaleY = height / rect.height
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
      displayScale: rect.width / width,
    }
  }

  const updateCursor = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stage = stageRef.current
    const pt = imagePointFromEvent(event)
    if (!stage || !pt || tool === 'wand') {
      setCursor(null)
      return
    }
    const stageRect = stage.getBoundingClientRect()
    setCursor({
      x: event.clientX - stageRect.left,
      y: event.clientY - stageRect.top,
      displayDiameter: Math.max(8, brushSize * pt.displayScale),
    })
  }

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || loading || !workingRef.current) return
    const pt = imagePointFromEvent(event)
    if (!pt) return
    event.preventDefault()

    const { width, height } = sizeRef.current
    if (tool === 'wand') {
      pushUndo()
      const res = floodEraseAtPoint(workingRef.current, width, height, pt.x, pt.y, { tolerance })
      if (res.erasedPixels > 0) {
        workingRef.current = res.rgba
        flushToCanvas()
      } else {
        undoStackRef.current.pop()
        setUndoDepth(undoStackRef.current.length)
      }
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    pushUndo()
    paintingRef.current = { pointerId: event.pointerId, last: { x: pt.x, y: pt.y } }
    paintAlphaBrushStroke(workingRef.current, originalRef.current, width, height, pt, pt, {
      mode: tool,
      radius: brushSize / 2,
    })
    flushToCanvas()
  }

  const onCanvasPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    updateCursor(event)
    const active = paintingRef.current
    if (!active || active.pointerId !== event.pointerId || !workingRef.current) return
    const pt = imagePointFromEvent(event)
    if (!pt) return
    event.preventDefault()
    const { width, height } = sizeRef.current
    paintAlphaBrushStroke(workingRef.current, originalRef.current, width, height, active.last, pt, {
      mode: tool === 'restore' ? 'restore' : 'erase',
      radius: brushSize / 2,
    })
    active.last = { x: pt.x, y: pt.y }
    flushToCanvas()
  }

  const endPaint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = paintingRef.current
    if (!active || active.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    paintingRef.current = null
  }

  const handleApply = () => {
    const working = workingRef.current
    const { width, height } = sizeRef.current
    if (!working || width <= 0 || height <= 0) return
    if (trimOnApply) {
      const trimmed = trimTransparentBounds(working, width, height, 2)
      const dataUrl = pixelsToPngDataUrl(trimmed.rgba, trimmed.width, trimmed.height)
      onApply({
        dataUrl,
        ...(alignedWithOriginalRef.current
          ? { trimOffset: { x: trimmed.bounds.x, y: trimmed.bounds.y, sourceWidth: width, sourceHeight: height } }
          : {}),
      })
      return
    }
    const dataUrl = pixelsToPngDataUrl(working, width, height)
    onApply({
      dataUrl,
      ...(alignedWithOriginalRef.current
        ? { trimOffset: { x: 0, y: 0, sourceWidth: width, sourceHeight: height } }
        : {}),
    })
  }

  return (
    <div
      className="cutout-refine-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('抠图精修')}
      data-testid="cutout-refine-dialog"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div className="cutout-refine-modal">
        <div className="cutout-refine-header">
          <div>
            <h3>{t('抠图精修')}</h3>
            <p className="cutout-refine-sub">
              {tool === 'wand'
                ? t('点击封闭背景孔洞（如耳罩缝隙、杯柄内侧）即可一键点消')
                : tool === 'erase'
                  ? t('拖动涂抹擦除多余残影或杂边')
                  : t('拖动涂抹从原图无损刷回被误删的局部细节')}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label={t('关闭面板')} onClick={onCancel}>
            <CloseIcon />
          </button>
        </div>

        <div className="cutout-refine-toolbar">
          <div className="seg" role="group" aria-label={t('精修工具')}>
            <button
              type="button"
              className={tool === 'wand' ? 'seg-btn on' : 'seg-btn'}
              data-testid="refine-tool-wand"
              onClick={() => { setTool('wand'); setCursor(null) }}
            >
              {t('魔棒点消')}
            </button>
            <button
              type="button"
              className={tool === 'erase' ? 'seg-btn on' : 'seg-btn'}
              data-testid="refine-tool-erase"
              onClick={() => setTool('erase')}
            >
              {t('橡皮擦')}
            </button>
            <button
              type="button"
              className={tool === 'restore' ? 'seg-btn on' : 'seg-btn'}
              data-testid="refine-tool-restore"
              onClick={() => setTool('restore')}
            >
              {t('还原画笔')}
            </button>
          </div>

          {tool === 'wand' ? (
            <label className="cutout-refine-slider">
              <span>{t('点消容差')} {tolerance}</span>
              <input
                type="range"
                min={8}
                max={100}
                step={2}
                value={tolerance}
                data-testid="refine-tolerance"
                onChange={(event) => setTolerance(Number(event.currentTarget.value))}
              />
            </label>
          ) : (
            <label className="cutout-refine-slider">
              <span>{t('画笔直径')} {brushSize}px</span>
              <input
                type="range"
                min={8}
                max={140}
                step={2}
                value={brushSize}
                data-testid="refine-brush-size"
                onChange={(event) => setBrushSize(Number(event.currentTarget.value))}
              />
            </label>
          )}

          <div className="seg" role="group" aria-label={t('预览背景')}>
            <button
              type="button"
              className={backdrop === 'checker' ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setBackdrop('checker')}
            >
              {t('透明格')}
            </button>
            <button
              type="button"
              className={backdrop === 'dark' ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setBackdrop('dark')}
            >
              {t('深底')}
            </button>
            <button
              type="button"
              className={backdrop === 'light' ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setBackdrop('light')}
            >
              {t('浅底')}
            </button>
          </div>

          <button
            type="button"
            className="ghost cutout-refine-undo"
            data-testid="refine-undo"
            disabled={undoDepth === 0}
            onClick={handleUndo}
          >
            {t('撤销')} {undoDepth > 0 ? `(${undoDepth})` : ''}
          </button>
        </div>

        <div ref={stageRef} className={`cutout-refine-stage is-${backdrop}`}>
          {loading && <div className="cutout-refine-msg">{t('正在加载图片…')}</div>}
          {!loading && error && <div className="cutout-refine-msg is-error">{error}</div>}
          {!loading && !error && (
            <canvas
              ref={canvasRef}
              className={tool === 'wand' ? 'cutout-refine-canvas is-wand' : 'cutout-refine-canvas is-brush'}
              data-testid="cutout-refine-canvas"
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={endPaint}
              onPointerCancel={endPaint}
              onPointerLeave={() => setCursor(null)}
            />
          )}
          {cursor && tool !== 'wand' && (
            <div
              className={`cutout-refine-cursor is-${tool}`}
              style={{
                left: cursor.x,
                top: cursor.y,
                width: cursor.displayDiameter,
                height: cursor.displayDiameter,
              }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="cutout-refine-footer">
          <label className="cutout-check">
            <input
              type="checkbox"
              checked={trimOnApply}
              onChange={(event) => setTrimOnApply(event.currentTarget.checked)}
            />
            <span>{t('应用时紧裁透明边')}</span>
          </label>
          <div className="cutout-refine-actions">
            <button type="button" className="ghost" onClick={onCancel}>{t('取消')}</button>
            <button
              type="button"
              className="accent"
              data-testid="refine-apply"
              disabled={loading || Boolean(error)}
              onClick={handleApply}
            >
              {t('应用精修')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
