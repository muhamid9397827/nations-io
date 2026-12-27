/* Country catalogue and SVG flag loader. Flags are real national flags (rectangular SVGs). */

export const COUNTRIES = [
  { id: 'sy', ar: 'سوريا', en: 'Syria' },
  { id: 'sa', ar: 'السعودية', en: 'Saudi Arabia' },
  { id: 'eg', ar: 'مصر', en: 'Egypt' },
  { id: 'ae', ar: 'الإمارات', en: 'UAE' },
  { id: 'qa', ar: 'قطر', en: 'Qatar' },
  { id: 'kw', ar: 'الكويت', en: 'Kuwait' },
  { id: 'jo', ar: 'الأردن', en: 'Jordan' },
  { id: 'lb', ar: 'لبنان', en: 'Lebanon' },
  { id: 'iq', ar: 'العراق', en: 'Iraq' },
  { id: 'om', ar: 'عُمان', en: 'Oman' },
  { id: 'ma', ar: 'المغرب', en: 'Morocco' },
  { id: 'dz', ar: 'الجزائر', en: 'Algeria' },
  { id: 'tn', ar: 'تونس', en: 'Tunisia' },
  { id: 'tr', ar: 'تركيا', en: 'Türkiye' },
  { id: 'de', ar: 'ألمانيا', en: 'Germany' },
  { id: 'fr', ar: 'فرنسا', en: 'France' },
  { id: 'it', ar: 'إيطاليا', en: 'Italy' },
  { id: 'es', ar: 'إسبانيا', en: 'Spain' },
  { id: 'pt', ar: 'البرتغال', en: 'Portugal' },
  { id: 'gb', ar: 'المملكة المتحدة', en: 'United Kingdom' },
  { id: 'nl', ar: 'هولندا', en: 'Netherlands' },
  { id: 'ch', ar: 'سويسرا', en: 'Switzerland' },
  { id: 'at', ar: 'النمسا', en: 'Austria' },
  { id: 'pl', ar: 'بولندا', en: 'Poland' },
  { id: 'ro', ar: 'رومانيا', en: 'Romania' },
  { id: 'gr', ar: 'اليونان', en: 'Greece' },
  { id: 'ua', ar: 'أوكرانيا', en: 'Ukraine' },
  { id: 'ru', ar: 'روسيا', en: 'Russia' },
  { id: 'se', ar: 'السويد', en: 'Sweden' },
  { id: 'no', ar: 'النرويج', en: 'Norway' },
  { id: 'dk', ar: 'الدنمارك', en: 'Denmark' },
  { id: 'fi', ar: 'فنلندا', en: 'Finland' },
  { id: 'us', ar: 'الولايات المتحدة', en: 'United States' },
  { id: 'ca', ar: 'كندا', en: 'Canada' },
  { id: 'br', ar: 'البرازيل', en: 'Brazil' },
  { id: 'mx', ar: 'المكسيك', en: 'Mexico' },
  { id: 'ar', ar: 'الأرجنتين', en: 'Argentina' },
  { id: 'jp', ar: 'اليابان', en: 'Japan' },
  { id: 'kr', ar: 'كوريا الجنوبية', en: 'South Korea' },
  { id: 'cn', ar: 'الصين', en: 'China' },
  { id: 'in', ar: 'الهند', en: 'India' },
  { id: 'pk', ar: 'باكستان', en: 'Pakistan' },
  { id: 'id', ar: 'إندونيسيا', en: 'Indonesia' },
  { id: 'ng', ar: 'نيجيريا', en: 'Nigeria' },
  { id: 'ke', ar: 'كينيا', en: 'Kenya' },
  { id: 'za', ar: 'جنوب أفريقيا', en: 'South Africa' },
  { id: 'au', ar: 'أستراليا', en: 'Australia' },
];

export const COUNTRY_MAP = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));
export const FLAG_IMAGES = {};

/* Rich, harmonious land/identity colours (used for terrain, trails, borders and minimap).
 * Hand-picked across the hue wheel so neighbouring countries read as distinct on the strategy map. */
const COUNTRY_COLORS = {
  sy: '#2F8F8A', sa: '#2E7D4F', eg: '#B88A2E', ae: '#2F6DB3', qa: '#7E3F78',
  kw: '#3C8A6E', jo: '#A85E3E', lb: '#5C7A3A', iq: '#9A5A30', om: '#4E6FA8',
  ma: '#A44A4A', dz: '#3E8A9A', tn: '#A06A3E', tr: '#9A3F5C', de: '#4A5D7A',
  fr: '#3E5FA6', it: '#5C8A4C', es: '#B56A32', pt: '#2F7F6A', gb: '#7A4F8E',
  nl: '#C06A2E', ch: '#8E3B3B', at: '#C05A68', pl: '#A84F6E', ro: '#4F7F8A',
  gr: '#3F6FA0', ua: '#C29A32', ru: '#7A4A5C', se: '#3E7FA6', no: '#4A6A8A',
  dk: '#A84A4A', fi: '#5A8FA8', us: '#3F5F9A', ca: '#B54A3E', br: '#3F8A4A',
  mx: '#B06A3A', ar: '#4A8AA8', jp: '#B04A5A', kr: '#4A5FA8', cn: '#B04A3E',
  in: '#C08A3A', pk: '#3F7A5A', id: '#A85A3A', ng: '#3E8A6A', ke: '#8A5A3A',
  za: '#3F8A7A', au: '#B07A3A',
};
const COLOR_CACHE = {};
const RGB_CACHE = {};
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function countryHue(id) {
  let h = 0;
  const s = String(id || 'sy');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}
function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function countryRgb(id) {
  const key = COUNTRY_COLORS[id] ? id : 'sy';
  if (!RGB_CACHE[key]) RGB_CACHE[key] = COUNTRY_COLORS[key] ? hexRgb(COUNTRY_COLORS[key]) : hslToRgb(countryHue(key), 62, 46);
  return RGB_CACHE[key];
}
export function countryColor(id) {
  const key = COUNTRY_COLORS[id] ? id : 'sy';
  if (!COLOR_CACHE[key]) COLOR_CACHE[key] = COUNTRY_COLORS[key] || `hsl(${countryHue(key)}, 62%, 46%)`;
  return COLOR_CACHE[key];
}

export function flagPath(id) {
  return `flags/${id}.svg`;
}

export function loadFlags() {
  const jobs = COUNTRIES.map((c) => new Promise((resolve) => {
    if (FLAG_IMAGES[c.id]) { resolve(FLAG_IMAGES[c.id]); return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = flagPath(c.id);
    FLAG_IMAGES[c.id] = img;
  }));
  return Promise.all(jobs);
}

export function countryName(id, lang) {
  const c = COUNTRY_MAP[id];
  return c ? (lang === 'ar' ? c.ar : c.en) : id;
}
