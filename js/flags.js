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

const COLOR_CACHE = {};
export function countryColor(id) {
  if (!COLOR_CACHE[id]) {
    let h = 0;
    const s = String(id || 'sy');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    COLOR_CACHE[id] = `hsl(${h}, 84%, 62%)`;
  }
  return COLOR_CACHE[id];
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
