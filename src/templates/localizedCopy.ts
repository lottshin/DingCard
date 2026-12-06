// Native English sample copy for DingCard's crown-jewel templates when the UI
// is switched to English. Default Chinese creation (`lang === 'zh'` or omitted)
// stays untouched so MCP slot replacement and Chinese previews never drift.

import type { FreeformDocument, FreeformSceneNode } from '../freeform/types'
import type { Lang } from '../i18n'
import type { FreeformTemplateSeriesId } from './types'

type TextOverride = string | {
  text: string
  fontSize?: number
  letterSpacing?: number
  lineHeight?: number
  fontFamily?: string
  align?: 'left' | 'center' | 'right'
  vertical?: boolean
  x?: number
  y?: number
  width?: number
  height?: number
}

interface SlideCopy {
  /** Localized slide label shown in the page rail. */
  slideName?: string
  /** Replacements keyed by semantic node `name`. */
  nodes: Record<string, TextOverride>
}

export const ENGLISH_TEMPLATE_COPY: Partial<Record<FreeformTemplateSeriesId, readonly SlideCopy[]>> = {
  // --- 6 Showstopper Centerpiece Event Posters ---
  'jazz-night': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'MIDNIGHT\nBLUE JAZZ', fontSize: 108, fontFamily: "'Playfair Display', serif", letterSpacing: 2 },
        副标题: { text: 'SAXOPHONE QUARTET · VINYL SESSIONS · 100 SEATS', fontSize: 26, letterSpacing: 1 },
        标签一: 'DATE',
        信息一: 'Sat, Nov 28 · Doors 20:30',
        标签二: 'LINEUP',
        信息二: 'Lin Du Quartet · feat. Lu Ye (Trumpet)',
        标签三: 'VENUE',
        信息三: 'Old Bund Docks · Red Brick Hall B1',
      },
    },
  ],
  'arch-biennale': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'LIGHT & CONCRETE', fontSize: 80, fontFamily: "'Playfair Display', serif", letterSpacing: 3 },
        副标题: { text: 'Contemporary Space Biennale · 42 Architectural Works', fontSize: 28 },
        正文: { text: 'From Venice to Shanghai,\nmeasuring daylight on silent mass.', fontSize: 26 },
        标签一: 'DATES',
        信息一: { text: 'Oct 15 — Dec 30\n10:00 — 18:00', fontSize: 25 },
        标签二: 'GALLERY',
        信息二: { text: 'Museum of Modern Art\n1F Dome Hall', fontSize: 25 },
        标签三: 'ENTRY',
        信息三: { text: 'Timed RSVP\nClosed Tuesdays', fontSize: 25 },
      },
    },
  ],
  'cinema-night': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'THE LONG DARKROOM', fontSize: 70, fontFamily: "'Playfair Display', serif", letterSpacing: 5 },
        正文: { text: '“When projector light cuts the dark,\nevery lost hour develops back into view.”', fontSize: 29, fontFamily: "'Playfair Display', serif" },
        标签一: 'PREMIERE',
        信息一: { text: 'Dec 06 · 19:30', fontSize: 27 },
        标签二: 'Q&A',
        信息二: { text: 'Director & DP', fontSize: 27 },
        标签三: 'THEATRE',
        信息三: { text: 'Lumiere Hall 1', fontSize: 27 },
      },
    },
  ],
  'kinetic-type': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'KINETIC TYPE\n& GRAPHICS', fontSize: 96, fontFamily: "'Archivo Black', sans-serif", lineHeight: 1.08 },
        副标题: { text: 'When the Swiss grid bends—100 experimental posters live', fontSize: 28 },
        标签一: '01 / DATES',
        信息一: { text: 'Nov 20 — Jan 18\nTue — Sun', fontSize: 26 },
        标签二: '02 / VENUE',
        信息二: { text: 'West Bund Dome\nVisual Hall A2', fontSize: 26 },
        标签三: '03 / TALKS',
        信息三: { text: 'Opening Keynote\nEarly Bird $10', fontSize: 26 },
      },
    },
  ],
  'ink-salon': [
    {
      slideName: 'Poster',
      nodes: {
        标题: {
          text: 'Autumn Tea\n& Guqin',
          x: 424,
          y: 196,
          width: 576,
          height: 230,
          vertical: false,
          fontFamily: "'Playfair Display', serif",
          fontSize: 92,
          lineHeight: 1.08,
          letterSpacing: 2,
          align: 'right',
        },
        副标题: {
          text: 'SONG INK SALON · LIMITED SEATS',
          x: 424,
          y: 440,
          width: 576,
          height: 48,
          vertical: false,
          fontFamily: "'Noto Sans SC', sans-serif",
          fontSize: 24,
          letterSpacing: 3,
          align: 'right',
        },
        角标: { text: 'TEA', fontSize: 24 },
        正文: { text: 'One quiet cup, one unhurried afternoon.\nTen guests gather by the pines for first-flush rock tea.', fontSize: 28 },
        标签一: { text: 'TIME', fontSize: 22 },
        信息一: { text: 'Nov 8 · 2:00 — 5:00 PM', fontSize: 28 },
        标签二: { text: 'ROOM', fontSize: 22 },
        信息二: { text: 'West Lake Pavilion · Pine Court', fontSize: 28 },
        标签三: { text: 'RSVP', fontSize: 22 },
        信息三: { text: 'Ten seats only · By reservation', fontSize: 28 },
      },
    },
  ],
  'sonic-art': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'SONIC RESONANCE', fontSize: 80, fontFamily: "'Archivo Black', sans-serif", letterSpacing: 2 },
        副标题: { text: 'LIVE SYNTHS · SPATIAL AUDIO · GENERATIVE VISUALS', fontSize: 25, letterSpacing: 1 },
        信息一: { text: 'KAIRO · NORA V · ACID DRIFT · MONO LAB', fontSize: 28 },
        信息二: { text: 'Dec 12 — 13 · 19:00 — 02:00', fontSize: 28 },
        信息三: { text: 'Tank Art Center · Main Silo 5', fontSize: 28 },
        按钮文字: { text: '2-DAY PASS · BOOK NOW →', fontSize: 24 },
      },
    },
  ],
  // --- 6 Avant-Garde Collection Posters ---
  'acid-bloom': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'SYNTHETIC FLORA', fontSize: 34, fontFamily: "'Archivo Black', sans-serif", letterSpacing: 2 },
        副标题: { text: 'BOTANICAL ARCHIVE · NOV 08—DEC 14', fontSize: 18, letterSpacing: 1 },
      },
    },
  ],
  'cyanotype-flora': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'CYANOTYPE\nFLORA', fontSize: 94, fontFamily: "'Playfair Display', serif", letterSpacing: 3 },
        副标题: { text: '47 urban wild plants, printed in Prussian blue', fontSize: 27 },
        正文: { text: 'Specimens, sun-printing demonstrations and workshops.', fontSize: 25 },
        标签一: 'DATES',
        信息一: 'Nov 08 — Dec 14',
        标签二: 'VENUE',
        信息二: 'West Bund Art Center · N2',
        标签三: 'ENTRY',
        信息三: 'Free with RSVP',
      },
    },
  ],
  'paper-theatre': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'PAPER\nTHEATRE', fontSize: 108, fontFamily: "'Playfair Display', serif", letterSpacing: 4 },
        副标题: { text: 'Five-act paper theatre · 60 minutes', fontSize: 28 },
        正文: { text: 'Warehouse 3, Old Cotton Mill · Friday to Sunday.', fontSize: 24 },
        标签一: 'SHOWS',
        信息一: 'Fri — Sun · 19:30',
        标签二: 'VENUE',
        信息二: 'Old Cotton Mill · Warehouse 3',
        标签三: 'TICKETS',
        信息三: 'Early bird ¥120',
      },
    },
  ],
  'type-riot': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'TYPE RIOT', fontSize: 96, fontFamily: "'Archivo Black', sans-serif", letterSpacing: 2 },
        副标题: { text: 'Experimental type & motion graphics exhibition', fontSize: 28 },
        正文: { text: '42 designers, 86 works, live screen printing.', fontSize: 24 },
        标签一: 'DATES',
        信息一: 'Nov 21 — Dec 05',
        标签二: 'VENUE',
        信息二: '505 Art Center · B1',
        标签三: 'TICKETS',
        信息三: '¥60 at the door',
      },
    },
  ],
  'hanzi-rift': [
    {
      slideName: 'Poster',
      nodes: {
        巨型汉字: { text: '\u200B', fontFamily: "'Archivo Black', sans-serif" },
        标题: { text: 'RIFT', fontSize: 250, fontFamily: "'Archivo Black', sans-serif", letterSpacing: -8 },
        英文角标: { text: 'HANZI LAB · 01', fontSize: 19, letterSpacing: 2 },
        副标题: { text: 'HANZI STRUCTURE & WRITING', fontSize: 42, fontFamily: "'Archivo Black', sans-serif", letterSpacing: 1, lineHeight: 1.2 },
        正文: { text: '42 works across oracle bones, stone rubbings and pixels.', fontSize: 26 },
        标签一: 'DATES',
        信息一: 'Dec 12 — Jan 08',
        标签二: 'VENUE',
        信息二: 'Between the Lines · Gallery 2F',
        标签三: 'ENTRY',
        信息三: 'Free with RSVP',
      },
    },
  ],
  'out-of-orbit': [
    {
      slideName: 'Cover',
      nodes: {
        标题: { text: 'OUT OF\nORBIT', fontSize: 126, fontFamily: "'Playfair Display', serif", letterSpacing: 4 },
        副标题: { text: 'Issue 07 · 12 creators, 36 works', fontSize: 28 },
        正文: { text: 'Planetarium Dome Hall · Dec 20, 20:00.', fontSize: 27 },
        标签一: 'DATE',
        信息一: 'Dec 20 · 20:00',
        标签二: 'VENUE',
        信息二: { text: 'Planetarium · Dome Hall', fontSize: 21 },
      },
    },
  ],
  // --- 16 Event Posters (the entire Event Posters showcase) ---
  'agenda-sheet': [
    {
      slideName: 'Agenda',
      nodes: {
        副标题: '5TH ANNUAL CONFERENCE',
        标题: { text: 'Design &\nAI Summit', fontSize: 88 },
        正文: 'Wed, Nov 18\nWest Bund Art Center, Hall B',
        信息一: { text: 'Opening Keynote · Lin Yi', fontSize: 34 },
        信息二: { text: 'Keynote: The Next Decade of Design Tools', fontSize: 32 },
        信息三: { text: 'Panel: Will AI Replace Designers?', fontSize: 34 },
        信息四: { text: 'Workshop: Building Poster Systems', fontSize: 34 },
        信息五: { text: 'Case Study: Brand To Production', fontSize: 34 },
        信息六: { text: 'Closing & Group Photo', fontSize: 34 },
      },
    },
  ],
  'event-banner': [
    {
      slideName: 'Ticket',
      nodes: {
        角标: '7TH EDITION · 2026',
        标题: { text: 'CITY BOOK FEST', fontSize: 88 },
        副标题: 'One whole weekend with thirty thousand books',
        标签一: { text: 'DATE', fontSize: 26 },
        信息一: 'Nov 8 — 9 · 10:00 — 21:00',
        标签二: { text: 'SITE', fontSize: 26 },
        信息二: 'Riverside Museum · Hall 1',
        标签三: { text: 'PASS', fontSize: 26 },
        信息三: 'Ticketed entry, includes one coffee',
        品牌: 'Hosted by DingCard Books',
      },
    },
  ],
  'exhibition-poster': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'Studies In Light', fontSize: 64 },
        正文: 'Forty photographers, one hundred twenty prints.\nTracing how city light falls across daily life.',
        标签一: { text: 'DATE', fontSize: 22, letterSpacing: 1 },
        标签二: { text: 'SITE', fontSize: 22, letterSpacing: 1 },
        信息二: 'City Art Museum · Gallery 2',
        标签三: { text: 'PASS', fontSize: 22, letterSpacing: 1 },
        信息三: '$12 · Half price for students',
        主办: 'CITY ART MUSEUM',
      },
    },
  ],
  'design-week': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'DESIGN WEEK', fontSize: 104 },
        正文: 'Thirty exhibitions and forty talks\non how design reshapes a city.',
        标签一: 'DATES',
        标签二: 'VENUE',
        信息二: { text: 'West Bund Art\nCenter, Hall A', fontSize: 28 },
        标签三: 'ENTRY',
        信息三: { text: 'Free RSVP\n$10 at door', fontSize: 28 },
        品牌: 'HOSTED BY URBAN DESIGN LAB',
      },
    },
  ],
  'music-festival': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'SOUND WAVE FEST', fontSize: 70 },
        标签一: 'SAT',
        信息一: 'Sunset Flight · Ocean Air · Daydream Club',
        标签二: 'SUN',
        信息二: 'Night Planet · Wild Berry · City Drifters',
        标签三: { text: 'SITE', fontSize: 24 },
        信息三: 'Harbor Park Lawn · Nov 21 — 22',
        按钮文字: 'GET TICKETS',
      },
    },
  ],
  'race-bib': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'CITY HALF\nMARATHON', fontSize: 88 },
        副标题: '21.0975 KM · AUTUMN RUN',
        标签一: 'START',
        信息一: 'Nov 16 · 07:30 Gun Time',
        标签二: 'GATE',
        信息二: 'Riverside Park South Gate',
        标签三: 'ENTRY',
        信息三: 'Open until October 31',
        品牌: 'CITY ATHLETICS · DINGCARD RUN CLUB',
      },
    },
  ],
  'talk-poster': [
    {
      slideName: 'Poster',
      nodes: {
        角标: 'OPEN LECTURE',
        标题: { text: 'The Second\nCity Street', fontSize: 120 },
        副标题: 'A talk on walking, streets, and public space',
        标签一: 'WHEN',
        信息一: 'Sat, Oct 18 · 14:00',
        标签二: 'VENUE',
        信息二: 'Urban Planning Hall, 3F',
        标签三: 'GUEST',
        信息三: 'Lin Yi · Architect',
        按钮文字: 'SCAN TO RSVP →',
        主办: 'CITY WALK PROJECT',
      },
    },
  ],
  'launch-poster': [
    {
      slideName: 'Poster',
      nodes: {
        副标题: 'AUTUMN / WINTER · DROP 04',
        标题: { text: 'NEW DROP LIVE', fontSize: 88 },
        正文: 'Pre-order for a limited edition gift box.\nFirst 100 orders save 20% on launch day.',
        按钮文字: { text: 'PRE-ORDER', fontSize: 32 },
        信息一: 'Nov 11 · 20:00 Online & Flagship Stores',
      },
    },
  ],
  countdown: [
    {
      slideName: 'Countdown',
      nodes: {
        品牌: 'DINGCARD',
        副标题: 'LAUNCHING IN',
        标题: { text: 'DingCard 3.0 Release', fontSize: 54 },
        信息一: 'Nov 18 · 20:00 Livestream',
      },
    },
  ],
  'grand-opening': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'GRAND\nOPENING', fontSize: 118 },
        副标题: 'FIELD COFFEE · WESTSIDE',
        信息一: '20% off all drinks for 3 days',
        信息二: 'Free tote for first 100 guests',
        信息三: 'Top up $30, get $8 bonus credit',
        正文: 'Opening Oct 30\n108 Westside Market, Floor 1',
        按钮文字: 'CLAIM COUPON',
      },
    },
  ],
  'live-show': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'AUTUMN\nLIVE DROP', fontSize: 112 },
        副标题: 'Live studio tour · Flash deals all night',
        标签一: 'AIR TIME',
        信息一: 'Nov 10 · 20:00 EST',
        标签二: 'CHANNELS',
        信息二: 'YouTube Live · X Spaces',
        按钮文字: 'SET REMINDER',
      },
    },
  ],
  'hiring-poster': [
    {
      slideName: 'Poster',
      nodes: {
        角标: { text: 'HIRING', fontSize: 28 },
        标题: { text: 'This Seat\nIs Yours', fontSize: 110 },
        副标题: { text: 'Building an AI-native design editor. Come shape it.', fontSize: 34 },
        条件一: 'Full-time · Remote or SF',
        职位一: 'Product Designer',
        条件二: 'Full-time · Remote',
        职位二: 'Frontend Engineer',
        条件三: '4 days/wk · 3+ months',
        职位三: 'Design Intern',
        正文: 'Flexible hours · Async-first · Annual team offsite',
        按钮文字: 'Send resume to hr@dingcard.app',
        品牌: 'DINGCARD STUDIO',
      },
    },
  ],
  'autumn-market': [
    {
      slideName: 'Poster',
      nodes: {
        标题: { text: 'Autumn Fair', fontSize: 128 },
        副标题: 'Bring a friend for a slow weekend outdoors',
        正文: { text: 'Craft · Coffee · Books · Vinyl', fontSize: 34 },
        信息一: 'Oct 24 – 25 · From 10:00',
        信息二: 'Southside Courtyard · Central Lawn',
        品牌: 'DINGCARD WEEKEND MARKET',
      },
    },
  ],
  'summit-visual': [
    {
      slideName: 'Key Visual',
      nodes: {
        副标题: '5TH EDITION · DESIGN & AI SUMMIT',
        标题: { text: 'The Future Of\nDesign Tools', fontSize: 118 },
        标签一: 'DATES',
        信息一: 'Nov 18 — 19',
        标签二: 'LOCATION',
        信息二: 'West Bund Art Center',
      },
    },
  ],
  'gala-backdrop': [
    {
      slideName: 'Backdrop',
      nodes: {
        标题: { text: 'ANNUAL GALA', fontSize: 148 },
        副标题: 'Building Together · Celebrating Every Milestone',
        标签一: 'DATE',
        标签二: 'VENUE',
        信息二: 'Grand Ballroom · Riverside Hotel',
        品牌: 'DINGCARD · ALL HANDS 2026',
      },
    },
  ],
  flyer: [
    {
      slideName: 'Flyer',
      nodes: {
        品牌: 'CLAY & FIRE STUDIO',
        角标: 'WEEKEND ONLY',
        标题: { text: 'Weekend\nPottery Lab', fontSize: 124 },
        副标题: { text: 'From raw clay to glaze,\ncraft your first mug in 2 days.', fontSize: 34 },
        标签一: 'HOURS',
        信息一: 'Sat & Sun · 10:00–16:00',
        标签二: 'STUDIO',
        信息二: 'Southside Park, Bldg B 2F',
        标签三: 'FEE',
        信息三: '$95 / person, kiln firing incl.',
        按钮文字: 'SCAN TO BOOK',
        页脚: 'Bookings: +1 (415) 555-0192  ·  Southside Park Bldg B',
      },
    },
  ],

  // --- 7 Multi-Page Decks (joining Founder Pitch & LinkedIn Carousel) ---
  editorial: [
    {
      slideName: 'Cover',
      nodes: {
        主标题: { text: 'Lead With\nThe Point', fontSize: 126 },
        导语: 'Give your verdict on page one.\nUnpack the reasoning after.',
        署名: 'DINGCARD EDITORIAL',
        页脚主题: 'Verdict first, details second',
      },
    },
    {
      slideName: 'Flow',
      nodes: {
        标题: { text: 'Every Page\nMoves Forward', fontSize: 96 },
        导语: 'Pagination is not slicing a wall of text—it sequences what readers see first and grasp next.',
        步骤一: { text: '01\nFrame it', fontSize: 38 },
        步骤二: { text: '02\nProve it', fontSize: 38 },
        步骤三: { text: '03\nAct next', fontSize: 38 },
        引文: { text: '“Cut this page—does the argument\nactually lose a vital step?”', fontSize: 36 },
        引文注释: 'Use this test to audit deck pacing',
        页脚: 'READING ORDER / 02',
      },
    },
    {
      slideName: 'Closing',
      nodes: {
        标题: { text: 'Land The\nFinal Page', fontSize: 98 },
        正文: 'Give one concrete next step or one line worth keeping. Never just repeat slide one.',
        结尾清单: { text: 'One verdict\nOne action\nStop cleanly', fontSize: 46 },
        印章文字: { text: 'END', fontSize: 64 },
      },
    },
  ],
  checklist: [
    {
      slideName: 'Cover',
      nodes: {
        主标题: { text: 'Write A Plan\nReady To Ship', fontSize: 108 },
        导语: 'Name today’s deliverable first,\nthen break it into visible checks.',
        检查项一: 'Goal written in one line',
        检查项二: 'Done state is verifiable',
        检查项三: 'Assets collected in one place',
      },
    },
    {
      slideName: 'Steps',
      nodes: {
        页标题: { text: 'Pre-Flight Check', fontSize: 88 },
        步骤一: { text: 'Solve one problem at a time', fontSize: 42 },
        说明一: 'Clearer scope makes starting effortless.',
        步骤二: { text: 'Define done in one sentence', fontSize: 42 },
        说明二: 'If you cannot test it, it is not finished.',
        步骤三: { text: 'Put every asset in one folder', fontSize: 42 },
        说明三: 'Eliminate context switches before building.',
        批注: { text: 'Fill missing checks before opening the editor.', fontSize: 32 },
      },
    },
    {
      slideName: 'Sign-off',
      nodes: {
        标题: { text: 'Tick Every Box\nBefore Export', fontSize: 94 },
        验收项一: 'Page one states the topic clearly',
        验收项二: 'Middle pages breathe evenly',
        验收项三: 'Final page gives a clear next step',
        结论: 'All checks passed—ready to export.',
      },
    },
  ],
  signal: [
    {
      slideName: 'Cover',
      nodes: {
        标题上: { text: 'CLAIM', fontSize: 148 },
        标题下: { text: 'FIRST', fontSize: 148 },
        主张: { text: 'Never make readers wait three slides\nto learn what you actually mean.', fontSize: 44 },
        说明: 'Put the verdict upfront; let evidence follow.',
      },
    },
    {
      slideName: 'Proof',
      nodes: {
        主标题: { text: 'Proof Follows\nThe Claim', fontSize: 58 },
        左栏正文: { text: 'Stating your thesis early never weakens it—it tells readers what every fact below answers.', fontSize: 30 },
        证据一: { text: 'State one clear thesis', fontSize: 34 },
        证据二: { text: 'Show the sharpest proof', fontSize: 34 },
        证据三: { text: 'Cut everything off-point', fontSize: 34 },
        结论: { text: 'Order gives an argument momentum.', fontSize: 42 },
      },
    },
    {
      slideName: 'Action',
      nodes: {
        主标题: { text: 'End With\nOne Action.', fontSize: 96 },
        行动标题: { text: 'Try It Today', fontSize: 72 },
        行动说明: 'Check back tomorrow for the signal.',
        收束句: { text: 'Only actionable ideas stick with readers.', fontSize: 36 },
      },
    },
  ],
  'night-flight': [
    {
      slideName: 'Takeoff',
      nodes: {
        主标题: { text: 'Capture Tonight,\nJudge At Dawn', fontSize: 106 },
        导语: 'First drafts arrive half-formed.\nKeep the raw line before polishing it.',
      },
    },
    {
      slideName: 'Cruise',
      nodes: {
        页标题: { text: 'Flight Log', fontSize: 96 },
        记录一: { text: 'Keep the exact opening phrase', fontSize: 42 },
        记录二: { text: 'Note its source and context', fontSize: 42 },
        记录三: { text: 'Re-read with fresh eyes', fontSize: 42 },
        注释: { text: 'Save the signal now; let tomorrow decide the cut.', fontSize: 32 },
      },
    },
    {
      slideName: 'Landing',
      nodes: {
        主标题: { text: 'At Sunrise,\nAsk One Thing', fontSize: 96 },
        提问: { text: 'Does it still make you want to write?', fontSize: 40 },
        节点一: 'Raw line',
        节点二: 'Add context',
        节点三: 'Re-evaluate',
        结论: { text: 'If yes, ship it\ninto today’s work.', fontSize: 48 },
        补充结论: 'If not, leave it safely in drafts.',
      },
    },
  ],
  brutalist: [
    {
      slideName: 'Manifesto',
      nodes: {
        主标题: { text: 'LAYOUT HAS\nNO MERCY', fontSize: 112 },
        导语: { text: 'Either stand out or step aside.', fontSize: 44 },
        说明: 'Black, yellow, thick rules, hard shadows.\nEvery mark sits in plain sight.',
        印章文字: { text: 'NOTE\n01', fontSize: 44 },
        页脚词: 'SPEAK LOUD',
      },
    },
    {
      slideName: 'Rules',
      nodes: {
        页标题: { text: 'THREE HARD RULES', fontSize: 88 },
        规则一: { text: 'Max Out Title Weight', fontSize: 46 },
        注释一: { text: 'Not bold enough? Push weight first, colour second.', fontSize: 28 },
        规则二: { text: 'Zero Soft Blur', fontSize: 46 },
        注释二: { text: 'Use crisp offset shadows you can actually see.', fontSize: 28 },
        规则三: { text: 'Whitespace Is A Choice', fontSize: 46 },
        注释三: { text: 'Leave empty space empty on purpose.', fontSize: 28 },
      },
    },
    {
      slideName: 'Stop',
      nodes: {
        结尾大字: { text: 'SAID IT.\nSTOP.', fontSize: 168 },
        正文一: { text: 'No ornament needed on the final line.', fontSize: 42 },
        正文二: { text: 'One extra exclamation mark gives it away.', fontSize: 34 },
      },
    },
  ],
  blueprint: [
    {
      slideName: 'Sheet',
      nodes: {
        主标题: { text: 'Draw The Plan\nAs A Blueprint', fontSize: 102 },
        导语: 'A plan does not need polish first—it needs clarity.',
      },
    },
    {
      slideName: 'Structure',
      nodes: {
        模块标题一: { text: 'Frame First', fontSize: 76 },
        模块说明一: 'List the three load-bearing assumptions.',
        模块标题二: { text: 'Fill Details', fontSize: 44 },
        模块说明二: { text: 'Assign one owner and date to each block.', fontSize: 28 },
        装配标题: { text: 'Build Order', fontSize: 44 },
        装配步骤: { text: 'Assets → Layout → QA → Sign-off', fontSize: 28 },
        注释: { text: 'Clear sequence beats decorative polish.', fontSize: 32 },
      },
    },
    {
      slideName: 'Sign-off',
      nodes: {
        主标题: { text: 'Build To Spec,\nCheck To Spec', fontSize: 96 },
        导语: 'When reality drifts from the drawing, update the drawing first.',
        签收标题: { text: 'All Checks Cleared', fontSize: 54 },
        签收状态: 'APPROVED · READY TO SHIP',
        签名标注: 'SIGN / DATE',
      },
    },
  ],
  spotlight: [
    {
      slideName: 'Cover',
      nodes: {
        主标题: { text: 'Make Complex\nIdeas Simple', fontSize: 122 },
        导语: 'A clean 16:9 keynote template for reviews, pitches, and talks',
        署名: 'Speaker · Lin Yi',
        日期: 'November 2026',
      },
    },
    {
      slideName: 'Section',
      nodes: {
        标题: { text: 'Lead With Why,\nThen Show How', fontSize: 74 },
        导语: 'Audiences decide in 30 seconds whether to stay. Put your sharpest conclusion upfront and let every slide answer it.',
        引文: { text: '“One slide, one clear idea.”', fontSize: 38 },
        要点一: { text: 'Put the conclusion first', fontSize: 40 },
        说明一: 'Say in one line what people should remember',
        要点二: { text: 'Answer one question per slide', fontSize: 40 },
        说明二: 'Let the headline carry the takeaway',
        要点三: { text: 'Data follows judgment', fontSize: 40 },
        说明三: 'Explain what it means before showing numbers',
      },
    },
    {
      slideName: 'Closing',
      nodes: {
        主标题: { text: 'Thank\nYou', fontSize: 148 },
        收束句: 'Happy to answer questions after the session.',
        行动一: { text: 'Confirm scope this Friday', fontSize: 40 },
        行动二: { text: 'Lock milestones next week', fontSize: 40 },
        行动三: { text: 'Ship v1 by month end', fontSize: 40 },
      },
    },
  ],

  // --- 3 Iconic Social / Editorial Templates ---
  'vinyl-cover': [
    {
      slideName: 'Cover',
      nodes: {
        品牌: 'MIDNIGHT FM RADIO',
        标题: { text: 'LATE\nTAPES', fontSize: 102 },
        副标题: '12 tracks made for solo midnight walks',
        信息一: '01  Corner Store At 3 AM',
        信息二: '02  Last Train By The Coast',
        信息三: '03  Moonlight Static',
      },
    },
  ],
  'magazine-cover': [
    {
      slideName: 'Cover',
      nodes: {
        副标题: 'AUTUMN 2026 · CITY & LIVING',
        标题: { text: 'Slow Living In The City', fontSize: 72 },
        正文: 'Rediscover the neighborhood you lived in for five years',
        品牌: 'ARCHITECTURE · TRAVEL · CULTURE',
      },
    },
  ],
  'travel-postcard': [
    {
      slideName: 'Postcard',
      nodes: {
        面值: '80¢',
        邮戳文字: 'LISBON\n2026.10.13',
        标题: { text: 'Greetings By The Sea', fontSize: 58 },
        正文: {
          text: 'The breeze smells like salt and the sky turns pink at six.\nStaying in a tiny guesthouse overlooking the lighthouse—\nwaking up to gulls every morning.\nCome visit when you have a free week.',
          fontSize: 34,
        },
        署名: '— Lin, from Lisbon',
        收件人: 'Dear Friend',
        信息一: '142 Mercer St · Apt 4B, New York',
      },
    },
  ],
  'layered-hero': [
    {
      slideName: 'Hero · 3:4',
      nodes: {
        标贴副字: { text: 'CEDAR MIST', fontSize: 22, letterSpacing: 4 },
        副标题: { text: 'Cedar mist & damp moss — woody extract', fontSize: 26, letterSpacing: 0 },
        信息一: { text: 'Top Lime Leaf · Heart Hinoki · Base White Cedar', fontSize: 20, letterSpacing: 0 },
        信息二: '50 ML · $98',
        按钮文字: { text: 'EXPLORE', letterSpacing: 3 },
      },
    },
  ],
  'layered-banner': [
    {
      slideName: 'Banner · 16:9',
      nodes: {
        标贴副字: { text: 'CEDAR MIST', fontSize: 20, letterSpacing: 4 },
        副标题: { text: 'Cedar mist & damp moss — quiet woody extract', fontSize: 34, letterSpacing: 0 },
        正文: { text: 'Distilled from Kyoto Kitayama fir and fresh rain moss, balancing crisp timber with restrained amber warmth.', fontSize: 22, letterSpacing: 0 },
        信息一: { text: 'Top Lime Leaf · Heart Hinoki · Base White Cedar', fontSize: 20, letterSpacing: 0 },
        信息二: '50 ML · $98',
        按钮文字: { text: 'EXPLORE', letterSpacing: 3 },
      },
    },
  ],
  'layered-square': [
    {
      slideName: 'Square · 1:1',
      nodes: {
        标贴副字: { text: 'CEDAR MIST', fontSize: 18, letterSpacing: 3 },
        副标题: { text: 'Cedar mist & damp moss — woody extract', fontSize: 26, letterSpacing: 0 },
        信息一: { text: 'Lime Leaf · Hinoki · White Cedar', fontSize: 20, letterSpacing: 0 },
        信息二: '50 ML · $98',
        按钮文字: { text: 'EXPLORE', letterSpacing: 3 },
      },
    },
  ],
  'layered-story': [
    {
      slideName: 'Story · 9:16',
      nodes: {
        标贴副字: { text: 'CEDAR MIST', fontSize: 24, letterSpacing: 4 },
        副标题: { text: 'Cedar mist & damp moss — quiet woody extract', fontSize: 32, letterSpacing: 0 },
        正文: { text: 'Distilled from Kyoto Kitayama fir and fresh rain moss, balancing crisp timber with restrained amber warmth.', fontSize: 22, letterSpacing: 0 },
        信息一: { text: 'Lime Leaf · Hinoki · White Cedar', fontSize: 20, letterSpacing: 0 },
        信息二: '50 ML · $98',
        按钮文字: { text: 'EXPLORE', letterSpacing: 3 },
      },
    },
  ],
}

function applySlideOverrides(nodes: FreeformSceneNode[], overrides: Record<string, TextOverride>): FreeformSceneNode[] {
  return nodes.map((node) => {
    if (node.type === 'group') {
      return { ...node, children: applySlideOverrides(node.children, overrides) }
    }
    if (node.type !== 'text') return node
    const override = overrides[node.name]
    if (!override) return node
    if (typeof override === 'string') return { ...node, text: override }
    const next = {
      ...node,
      text: override.text,
      ...(override.fontSize !== undefined ? { fontSize: override.fontSize } : {}),
      ...(override.letterSpacing !== undefined ? { letterSpacing: override.letterSpacing } : {}),
      ...(override.lineHeight !== undefined ? { lineHeight: override.lineHeight } : {}),
      ...(override.fontFamily !== undefined ? { fontFamily: override.fontFamily } : {}),
      ...(override.align !== undefined ? { align: override.align } : {}),
      ...(override.vertical === true ? { vertical: true as const } : {}),
      ...(override.x !== undefined ? { x: override.x } : {}),
      ...(override.y !== undefined ? { y: override.y } : {}),
      ...(override.width !== undefined ? { width: override.width } : {}),
      ...(override.height !== undefined ? { height: override.height } : {}),
    }
    if (override.vertical === false) delete next.vertical
    return next
  })
}

/**
 * Return a copy of `document` with native English sample copy when `lang === 'en'`
 * and the template has localized copy defined. Default Chinese (`'zh'`) is a no-op.
 */
export function localizeFreeformTemplate(
  series: FreeformTemplateSeriesId,
  document: FreeformDocument,
  lang: Lang = 'zh',
): FreeformDocument {
  if (lang !== 'en') return document
  const slidesCopy = ENGLISH_TEMPLATE_COPY[series]
  if (!slidesCopy) return document
  return {
    ...document,
    slides: document.slides.map((slide, index) => {
      const copy = slidesCopy[index]
      if (!copy) return slide
      return {
        ...slide,
        ...(copy.slideName ? { name: copy.slideName } : {}),
        nodes: applySlideOverrides(slide.nodes, copy.nodes),
      }
    }),
  }
}
