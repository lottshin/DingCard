/** The documentVersion a fresh freeform document carries; older versions migrate to it. */
export const FREEFORM_DOCUMENT_VERSION = 44

export interface FreeformDocument {
  documentVersion: typeof FREEFORM_DOCUMENT_VERSION
  slides: FreeformSlide[]
  activeSlideId: string
}

export interface ImageFraming {
  focusX: number
  focusY: number
  zoom: number
}

export type SlideTextureKind = 'grain' | 'paper' | 'halftone'

/** Subtle tactile texture overlay painted above the page background (under nodes). */
export interface SlideTexture {
  kind: SlideTextureKind
  /** Overlay strength in (0, 1]; absent uses the default (0.35). */
  opacity?: number
}

export interface FreeformSlide {
  id: string
  name: string
  width: number
  height: number
  background: SlideBackground
  /** Optional tactile overlay texture (grain / paper / halftone) above any background. */
  texture?: SlideTexture
  nodes: FreeformSceneNode[]
  /** Editor guides (v10); page-relative lines that never render into exports. */
  guides?: FreeformGuide[]
}

/** One ruler-dragged guide line on a page (v10). */
export interface FreeformGuide {
  id: string
  /** 'x' is a vertical line at that x position; 'y' is a horizontal one. */
  axis: 'x' | 'y'
  /** Page-relative position in [0, width] / [0, height]. */
  position: number
}

/** One color stop on a multi-stop gradient; offsets ascend in [0, 1]. */
export interface GradientStop {
  offset: number
  color: string
  /** Optional stop opacity in [0, 1]; absent means fully opaque (1). */
  opacity?: number
}

export type ColorPaint =
  | { type: 'solid'; color: string; opacity?: number }
  | { type: 'linear-gradient'; from: string; to: string; angle: number }
  | { type: 'linear-gradient'; stops: GradientStop[]; angle: number }
  /** The v12 centered radial gradient; the radius is the box's farthest corner. */
  | { type: 'radial-gradient'; stops: GradientStop[] }

/** A picture filling its box, framed like an image node: shape fills, and page backgrounds (v16). */
export interface ImagePaint {
  type: 'image'
  src: string
  fit: 'cover' | 'contain'
  framing: ImageFraming
}

/** A patterned page (v32): a flat base colour with one repeating motif over it. */
export interface PatternPaint {
  type: 'pattern'
  /** The flat colour under the motif. */
  color: string
  /** The colour the motif itself draws in. */
  patternColor: string
  /** The motif drawn over the base. */
  pattern: 'dots' | 'grid' | 'lines' | 'checks' | 'grain' | 'paper' | 'halftone'
  /** One repeat of the motif, in px: 8–64. */
  size: number
}

export type SlideBackground =
  | ColorPaint
  | { type: 'transparent' }
  /** A picture filling the page (v16), under everything on it. */
  | ImagePaint
  /** A patterned page (v32), under everything on it. */
  | PatternPaint

export interface SceneNodeState {
  id: string
  name: string
  locked: boolean
  hidden: boolean
}

/** Drop shadow in px; rendered per leaf kind (box/text shadow or drop-shadow). */
export interface ShadowPaint {
  color: string
  blur: number
  offsetX: number
  offsetY: number
  /** Shadow opacity 0–1 (absent means 1 for legacy documents). */
  opacity?: number
  /** Spread radius in px (-100..200, applied on box-shadow elements). */
  spread?: number
  /** Inner shadow flag (applied as `inset` on box-shadow elements). */
  inset?: boolean
}

/**
 * CSS-like filter stack; every value is optional inside the object but at
 * least one must be present. 1 means "unchanged" for the multipliers.
 */
export interface SceneFilter {
  brightness?: number
  contrast?: number
  saturation?: number
  blur?: number
  /** Colour-wheel rotation in degrees (v18); 0/360 leaves colours alone. */
  hue?: number
  /** Desaturation towards grey (v18), 0–1. */
  grayscale?: number
  /** Yellowed vintage cast (v18), 0–1. */
  sepia?: number
}

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export interface FreeformElementBase extends SceneNodeState {
  type: 'text' | 'image' | 'shape' | 'line' | 'path' | 'qrcode' | 'chart' | 'table' | 'timeline' | 'progress'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  /** Internal uniform scale used to preserve visual lengths across groups. */
  scale: number
  /** Element opacity in [0, 1]; absent means fully opaque. */
  opacity?: number
  /** Drop shadow; absent means none. */
  shadow?: ShadowPaint
  /** Filter stack; absent means unfiltered. */
  filter?: SceneFilter
  /** Blend mode against the artwork below; absent means normal. */
  blendMode?: BlendMode
}

/**
 * A text effect (v17), drawn by textEffects.ts. `amount` (0–100) sizes it as a
 * share of the font size; `angle` (0–360, 0 to the right, 90 down) points it;
 * colours are #RRGGBB.
 */
export type TextEffect =
  /** A glow in `color` around the words. */
  | { type: 'neon'; color: string; amount: number }
  /** An outline outside the words, sticker style. */
  | { type: 'outline'; color: string; amount: number }
  /** Only the words' outline, in their own colour. */
  | { type: 'hollow'; amount: number }
  /** Hollow words over a solid copy shifted along `angle`. */
  | { type: 'splice'; color: string; amount: number; angle: number }
  /** A hard shadow shifted along `angle`. */
  | { type: 'offset'; color: string; amount: number; angle: number }
  /** Two fading copies along `angle`. */
  | { type: 'echo'; color: string; amount: number; angle: number }
  /** Copies in two colours split left and right. */
  | { type: 'glitch'; color: string; color2: string; amount: number }
  /** A solid 3D block along `angle`. */
  | { type: 'extrude'; color: string; amount: number; angle: number }
  /** A label block behind each line; `radius` (0–100) rounds it. */
  | { type: 'background'; color: string; amount: number; radius: number }
  /** A highlighter band across the lower part of each line. */
  | { type: 'marker'; color: string; amount: number }

/**
 * Additive styling for a character range [start, end) inside a text
 * element's plain `text`. Canonical spans are sorted, non-overlapping, and
 * carry at least one of bold/color/highlight/underline/strike/fontSize.
 */
export interface RichTextSpan {
  start: number
  end: number
  bold?: true
  color?: string
  /** Highlight colour behind the characters (v16). */
  highlight?: string
  /** Underlined characters (v16). */
  underline?: true
  /** Struck-through characters (v20): a crossed-out price. */
  strike?: true
  /** The characters' own size in px (v20): the ¥ small, the 99 big. */
  fontSize?: number
}

/** How a text's lines sit across its box; `justify` (v20) spreads full lines edge to edge. */
export type TextAlign = 'left' | 'center' | 'right' | 'justify'

/** Where a text's lines sit in a box taller than they are (v20); absent means at the top. */
export type TextVerticalAlign = 'middle' | 'bottom'

/** A text whose paragraphs are list items (v20): a bullet or its number before each, hanging indent. */
export type TextList = 'bullet' | 'number'

export interface FreeformTextElement extends FreeformElementBase {
  type: 'text'
  text: string
  /** Optional rich text spans over `text`; absent means plain text. */
  spans?: RichTextSpan[]
  fontSize: number
  fontFamily: string
  textFill: ColorPaint
  align: TextAlign
  fontWeight: 'normal' | 'bold'
  /** Where the lines sit in a taller box (v20); absent means at the top. */
  verticalAlign?: TextVerticalAlign
  /** Extra space between paragraphs in px (v20); absent means none. */
  paragraphSpacing?: number
  /** Each paragraph a list item (v20); absent means plain paragraphs. */
  list?: TextList
  /** Unitless line-height multiplier; absent uses the browser default. */
  lineHeight?: number
  /** Letter spacing in px; may be negative for tighter tracking. */
  letterSpacing?: number
  /** Italic text; absent means upright. */
  italic?: true
  /** Vertical text flow (v9); absent means horizontal. */
  vertical?: true
  /** Circular arc curvature (-100..100, non-zero); positive arches up, negative bowls down. */
  curve?: number
  /** One text effect (v17); absent means none. */
  effect?: TextEffect
  /** Text outline color (v8); absent means no outline. */
  stroke?: string
  /** Text outline width in px (v8). */
  strokeWidth?: number
}

export interface FreeformImageElement extends FreeformElementBase {
  type: 'image'
  src: string
  alt: string
  fit: 'cover' | 'contain'
  framing: ImageFraming
  /** Corner radius in px; undefined keeps the picture square (v28). */
  cornerRadius?: number
  /** Frame colour drawn around the picture (v29). */
  stroke?: string
  /** Frame thickness in px; the frame shows when both colour and width are set (v29). */
  strokeWidth?: number
  /** Mirror the picture left-right (v40). */
  flipX?: boolean
  /** Mirror the picture top-bottom (v40). */
  flipY?: boolean
}

export interface FreeformShapeElement extends FreeformElementBase {
  type: 'shape'
  shape: 'rect' | 'ellipse' | 'triangle' | 'star' | 'hexagon' | 'diamond' | 'pentagon' | 'heart' | 'bubble'
  fill: ShapeFill
  stroke: string
  strokeWidth: number
  /** Corner radius in px; rendered for rect shapes (overrides the 16px default). */
  cornerRadius?: number
  /** Star inner-vertex radius as a ratio of the outer one, 0.15–0.85 (v21). */
  starInnerRatio?: number
  /** Speech-bubble tail position along the bottom edge, 0.05–0.95 (v21). */
  bubbleTailX?: number
  /** Dashed outline length in px, dash = gap; absent means solid (v41). */
  strokeDash?: number
  /** Per-corner radii in px for rect shapes (v42); overrides cornerRadius. */
  cornerRadii?: CornerRadii
  /** Backdrop blur radius in px (glassmorphism, 0–80); absent means none. */
  backdropBlur?: number
  /** Mirror the shape left-right (v40). */
  flipX?: boolean
  /** Mirror the shape top-bottom (v40). */
  flipY?: boolean
}

/** The four corner radii of a rounded rect, clockwise from the top-left. */
export interface CornerRadii {
  topLeft: number
  topRight: number
  bottomRight: number
  bottomLeft: number
}

/** One endpoint decoration on a line; 'arrow' and 'dot' draw at the endpoint. */
export type LineEndpointCap = 'none' | 'arrow' | 'dot'

/** One vertex of a polyline, in node-local (unrotated) box coordinates. */
export interface LinePoint {
  x: number
  y: number
}

export interface FreeformLineElement extends FreeformElementBase {
  type: 'line'
  lineKind: 'line' | 'arrow'
  stroke: string
  strokeWidth: number
  /** Unified dash length in px (dash = gap); absent means solid. */
  dash?: number
  /** Stroke cap; absent means round. */
  cap?: 'round' | 'butt' | 'square'
  /** Start endpoint decoration (v13); absent defers to lineKind. */
  startCap?: LineEndpointCap
  /** End endpoint decoration (v13); absent defers to lineKind. */
  endCap?: LineEndpointCap
  /**
   * Polyline vertices (v14), 2–64 points inside the node box; absent renders
   * the classic horizontal segment. The first/last point carry the endpoint caps.
   */
  points?: LinePoint[]
}

/** The coordinate space a path's `d` is written in (v15); it stretches to fill the node box. */
export interface PathViewBox {
  x: number
  y: number
  width: number
  height: number
}

/** A path fills with a color paint, not at all, or (v19) a picture — turning
 * any hand-drawn outline, icon or sticker into an image frame. */
export type PathFill = ColorPaint | { type: 'transparent' } | ImagePaint

/**
 * A vector drawing (v15): SVG path data in its own viewBox, stretched to the
 * node box. The stroke is measured in viewBox units, so it grows and shrinks
 * with the drawing and stays even when the box changes aspect.
 */
export interface FreeformPathElement extends FreeformElementBase {
  type: 'path'
  /** SVG path data in viewBox coordinates. */
  d: string
  viewBox: PathViewBox
  fill: PathFill
  /** Stroke color (#RRGGBB); a strokeWidth of 0 draws no stroke. */
  stroke: string
  /** Stroke width in viewBox units. */
  strokeWidth: number
  /** Unified dash length in viewBox units (dash = gap); absent means solid. */
  dash?: number
  /** Stroke cap; absent means round. */
  cap?: 'round' | 'butt' | 'square'
  /** Stroke corner join; absent means round. */
  join?: 'round' | 'miter' | 'bevel'
  /** How overlapping subpaths fill; absent means nonzero. */
  fillRule?: 'nonzero' | 'evenodd'
  /** Mirror the drawing left-right (v40). */
  flipX?: boolean
  /** Mirror the drawing top-bottom (v40). */
  flipY?: boolean
}

/** A QR code's error correction level (v22); absent means M. */
export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H'
/** A QR code's module shape (v23); absent means square. */
export type QrModuleStyle = 'square' | 'rounded' | 'dot'

export interface FreeformQrCodeElement extends FreeformElementBase {
  type: 'qrcode'
  /** The text or URL the code carries (v22); 1–512 characters. */
  payload: string
  /** Module colour (#RRGGBB, v22). */
  dark: string
  /** Background colour (#RRGGBB, v22). */
  light: string
  /** Error correction level (v22); absent means M. */
  ecl?: QrErrorCorrectionLevel
  /** Module shape (v23); absent means square. The finder patterns stay
   *  square in every style so the code keeps scanning. */
  moduleStyle?: QrModuleStyle
  /**
   *  A logo drawn over the code's centre (v25): an image reference, a public
   *  path or a URL. Rendering forces error correction H so the covered
   *  modules stay recoverable.
   */
  logoSrc?: string
  /**
   *  The blank margin around the code, in module units (v30): 0–4.
   *  Absent keeps the default 2 the spec recommends.
   */
  quietZone?: number
}

/** One series of a chart (v26): its own colour and one value per category. */
export interface FreeformChartSeries {
  /** The legend name, up to 12 characters; absent means an unnamed series. */
  name?: string
  /** One non-negative value per label (v24 carried this on the element). */
  values: number[]
  /** The series colour (#RRGGBB, v24's accent). */
  color: string
}

export interface FreeformChartElement extends FreeformElementBase {
  type: 'chart'
  /** Which chart is drawn (v24). */
  chartKind: 'bar' | 'ring' | 'line' | 'radar'
  /** One category label per point, 1–24 characters (v24). */
  labels: string[]
  /** The drawn series, 1–3 of them (v26; v24–v25 carried one on the element). */
  series: FreeformChartSeries[]
  /** Draw the value on each point (v24); absent means off. */
  showValues?: true
  /**
   *  How a bar chart stacks its series (v27); absent means grouped side by
   *  side. Stacked piles one column per category; percent normalises each
   *  column to 100%.
   */
  barMode?: 'grouped' | 'stacked' | 'percent'
  /**
   *  Override the legend rule (v31): absent keeps the automatic behaviour
   *  (a legend once two or more series are named), `true` shows it as soon
   *  as one series is named, `false` hides it altogether.
   */
  showLegend?: boolean
  /**
   *  Hide the y-axis grid lines and tick labels (v33): absent keeps them
   *  drawn; `false` removes them and lets the plot run to the left edge.
   */
  showTicks?: boolean
  /** The labels', ticks' and legend's text colour (v43); absent keeps the dark grey ink. */
  ink?: string
}

/**
 *  A table (v34): rows × cols of short text cells, an optional bold header
 *  row and optional zebra stripes, laid out on an even grid.
 */
export interface FreeformTableElement extends FreeformElementBase {
  type: 'table'
  /** Body + header rows altogether, 2–12 (v34). */
  rows: number
  /** Columns, 1–6 (v34). */
  cols: number
  /** Cell texts row-major, exactly rows × cols of them (v34). */
  cells: string[]
  /**
   *  Draw the first row as a bold header (v34): absent keeps it drawn;
   *  `false` turns every row into a plain body row.
   */
  headerRow?: boolean
  /** Shade alternating body rows (v34); absent keeps them plain. */
  striped?: boolean
  /** The ink for cell text and grid lines (v35); absent keeps the default gray. */
  ink?: string
  /** The header row's fill (v35); absent tints the ink like the sample table. */
  headerFill?: string
  /** The zebra stripes' fill (v35); absent tints the ink like the sample table. */
  stripeFill?: string
  /** Relative column weights, one per column (v35); absent splits evenly. */
  colWidths?: number[]
  /**
   *  Which grid lines are drawn (v44): absent or 'all' every line, 'rows' a
   *  rule under every row, 'three-line' heavy top and bottom rules with a
   *  light one under the header, 'none' no lines.
   */
  grid?: FreeformTableGrid
  /** The grid lines' colour (v44); absent tints the ink like the sample table. */
  lineColor?: string
  /** The grid lines' width in px, 0.5–24 (v44); absent keeps 1px. */
  lineWidth?: number
  /** The cell text size in px, 8–96 (v44); absent fits the text to the rows. */
  fontSize?: number
}

/** A table's grid lines (v44). */
export type FreeformTableGrid = 'all' | 'rows' | 'three-line' | 'none'

/** One entry on a timeline: an optional short label (a date, a step) and its text. */
export interface FreeformTimelineItem {
  label?: string
  text: string
}

export interface FreeformTimelineElement extends FreeformElementBase {
  type: 'timeline'
  /** 2–8 entries down the spine (v36). */
  items: FreeformTimelineItem[]
  /** The spine's and dots' colour (v36); absent keeps the blue accent. */
  accent?: string
  /** Entries side by side under a top spine instead of down a left one (v37). */
  horizontal?: boolean
  /** The entries' text colour (v37); absent keeps the dark grey ink. */
  ink?: string
}

export interface FreeformProgressElement extends FreeformElementBase {
  type: 'progress'
  /** A bar across the element or a ring around its centre (v38). */
  progressKind: 'bar' | 'ring'
  /** How much of the goal is done, 0–100 with at most one decimal (v38). */
  value: number
  /** The done part's colour (v38); absent keeps the blue accent. */
  accent?: string
  /** The goal's name, above the bar or under the ring's share (v39). */
  label?: string
  /** The track's colour (v39); absent tints the accent to 14%. */
  trackFill?: string
  /** The goal's name colour (v43); absent keeps the dark grey ink. */
  ink?: string
}

export type FreeformElement =
  | FreeformTextElement
  | FreeformImageElement
  | FreeformShapeElement
  | FreeformLineElement
  | FreeformPathElement
  | FreeformQrCodeElement
  | FreeformChartElement
  | FreeformTableElement
  | FreeformTimelineElement
  | FreeformProgressElement

/**
 * A scene path contains node IDs from a slide root to one node. The empty
 * path represents the slide-root container rather than a node.
 */
export type ScenePath = readonly string[]

export type FreeformSceneLeaf = FreeformElement

export interface FreeformGroupNode extends SceneNodeState {
  type: 'group'
  /** Group origin in its direct parent's coordinate system. */
  x: number
  y: number
  rotation: number
  scale: number
  children: FreeformSceneNode[]
}

export type FreeformSceneNode = FreeformSceneLeaf | FreeformGroupNode

export type SceneIdFactory = () => string

export interface FreeformNodeContentPatch {
  text?: string
  src?: string
  alt?: string
  /** A path's drawing (v15); valid SVG path data in its viewBox. */
  d?: string
  /** A path's coordinate space (v15). */
  viewBox?: PathViewBox
  /** A QR code's text or URL (v22). */
  payload?: string
  /** A chart's category labels (v24), replaced wholesale. */
  labels?: string[]
  /** A chart's series (v26), replaced wholesale with their values and colours. */
  series?: FreeformChartSeries[]
  /** A table's row count (v34), resized with its cells. */
  rows?: number
  /** A table's column count (v34), resized with its cells. */
  cols?: number
  /** A table's cell texts (v34), row-major, replaced wholesale. */
  cells?: string[]
  /** A table's relative column weights (v35), one per column, replaced wholesale. */
  colWidths?: number[]
  /** A timeline's entries (v36), replaced wholesale. */
  items?: FreeformTimelineItem[]
  /** A progress element's done share (v38), 0–100 with at most one decimal. */
  value?: number
  /** A progress element's goal name (v39), 1–12 characters. */
  label?: string
}

export interface FreeformNodeStylePatch {
  /** A text's effect (v17); `null` removes it. */
  effect?: TextEffect | null
  /** A text's size, or a table's cell text size (v44, `null` refits it to the rows). */
  fontSize?: number | null
  fontFamily?: string
  textFill?: ColorPaint
  align?: TextAlign
  fontWeight?: 'normal' | 'bold'
  /** Where the lines sit in the box (v20); `'top'` or `null` restores the top. */
  verticalAlign?: TextVerticalAlign | 'top' | null
  /** Space between paragraphs in px (v20); `null` or `0` clears it. */
  paragraphSpacing?: number | null
  /** Make the paragraphs a list (v20); `null` makes them plain again. */
  list?: TextList | null
  /** Replace the text element's spans wholesale; `[]` clears them. */
  spans?: RichTextSpan[]
  /** Unitless line-height multiplier; `null` clears it back to the browser default. */
  lineHeight?: number | null
  /** Letter spacing in px (negative tightens); `null` clears it. */
  letterSpacing?: number | null
  /** Toggle italics; `false` clears the stored italic flag. */
  italic?: boolean
  /** Toggle vertical text flow (v9); `false` restores horizontal. */
  vertical?: boolean
  /** Circular arc curvature (-100..100); `null` or `0` restores straight text. */
  curve?: number | null
  /** Rectangle corner radius in px; `null` clears it. */
  cornerRadius?: number | null
  /** Element opacity in [0, 1]; `1` restores fully opaque. */
  opacity?: number
  /** Replace the element's drop shadow; `null` clears it. */
  shadow?: ShadowPaint | null
  /** Replace the element's filter stack; `null` clears it. */
  filter?: SceneFilter | null
  /** Blend mode against the artwork below; `null` restores normal. */
  blendMode?: BlendMode | null
  fit?: 'cover' | 'contain'
  framing?: ImageFraming
  shape?: 'rect' | 'ellipse' | 'triangle' | 'star' | 'hexagon' | 'diamond' | 'pentagon' | 'heart' | 'bubble'
  /** Star inner-vertex radius ratio, 0.15–0.85; `null` restores the default look (v21). */
  starInnerRatio?: number | null
  /** Speech-bubble tail position along the bottom edge, 0.05–0.95 (v21). */
  bubbleTailX?: number | null
  /** Shape outline dash length in px (v41); `null` restores a solid line. */
  strokeDash?: number | null
  /** Per-corner rect radii (v42); `null` restores the uniform `cornerRadius`. */
  cornerRadii?: CornerRadii | null
  /** Shape backdrop blur radius in px (0–80, glassmorphism); `null` or `0` clears it. */
  backdropBlur?: number | null
  /** Shape fill, or a path fill (v15; no picture fills on paths). */
  fill?: ShapeFill
  /** Shape/line/path stroke color, or the text outline color; text `null` clears it. */
  stroke?: string | null
  /** Shape/line/path stroke width, or the text outline width; text `null` clears it. */
  strokeWidth?: number | null
  lineKind?: 'line' | 'arrow'
  /** Unified dash length (px on lines, viewBox units on paths); `null` restores a solid stroke. */
  dash?: number | null
  cap?: 'round' | 'butt' | 'square'
  /** Path stroke corner join (v15). */
  join?: 'round' | 'miter' | 'bevel'
  /** Path fill rule for overlapping subpaths (v15). */
  fillRule?: 'nonzero' | 'evenodd'
  /** Line start endpoint decoration (v13); `null` defers to lineKind. */
  startCap?: LineEndpointCap | null
  /** Line end endpoint decoration (v13); `null` defers to lineKind. */
  endCap?: LineEndpointCap | null
  /** Replace the line's polyline vertices (v14) wholesale. */
  points?: LinePoint[]
  /** QR module colour (v22); `null` restores ink black. */
  dark?: string | null
  /** QR background colour (v22); `null` restores white. */
  light?: string | null
  /** QR error correction level (v22); `null` restores M. */
  ecl?: QrErrorCorrectionLevel | null
  /** QR module shape (v23); `null` restores square. */
  moduleStyle?: QrModuleStyle | null
  /** QR centre logo (v25); `null` removes it. */
  logoSrc?: string | null
  /** QR quiet zone in module units, 0–4 (v30); `null` restores 2. */
  quietZone?: number | null
  /** Which chart is drawn (v24); like the shape switcher on shapes. */
  chartKind?: 'bar' | 'ring' | 'line' | 'radar'
  /** Which progress is drawn (v38): a bar across or a ring around. */
  progressKind?: 'bar' | 'ring'
  /**
   *  Every series' colour at once (#RRGGBB, v24); `null` restores the default
   *  blue. Series carry their own colours since v26 — this key keeps old
   *  history entries replayable.
   */
  accent?: string | null
  /** Draw the value on each chart point (v24); `null` turns it off. */
  showValues?: true | null
  /** Bar stacking (v27); `null` restores grouped. */
  barMode?: 'grouped' | 'stacked' | 'percent' | null
  /** Legend override (v31); `null` restores the automatic rule. */
  showLegend?: boolean | null
  /** Axis-tick override (v33); `null` restores the drawn ticks. */
  showTicks?: boolean | null
  /** Table header row (v34); `null` restores the drawn header. */
  headerRow?: boolean | null
  /** Table zebra stripes (v34); `null` restores the plain body. */
  striped?: boolean | null
  /** The text ink of a table (and its grid lines, v35), a timeline's entries (v37),
   *  or a chart's or progress bar's words (v43); `null` restores the default gray. */
  ink?: string | null
  /** Table header fill (v35); `null` restores the ink tint. */
  headerFill?: string | null
  /** Table stripe fill (v35); `null` restores the ink tint. */
  stripeFill?: string | null
  /** Table grid lines (v44); `null` restores every line. */
  grid?: FreeformTableGrid | null
  /** Table grid line colour (v44); `null` restores the ink tint. */
  lineColor?: string | null
  /** Table grid line width (v44); `null` restores 1px. */
  lineWidth?: number | null
  /** Timeline entries side by side (v37); `null`/`false` restores the vertical spine. */
  horizontal?: boolean | null
  /** A progress element's track colour (v39); `null` restores the accent tint. */
  trackFill?: string | null
}

export interface FreeformNodeGeometryPatch {
  x?: number
  y?: number
  width?: number
  height?: number
  rotation?: number
  scale?: number
  /** Mirror the element left-right; `false` restores it (v40, image / shape / path). */
  flipX?: boolean
  /** Mirror the element top-bottom; `false` restores it (v40, image / shape / path). */
  flipY?: boolean
}

export interface FreeformImageCropPatch {
  x: number
  y: number
  width: number
  height: number
  framing: ImageFraming
}

export interface FreeformNodeContentUpdate {
  path: ScenePath
  patch: FreeformNodeContentPatch
}

export interface FreeformNodeStyleUpdate {
  path: ScenePath
  patch: FreeformNodeStylePatch
}

export interface FreeformNodeGeometryUpdate {
  path: ScenePath
  patch: FreeformNodeGeometryPatch
}

/** Path-based action model for the current recursive scene runtime. */
export type FreeformAction =
  | { type: 'slide/add-after-active'; slideId?: string }
  | {
      type: 'slide/duplicate'
      slideId: string
      duplicateSlideId?: string
      nodeIdFactory?: SceneIdFactory
    }
  | { type: 'slide/delete'; slideId: string }
  | { type: 'slide/select'; slideId: string }
  | { type: 'slide/reorder'; slideId: string; targetIndex: number }
  | {
      type: 'slide/update'
      slideId: string
      patch: Partial<Pick<FreeformSlide, 'name' | 'background'>> & { texture?: SlideTexture | null }
    }
  | { type: 'slide/resize'; slideId: string; width: number; height: number }
  /**
   * Put whole pages into the deck (a template's, or ones a client drew), each
   * checked like a loaded page: after a page (the active one when neither id
   * is given) or in place of one. The first of them becomes the active page.
   */
  | { type: 'slide/insert'; slides: FreeformSlide[]; afterSlideId?: string; replaceSlideId?: string }
  | { type: 'guides/set'; slideId: string; guides: FreeformGuide[] }
  /**
   * Restyle every page at once (restyle.ts): a curated palette or font set,
   * then exact colours and fonts replaced wherever they appear.
   */
  | {
      type: 'document/restyle'
      /** A curated palette id (PALETTES), mapped onto the colours the deck has. */
      palette?: string
      /** A curated font set id (FONT_SETS): its heading font for large text, its body font for the rest. */
      fontSet?: string
      /** #RRGGBB → #RRGGBB, keyed by the colours the deck has now; wins over the palette. */
      colors?: Record<string, string>
      /** Font family → font family, keyed by the families the deck has now; wins over the font set. */
      fonts?: Record<string, string>
    }
  /**
   * Replace every occurrence of `find` with `replace` in the deck's texts
   * (or one slide's), remapping rich-text spans; one undo step.
   */
  | {
      type: 'document/find-replace'
      /** What to look for; an empty string changes nothing. */
      find: string
      /** What takes its place. */
      replace: string
      /** Only this slide when given; otherwise every slide. */
      slideId?: string
    }
  | { type: 'node/set-locked'; slideId: string; path: ScenePath; locked: boolean }
  | { type: 'node/set-hidden'; slideId: string; path: ScenePath; hidden: boolean }
  | { type: 'node/rename'; slideId: string; path: ScenePath; name: string }
  | { type: 'node/update-content'; slideId: string; updates: FreeformNodeContentUpdate[] }
  | { type: 'node/update-style'; slideId: string; updates: FreeformNodeStyleUpdate[] }
  | { type: 'node/update-geometry'; slideId: string; updates: FreeformNodeGeometryUpdate[] }
  | {
      type: 'node/update-image-crop'
      slideId: string
      path: ScenePath
      patch: FreeformImageCropPatch
    }
  | { type: 'node/delete'; slideId: string; parentPath: ScenePath; nodeIds: string[] }
  | {
      type: 'node/reorder'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      direction: 'forward' | 'backward' | 'front' | 'back'
    }
  | {
      type: 'node/reorder-above'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      targetNodeId: string
    }
  | {
      type: 'node/clone'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      idFactory?: SceneIdFactory
    }
  | {
      type: 'node/insert-children'
      slideId: string
      parentPath: ScenePath
      nodes: FreeformSceneNode[]
      index?: number
    }
  | {
      type: 'node/align'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
      relativeTo?: 'selection' | 'slide'
      margin?: number
    }
  | {
      type: 'node/distribute'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      axis: 'horizontal' | 'vertical'
      gap?: number
      bounds?: { start: number; end: number }
    }
  | {
      type: 'node/apply-mask'
      slideId: string
      path: ScenePath
      mask: 'rect' | 'circle' | 'arch' | 'pill' | 'diamond' | 'hexagon' | 'star' | 'heart'
    }
  | {
      type: 'group/create'
      slideId: string
      parentPath: ScenePath
      nodeIds: string[]
      groupId?: string
      name?: string
    }
  | {
      type: 'group/ungroup'
      slideId: string
      parentPath: ScenePath
      groupIds: string[]
      mode: 'one-level' | 'all-level'
    }
  /**
   * Legacy root-leaf adapters retained only for reducer and migration tests.
   * The shipping workspace uses path-based node actions exclusively.
   */
  | { type: 'element/add'; slideId: string; element: FreeformElement }
  | {
      type: 'element/update'
      slideId: string
      elementId: string
      patch: Partial<FreeformElement>
    }
  | { type: 'element/delete'; slideId: string; elementIds: string[] }
  | {
      type: 'element/reorder'
      slideId: string
      elementIds: string[]
      direction: 'forward' | 'backward' | 'front' | 'back'
    }

export type ShapeFill =
  | ColorPaint
  /** The v11 no-fill variant: an outline-only shape. */
  | { type: 'transparent' }
  | ImagePaint
