/**
 * Vintage Cam — Film stock definitions, aspect ratios, and quartz date formatting.
 * Zero external dependencies.
 */

export const FILMS = [
  {
    id: 'gold',
    name: 'KODAK GOLD 200',
    shortName: 'GOLD 200',
    iso: '200',
    accent: '#e6a817',
    mono: 0,
    gain: [1.08, 1.01, 0.87],
    lift: [0.028, 0.014, -0.012],
    contrast: 1.07,
    saturation: 1.14,
    fade: 0.035,
    vignette: 0.36,
    grain: 0.055,
    halation: 0.08,
    splitShadow: [0.03, 0.01, -0.025],
    splitHighlight: [0.05, 0.025, -0.04],
    cssFilter: 'contrast(1.06) saturate(1.18) sepia(0.16) brightness(1.02)'
  },
  {
    id: 'portra',
    name: 'PORTRA 400',
    shortName: 'PORTRA',
    iso: '400',
    accent: '#d99a7e',
    mono: 0,
    gain: [1.04, 1.01, 0.96],
    lift: [0.035, 0.026, 0.022],
    contrast: 0.96,
    saturation: 0.92,
    fade: 0.055,
    vignette: 0.24,
    grain: 0.042,
    halation: 0.06,
    splitShadow: [0.012, 0.015, 0.012],
    splitHighlight: [0.035, 0.018, -0.012],
    cssFilter: 'contrast(0.95) saturate(0.92) brightness(1.05) sepia(0.08)'
  },
  {
    id: 'superia',
    name: 'FUJI SUPERIA 400',
    shortName: 'SUPERIA',
    iso: '400',
    accent: '#34a870',
    mono: 0,
    gain: [0.95, 1.06, 0.99],
    lift: [-0.01, 0.028, 0.015],
    contrast: 1.1,
    saturation: 1.1,
    fade: 0.025,
    vignette: 0.32,
    grain: 0.052,
    halation: 0.05,
    splitShadow: [-0.025, 0.035, 0.012],
    splitHighlight: [0.025, -0.005, 0.02],
    cssFilter: 'contrast(1.09) saturate(1.12) hue-rotate(-6deg)'
  },
  {
    id: 'cinestill',
    name: 'CINESTILL 800T',
    shortName: '800T',
    iso: '800',
    accent: '#d9382e',
    mono: 0,
    gain: [0.92, 0.99, 1.14],
    lift: [-0.02, 0.018, 0.042],
    contrast: 1.14,
    saturation: 1.18,
    fade: 0.03,
    vignette: 0.42,
    grain: 0.072,
    halation: 0.34,
    splitShadow: [-0.04, 0.018, 0.055],
    splitHighlight: [0.06, 0.01, -0.035],
    cssFilter: 'contrast(1.12) saturate(1.15) hue-rotate(8deg) brightness(0.98)'
  },
  {
    id: 'trix',
    name: 'KODAK TRI-X 400',
    shortName: 'TRI-X',
    iso: '400',
    accent: '#c8c8c8',
    mono: 1,
    gain: [1.02, 1.01, 0.98],
    lift: [0.015, 0.015, 0.012],
    contrast: 1.24,
    saturation: 0.0,
    fade: 0.04,
    vignette: 0.4,
    grain: 0.088,
    halation: 0.03,
    splitShadow: [0.0, 0.0, 0.0],
    splitHighlight: [0.01, 0.008, 0.0],
    cssFilter: 'grayscale(1) contrast(1.25) brightness(1.02)'
  },
  {
    id: 'polaroid',
    name: 'POLAROID SX-70',
    shortName: 'SX-70',
    iso: '160',
    accent: '#59a6bd',
    mono: 0,
    gain: [1.04, 1.02, 0.92],
    lift: [0.045, 0.052, 0.058],
    contrast: 0.94,
    saturation: 0.88,
    fade: 0.085,
    vignette: 0.48,
    grain: 0.062,
    halation: 0.14,
    splitShadow: [-0.02, 0.025, 0.045],
    splitHighlight: [0.055, 0.04, -0.035],
    cssFilter: 'contrast(0.92) saturate(0.85) sepia(0.22) brightness(1.04)'
  }
];

export const ASPECT_RATIOS = [
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: 'full', label: 'FULL', ratio: null }
];

export const DATE_FORMATS = [
  { id: 'ymd', label: "'YY MM DD" },
  { id: 'mdy', label: "MM DD 'YY" },
  { id: 'dmy', label: 'DD.MM.YYYY' },
  { id: 'off', label: 'OFF' }
];

export const GRAIN_LEVELS = [
  { id: 'off', label: 'OFF', multiplier: 0.0 },
  { id: 'low', label: 'LOW', multiplier: 0.55 },
  { id: 'med', label: 'MED', multiplier: 1.0 },
  { id: 'high', label: 'HIGH', multiplier: 1.65 }
];

export const LEAK_MODES = [
  { id: 'off', label: 'OFF' },
  { id: 'subtle', label: 'SUBTLE' },
  { id: 'random', label: 'RANDOM' }
];

export function formatDateStamp(date = new Date(), formatId = 'ymd') {
  if (formatId === 'off') return '';
  const yyyy = String(date.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');

  switch (formatId) {
    case 'mdy':
      return `${mm} ${dd} '${yy}`;
    case 'dmy':
      return `${dd}.${mm}.${yyyy}`;
    case 'ymd':
    default:
      return `'${yy} ${mm} ${dd}`;
  }
}

export function getFilmById(id) {
  return FILMS.find((f) => f.id === id) || FILMS[0];
}

export function getGrainMultiplier(levelId) {
  return (GRAIN_LEVELS.find((g) => g.id === levelId) || GRAIN_LEVELS[2]).multiplier;
}
