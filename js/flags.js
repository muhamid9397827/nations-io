/* Country catalogue and SVG flag loader. Flags are real national flags (rectangular SVGs). */

export const COUNTRIES = [
  { id: 'sy', ar: 'سوريا', en: 'Syria' }, { id: 'il', ar: 'إسرائيل', en: 'Israel' }, { id: 'sa', ar: 'السعودية', en: 'Saudi Arabia' }, { id: 'eg', ar: 'مصر', en: 'Egypt' },
  { id: 'ae', ar: 'الإمارات', en: 'UAE' }, { id: 'qa', ar: 'قطر', en: 'Qatar' }, { id: 'kw', ar: 'الكويت', en: 'Kuwait' }, { id: 'jo', ar: 'الأردن', en: 'Jordan' },
  { id: 'lb', ar: 'لبنان', en: 'Lebanon' }, { id: 'iq', ar: 'العراق', en: 'Iraq' }, { id: 'om', ar: 'عُمان', en: 'Oman' }, { id: 'ma', ar: 'المغرب', en: 'Morocco' },
  { id: 'dz', ar: 'الجزائر', en: 'Algeria' }, { id: 'tn', ar: 'تونس', en: 'Tunisia' }, { id: 'tr', ar: 'تركيا', en: 'Türkiye' }, { id: 'de', ar: 'ألمانيا', en: 'Germany' },
  { id: 'fr', ar: 'فرنسا', en: 'France' }, { id: 'it', ar: 'إيطاليا', en: 'Italy' }, { id: 'es', ar: 'إسبانيا', en: 'Spain' }, { id: 'pt', ar: 'البرتغال', en: 'Portugal' },
  { id: 'gb', ar: 'المملكة المتحدة', en: 'United Kingdom' }, { id: 'nl', ar: 'هولندا', en: 'Netherlands' }, { id: 'ch', ar: 'سويسرا', en: 'Switzerland' }, { id: 'at', ar: 'النمسا', en: 'Austria' },
  { id: 'pl', ar: 'بولندا', en: 'Poland' }, { id: 'ro', ar: 'رومانيا', en: 'Romania' }, { id: 'gr', ar: 'اليونان', en: 'Greece' }, { id: 'ua', ar: 'أوكرانيا', en: 'Ukraine' },
  { id: 'ru', ar: 'روسيا', en: 'Russia' }, { id: 'se', ar: 'السويد', en: 'Sweden' }, { id: 'no', ar: 'النرويج', en: 'Norway' }, { id: 'dk', ar: 'الدنمارك', en: 'Denmark' },
  { id: 'fi', ar: 'فنلندا', en: 'Finland' }, { id: 'us', ar: 'الولايات المتحدة', en: 'United States' }, { id: 'ca', ar: 'كندا', en: 'Canada' }, { id: 'br', ar: 'البرازيل', en: 'Brazil' },
  { id: 'mx', ar: 'المكسيك', en: 'Mexico' }, { id: 'ar', ar: 'الأرجنتين', en: 'Argentina' }, { id: 'jp', ar: 'اليابان', en: 'Japan' }, { id: 'kr', ar: 'كوريا الجنوبية', en: 'South Korea' },
  { id: 'cn', ar: 'الصين', en: 'China' }, { id: 'in', ar: 'الهند', en: 'India' }, { id: 'pk', ar: 'باكستان', en: 'Pakistan' }, { id: 'id', ar: 'إندونيسيا', en: 'Indonesia' },
  { id: 'ng', ar: 'نيجيريا', en: 'Nigeria' }, { id: 'ke', ar: 'كينيا', en: 'Kenya' }, { id: 'za', ar: 'جنوب أفريقيا', en: 'South Africa' }, { id: 'au', ar: 'أستراليا', en: 'Australia' },
  { id: 'af', ar: 'أفغانستان', en: 'Afghanistan' }, { id: 'al', ar: 'ألبانيا', en: 'Albania' }, { id: 'ad', ar: 'أندورا', en: 'Andorra' }, { id: 'ao', ar: 'أنغولا', en: 'Angola' },
  { id: 'ag', ar: 'أنتيغوا وبربودا', en: 'Antigua and Barbuda' }, { id: 'am', ar: 'أرمينيا', en: 'Armenia' }, { id: 'az', ar: 'أذربيجان', en: 'Azerbaijan' }, { id: 'bs', ar: 'الباهاما', en: 'Bahamas' },
  { id: 'bh', ar: 'البحرين', en: 'Bahrain' }, { id: 'bd', ar: 'بنغلاديش', en: 'Bangladesh' }, { id: 'bb', ar: 'بربادوس', en: 'Barbados' }, { id: 'by', ar: 'بيلاروسيا', en: 'Belarus' },
  { id: 'be', ar: 'بلجيكا', en: 'Belgium' }, { id: 'bz', ar: 'بليز', en: 'Belize' }, { id: 'bj', ar: 'بنين', en: 'Benin' }, { id: 'bt', ar: 'بوتان', en: 'Bhutan' },
  { id: 'bo', ar: 'بوليفيا', en: 'Bolivia' }, { id: 'ba', ar: 'البوسنة والهرسك', en: 'Bosnia and Herzegovina' }, { id: 'bw', ar: 'بوتسوانا', en: 'Botswana' }, { id: 'bn', ar: 'بروناي', en: 'Brunei' },
  { id: 'bg', ar: 'بلغاريا', en: 'Bulgaria' }, { id: 'bf', ar: 'بوركينا فاسو', en: 'Burkina Faso' }, { id: 'bi', ar: 'بوروندي', en: 'Burundi' }, { id: 'kh', ar: 'كمبوديا', en: 'Cambodia' },
  { id: 'cm', ar: 'الكاميرون', en: 'Cameroon' }, { id: 'cv', ar: 'الرأس الأخضر', en: 'Cape Verde' }, { id: 'cf', ar: 'جمهورية أفريقيا الوسطى', en: 'Central African Republic' }, { id: 'td', ar: 'تشاد', en: 'Chad' },
  { id: 'cl', ar: 'تشيلي', en: 'Chile' }, { id: 'co', ar: 'كولومبيا', en: 'Colombia' }, { id: 'km', ar: 'جزر القمر', en: 'Comoros' }, { id: 'cg', ar: 'الكونغو', en: 'Congo' },
  { id: 'cr', ar: 'كوستاريكا', en: 'Costa Rica' }, { id: 'hr', ar: 'كرواتيا', en: 'Croatia' }, { id: 'cu', ar: 'كوبا', en: 'Cuba' }, { id: 'cy', ar: 'قبرص', en: 'Cyprus' },
  { id: 'cz', ar: 'التشيك', en: 'Czechia' }, { id: 'dj', ar: 'جيبوتي', en: 'Djibouti' }, { id: 'dm', ar: 'دومينيكا', en: 'Dominica' }, { id: 'do', ar: 'جمهورية الدومينيكان', en: 'Dominican Republic' },
  { id: 'cd', ar: 'جمهورية الكونغو الديمقراطية', en: 'DR Congo' }, { id: 'ec', ar: 'الإكوادور', en: 'Ecuador' }, { id: 'sv', ar: 'السلفادور', en: 'El Salvador' }, { id: 'gq', ar: 'غينيا الاستوائية', en: 'Equatorial Guinea' },
  { id: 'er', ar: 'إريتريا', en: 'Eritrea' }, { id: 'ee', ar: 'إستونيا', en: 'Estonia' }, { id: 'sz', ar: 'إسواتيني', en: 'Eswatini' }, { id: 'et', ar: 'إثيوبيا', en: 'Ethiopia' },
  { id: 'fj', ar: 'فيجي', en: 'Fiji' }, { id: 'ga', ar: 'الغابون', en: 'Gabon' }, { id: 'gm', ar: 'غامبيا', en: 'Gambia' }, { id: 'ge', ar: 'جورجيا', en: 'Georgia' },
  { id: 'gh', ar: 'غانا', en: 'Ghana' }, { id: 'gd', ar: 'غرينادا', en: 'Grenada' }, { id: 'gt', ar: 'غواتيمالا', en: 'Guatemala' }, { id: 'gn', ar: 'غينيا', en: 'Guinea' },
  { id: 'gw', ar: 'غينيا بيساو', en: 'Guinea-Bissau' }, { id: 'gy', ar: 'غيانا', en: 'Guyana' }, { id: 'ht', ar: 'هايتي', en: 'Haiti' }, { id: 'hn', ar: 'هندوراس', en: 'Honduras' },
  { id: 'hu', ar: 'المجر', en: 'Hungary' }, { id: 'is', ar: 'آيسلندا', en: 'Iceland' }, { id: 'ir', ar: 'إيران', en: 'Iran' }, { id: 'ie', ar: 'أيرلندا', en: 'Ireland' },
  { id: 'ci', ar: 'ساحل العاج', en: 'Ivory Coast' }, { id: 'jm', ar: 'جامايكا', en: 'Jamaica' }, { id: 'kz', ar: 'كازاخستان', en: 'Kazakhstan' }, { id: 'ki', ar: 'كيريباتي', en: 'Kiribati' },
  { id: 'xk', ar: 'كوسوفو', en: 'Kosovo' }, { id: 'kg', ar: 'قيرغيزستان', en: 'Kyrgyzstan' }, { id: 'la', ar: 'لاوس', en: 'Laos' }, { id: 'lv', ar: 'لاتفيا', en: 'Latvia' },
  { id: 'ls', ar: 'ليسوتو', en: 'Lesotho' }, { id: 'lr', ar: 'ليبيريا', en: 'Liberia' }, { id: 'ly', ar: 'ليبيا', en: 'Libya' }, { id: 'li', ar: 'ليختنشتاين', en: 'Liechtenstein' },
  { id: 'lt', ar: 'ليتوانيا', en: 'Lithuania' }, { id: 'lu', ar: 'لوكسمبورغ', en: 'Luxembourg' }, { id: 'mg', ar: 'مدغشقر', en: 'Madagascar' }, { id: 'mw', ar: 'مالاوي', en: 'Malawi' },
  { id: 'my', ar: 'ماليزيا', en: 'Malaysia' }, { id: 'mv', ar: 'المالديف', en: 'Maldives' }, { id: 'ml', ar: 'مالي', en: 'Mali' }, { id: 'mt', ar: 'مالطا', en: 'Malta' },
  { id: 'mh', ar: 'جزر مارشال', en: 'Marshall Islands' }, { id: 'mr', ar: 'موريتانيا', en: 'Mauritania' }, { id: 'mu', ar: 'موريشيوس', en: 'Mauritius' }, { id: 'fm', ar: 'ميكرونيزيا', en: 'Micronesia' },
  { id: 'md', ar: 'مولدوفا', en: 'Moldova' }, { id: 'mc', ar: 'موناكو', en: 'Monaco' }, { id: 'mn', ar: 'منغوليا', en: 'Mongolia' }, { id: 'me', ar: 'الجبل الأسود', en: 'Montenegro' },
  { id: 'mz', ar: 'موزمبيق', en: 'Mozambique' }, { id: 'mm', ar: 'ميانمار', en: 'Myanmar' }, { id: 'na', ar: 'ناميبيا', en: 'Namibia' }, { id: 'nr', ar: 'ناورو', en: 'Nauru' },
  { id: 'np', ar: 'نيبال', en: 'Nepal' }, { id: 'nz', ar: 'نيوزيلندا', en: 'New Zealand' }, { id: 'ni', ar: 'نيكاراغوا', en: 'Nicaragua' }, { id: 'ne', ar: 'النيجر', en: 'Niger' },
  { id: 'kp', ar: 'كوريا الشمالية', en: 'North Korea' }, { id: 'mk', ar: 'مقدونيا الشمالية', en: 'North Macedonia' }, { id: 'pw', ar: 'بالاو', en: 'Palau' }, { id: 'ps', ar: 'فلسطين', en: 'Palestine' },
  { id: 'pa', ar: 'بنما', en: 'Panama' }, { id: 'pg', ar: 'بابوا غينيا الجديدة', en: 'Papua New Guinea' }, { id: 'py', ar: 'باراغواي', en: 'Paraguay' }, { id: 'pe', ar: 'بيرو', en: 'Peru' },
  { id: 'ph', ar: 'الفلبين', en: 'Philippines' }, { id: 'rw', ar: 'رواندا', en: 'Rwanda' }, { id: 'kn', ar: 'سانت كيتس ونيفيس', en: 'Saint Kitts and Nevis' }, { id: 'lc', ar: 'سانت لوسيا', en: 'Saint Lucia' },
  { id: 'vc', ar: 'سانت فينسنت والغرينادين', en: 'Saint Vincent and the Grenadines' }, { id: 'ws', ar: 'ساموا', en: 'Samoa' }, { id: 'sm', ar: 'سان مارينو', en: 'San Marino' }, { id: 'st', ar: 'ساو تومي وبرينسيبي', en: 'Sao Tome and Principe' },
  { id: 'sn', ar: 'السنغال', en: 'Senegal' }, { id: 'rs', ar: 'صربيا', en: 'Serbia' }, { id: 'sc', ar: 'سيشل', en: 'Seychelles' }, { id: 'sl', ar: 'سيراليون', en: 'Sierra Leone' },
  { id: 'sg', ar: 'سنغافورة', en: 'Singapore' }, { id: 'sk', ar: 'سلوفاكيا', en: 'Slovakia' }, { id: 'si', ar: 'سلوفينيا', en: 'Slovenia' }, { id: 'sb', ar: 'جزر سليمان', en: 'Solomon Islands' },
  { id: 'so', ar: 'الصومال', en: 'Somalia' }, { id: 'ss', ar: 'جنوب السودان', en: 'South Sudan' }, { id: 'lk', ar: 'سريلانكا', en: 'Sri Lanka' }, { id: 'sd', ar: 'السودان', en: 'Sudan' },
  { id: 'sr', ar: 'سورينام', en: 'Suriname' }, { id: 'tw', ar: 'تايوان', en: 'Taiwan' }, { id: 'tj', ar: 'طاجيكستان', en: 'Tajikistan' }, { id: 'tz', ar: 'تنزانيا', en: 'Tanzania' },
  { id: 'th', ar: 'تايلاند', en: 'Thailand' }, { id: 'tl', ar: 'تيمور الشرقية', en: 'Timor-Leste' }, { id: 'tg', ar: 'توغو', en: 'Togo' }, { id: 'to', ar: 'تونغا', en: 'Tonga' },
  { id: 'tt', ar: 'ترينيداد وتوباغو', en: 'Trinidad and Tobago' }, { id: 'tm', ar: 'تركمانستان', en: 'Turkmenistan' }, { id: 'tv', ar: 'توفالو', en: 'Tuvalu' }, { id: 'ug', ar: 'أوغندا', en: 'Uganda' },
  { id: 'uy', ar: 'أوروغواي', en: 'Uruguay' }, { id: 'uz', ar: 'أوزبكستان', en: 'Uzbekistan' }, { id: 'vu', ar: 'فانواتو', en: 'Vanuatu' }, { id: 'va', ar: 'الفاتيكان', en: 'Vatican City' },
  { id: 've', ar: 'فنزويلا', en: 'Venezuela' }, { id: 'vn', ar: 'فيتنام', en: 'Vietnam' }, { id: 'ye', ar: 'اليمن', en: 'Yemen' }, { id: 'zm', ar: 'زامبيا', en: 'Zambia' },
  { id: 'zw', ar: 'زيمبابوي', en: 'Zimbabwe' },
];


export const COUNTRY_MAP = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));
const COUNTRY_INDEX = Object.fromEntries(COUNTRIES.map((c, i) => [c.id, i]));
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
  za: '#3F8A7A', au: '#B07A3A', il: '#3D6FB5', ps: '#3F7F52',
  ir: '#4E7C62', af: '#8A6A3A', tw: '#3F7FA0', xk: '#3F5F9A', va: '#A88A3A',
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
  // Golden-angle spacing across the whole catalogue keeps the 197 land/trail colours well apart.
  const idx = COUNTRY_INDEX[id];
  if (idx != null) return Math.round((idx * 137.508) % 360);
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
  if (!id || !COUNTRY_MAP[id]) id = 'sy';
  if (!RGB_CACHE[id]) RGB_CACHE[id] = COUNTRY_COLORS[id] ? hexRgb(COUNTRY_COLORS[id]) : hslToRgb(countryHue(id), 62, 46);
  return RGB_CACHE[id];
}
export function countryColor(id) {
  if (!id || !COUNTRY_MAP[id]) id = 'sy';
  if (!COLOR_CACHE[id]) COLOR_CACHE[id] = COUNTRY_COLORS[id] || `hsl(${countryHue(id)}, 62%, 46%)`;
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
