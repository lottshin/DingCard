// Interactive cutout refinement dialog: magic-wand hole eraser, soft erase
// brush, and lossless original-pixel restore brush on a toggleable
// checkerboard / dark / light canvas stage with local undo history.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
type BrushEdge = 'soft' | 'hard'

const MAX_UNDO_STEPS = 20
const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const clampZoom = (v: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(v * 100) / 100))

export function CutoutRefineDialog({
  currentSrc,
  originalBackup,
  onCancel,
  onApply,
}: CutoutRefineDialogProps) {
  const [tool, setTool] = useState<RefineTool>('wand')
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker')
  const [brushSize, setBrushSize] = useState(32)
  const [brushEdge, setBrushEdge] = useState<BrushEdge>('soft')
  const [tolerance, setTolerance] = useState(38)
  const [trimOnApply, setTrimOnApply] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadedVersion, setLoadedVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [undoDepth, setUndoDepth] = useState(0)
  const [redoDepth, setRedoDepth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [spaceDown, setSpaceDown] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const [comparingOriginal, setComparingOriginal] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; displayDiameter: number } | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const workingRef = useRef<Uint8ClampedArray | null>(null)
  const originalRef = useRef<Uint8ClampedArray | null>(null)
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 })
  const alignedWithOriginalRef = useRef(true)
  const undoStackRef = useRef<Uint8ClampedArray[]>([])
  const redoStackRef = useRef<Uint8ClampedArray[]>([])
  const paintingRef = useRef<{ pointerId: number; last: { x: number; y: number } } | null>(null)
  const panDragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null)
  const zoomRef = useRef(1)
  const panRef = useRef({ x: 0, y: 0 })
  const comparingRef = useRef(false)
  const spaceDownRef = useRef(false)
  const toolRef = useRef<RefineTool>('wand')
  toolRef.current = tool

  const setView = useCallback((nextZoom: number, nextPan: { x: number; y: number }) => {
    const z = clampZoom(nextZoom)
    const p = z <= 1 && Math.abs(nextPan.x) < 1 && Math.abs(nextPan.y) < 1 ? { x: 0, y: 0 } : nextPan
    zoomRef.current = z
    panRef.current = p
    setZoom(z)
    setPan(p)
  }, [])

  const resetView = useCallback(() => {
    setView(1, { x: 0, y: 0 })
  }, [setView])

  const stepZoom = useCallback((factor: number) => {
    const next = clampZoom(zoomRef.current * factor)
    if (next <= 1) {
      setView(next, { x: 0, y: 0 })
    } else {
      const ratio = next / zoomRef.current
      setView(next, { x: panRef.current.x * ratio, y: panRef.current.y * ratio })
    }
  }, [setView])

  const flushToCanvas = useCallback((showOriginal?: boolean) => {
    const canvas = canvasRef.current
    const useOriginal = showOriginal ?? comparingRef.current
    const source = useOriginal && originalRef.current ? originalRef.current : workingRef.current
    const { width, height } = sizeRef.current
    if (!canvas || !source || width <= 0 || height <= 0) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(width, height)
    img.data.set(source)
    ctx.putImageData(img, 0, 0)
  }, [])

  const setCompare = useCallback((active: boolean) => {
    if (comparingRef.current === active) return
    comparingRef.current = active
    setComparingOriginal(active)
    flushToCanvas(active)
  }, [flushToCanvas])

  const pushUndo = useCallback(() => {
    const working = workingRef.current
    if (!working) return
    undoStackRef.current.push(new Uint8ClampedArray(working))
    if (undoStackRef.current.length > MAX_UNDO_STEPS) {
      undoStackRef.current.shift()
    }
    redoStackRef.current = []
    setUndoDepth(undoStackRef.current.length)
    setRedoDepth(0)
  }, [])

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop()
    const current = workingRef.current
    if (!prev || !current) return
    redoStackRef.current.push(new Uint8ClampedArray(current))
    if (redoStackRef.current.length > MAX_UNDO_STEPS) {
      redoStackRef.current.shift()
    }
    workingRef.current = prev
    setUndoDepth(undoStackRef.current.length)
    setRedoDepth(redoStackRef.current.length)
    flushToCanvas()
  }, [flushToCanvas])

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop()
    const current = workingRef.current
    if (!next || !current) return
    undoStackRef.current.push(new Uint8ClampedArray(current))
    if (undoStackRef.current.length > MAX_UNDO_STEPS) {
      undoStackRef.current.shift()
    }
    workingRef.current = next
    setUndoDepth(undoStackRef.current.length)
    setRedoDepth(redoStackRef.current.length)
    flushToCanvas()
  }, [flushToCanvas])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    undoStackRef.current = []
    redoStackRef.current = []
    setUndoDepth(0)
    setRedoDepth(0)
    resetView()
    setCompare(false)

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
        setLoadedVersion((v) => v + 1)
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
  }, [currentSrc, originalBackup, flushToCanvas, resetView, setCompare])

  useLayoutEffect(() => {
    if (!loading && !error) {
      flushToCanvas()
    }
  }, [loading, error, loadedVersion, flushToCanvas])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const prevZoom = zoomRef.current
      const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
      const nextZoom = clampZoom(prevZoom * factor)
      if (nextZoom === prevZoom) return
      const rect = stage.getBoundingClientRect()
      const px = event.clientX - (rect.left + rect.width / 2)
      const py = event.clientY - (rect.top + rect.height / 2)
      const ratio = nextZoom / prevZoom
      const prevPan = panRef.current
      const nextPan = nextZoom <= 1
        ? { x: 0, y: 0 }
        : { x: px - (px - prevPan.x) * ratio, y: py - (py - prevPan.y) * ratio }
      setView(nextZoom, nextPan)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [setView])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        handleRedo()
        return
      }
      const target = event.target as HTMLElement | null
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA'
      if (inInput) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (!spaceDownRef.current) {
          spaceDownRef.current = true
          setSpaceDown(true)
          setCursor(null)
        }
        return
      }
      if (event.key === '\\') {
        event.preventDefault()
        setCompare(true)
        return
      }
      if (event.key === '[') {
        event.preventDefault()
        if (toolRef.current === 'wand') setTolerance((v) => Math.max(8, v - 4))
        else setBrushSize((v) => Math.max(6, v - 6))
        return
      }
      if (event.key === ']') {
        event.preventDefault()
        if (toolRef.current === 'wand') setTolerance((v) => Math.min(100, v + 4))
        else setBrushSize((v) => Math.min(160, v + 6))
        return
      }
      if (event.key === '=' || event.key === '+') {
        event.preventDefault()
        stepZoom(1.25)
        return
      }
      if (event.key === '-') {
        event.preventDefault()
        stepZoom(1 / 1.25)
        return
      }
      if (event.key === '0') {
        event.preventDefault()
        resetView()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        spaceDownRef.current = false
        setSpaceDown(false)
      } else if (event.key === '\\') {
        setCompare(false)
      }
    }
    const onBlur = () => {
      spaceDownRef.current = false
      setSpaceDown(false)
      setCompare(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [onCancel, handleUndo, handleRedo, setCompare, stepZoom, resetView])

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
    if (!stage || !pt || tool === 'wand' || spaceDownRef.current || panDragRef.current) {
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

  const onStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button === 1 || (event.button === 0 && spaceDownRef.current)) {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: panRef.current.x,
        originY: panRef.current.y,
      }
      setIsPanning(true)
      setCursor(null)
    }
  }

  const onStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    setView(zoomRef.current, {
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    })
  }

  const endStagePan = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    panDragRef.current = null
    setIsPanning(false)
  }

  const brushHardness = brushEdge === 'hard' ? 0.96 : 0.55

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (spaceDownRef.current || event.button !== 0 || loading || !workingRef.current || comparingRef.current) return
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
      hardness: brushHardness,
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
      hardness: brushHardness,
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
            <>
              <label className="cutout-refine-slider">
                <span>{t('画笔直径')} {brushSize}px</span>
                <input
                  type="range"
                  min={6}
                  max={160}
                  step={2}
                  value={brushSize}
                  data-testid="refine-brush-size"
                  onChange={(event) => setBrushSize(Number(event.currentTarget.value))}
                />
              </label>
              <div className="seg" role="group" aria-label={t('画笔边缘')}>
                <button
                  type="button"
                  className={brushEdge === 'soft' ? 'seg-btn on' : 'seg-btn'}
                  data-testid="refine-edge-soft"
                  onClick={() => setBrushEdge('soft')}
                >
                  {t('柔边')}
                </button>
                <button
                  type="button"
                  className={brushEdge === 'hard' ? 'seg-btn on' : 'seg-btn'}
                  data-testid="refine-edge-hard"
                  onClick={() => setBrushEdge('hard')}
                >
                  {t('硬边')}
                </button>
              </div>
            </>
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

          <div className="cutout-refine-right-tools">
            <div className="seg" role="group" aria-label={t('缩放')}>
              <button
                type="button"
                className="seg-btn"
                aria-label={t('缩小')}
                data-testid="refine-zoom-out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => stepZoom(1 / 1.25)}
              >
                −
              </button>
              <button
                type="button"
                className="seg-btn cutout-refine-zoom-readout"
                title={t('重置缩放')}
                data-testid="refine-zoom-reset"
                onClick={resetView}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-label={t('放大')}
                data-testid="refine-zoom-in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => stepZoom(1.25)}
              >
                +
              </button>
            </div>

            <button
              type="button"
              className={comparingOriginal ? 'ghost cutout-refine-btn is-active' : 'ghost cutout-refine-btn'}
              data-testid="refine-compare-original"
              title={t('按住预览原图（快捷键 \\）')}
              disabled={loading || Boolean(error)}
              onPointerDown={() => setCompare(true)}
              onPointerUp={() => setCompare(false)}
              onPointerLeave={() => setCompare(false)}
              onPointerCancel={() => setCompare(false)}
            >
              {t('按住看原图')}
            </button>

            <button
              type="button"
              className="ghost cutout-refine-btn"
              data-testid="refine-undo"
              disabled={undoDepth === 0}
              onClick={handleUndo}
            >
              {t('撤销')}{undoDepth > 0 ? ` (${undoDepth})` : ''}
            </button>
            <button
              type="button"
              className="ghost cutout-refine-btn"
              data-testid="refine-redo"
              disabled={redoDepth === 0}
              onClick={handleRedo}
            >
              {t('重做')}{redoDepth > 0 ? ` (${redoDepth})` : ''}
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`cutout-refine-stage is-${backdrop}${spaceDown ? ' is-pan-ready' : ''}${isPanning ? ' is-panning' : ''}`}
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={endStagePan}
          onPointerCancel={endStagePan}
        >
          {loading && <div className="cutout-refine-msg">{t('正在加载图片…')}</div>}
          {!loading && error && <div className="cutout-refine-msg is-error">{error}</div>}
          {!loading && !error && (
            <div
              className="cutout-refine-viewport"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
            >
              <canvas
                ref={canvasRef}
                className={
                  spaceDown || isPanning
                    ? 'cutout-refine-canvas'
                    : tool === 'wand'
                      ? 'cutout-refine-canvas is-wand'
                      : 'cutout-refine-canvas is-brush'
                }
                data-testid="cutout-refine-canvas"
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={endPaint}
                onPointerCancel={endPaint}
                onPointerLeave={() => setCursor(null)}
              />
            </div>
          )}
          {comparingOriginal && (
            <div className="cutout-refine-badge" data-testid="refine-original-badge">
              {t('原图预览')}
            </div>
          )}
          {cursor && tool !== 'wand' && !spaceDown && !isPanning && (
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
          <div className="cutout-refine-footer-left">
            <label className="cutout-check">
              <input
                type="checkbox"
                checked={trimOnApply}
                onChange={(event) => setTrimOnApply(event.currentTarget.checked)}
              />
              <span>{t('应用时紧裁透明边')}</span>
            </label>
            <span className="cutout-refine-hint">{t('滚轮缩放 · 空格拖动 · [ ] 调大小 · \\ 对比原图')}</span>
          </div>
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
