import { CategoryNode, Team } from '../types/dzsport';

export type FootballFederation = 'uefa' | 'conmebol' | 'caf' | 'afc' | 'concacaf' | 'ofc';

export interface CountryMeta {
  canonical: string;
  nameAr: string;
  code: string;
  flag: string;
  federation: FootballFederation;
  aliases: string[];
}

const CONTINENTAL_WORDS = new Set([
  'europe',
  'africa',
  'asia',
  'south america',
  'north america',
  'central america',
  'central & north america',
  'oceania',
  'world',
  'international',
  'اوروبا',
  'أوروبا',
  'افريقيا',
  'إفريقيا',
  'آسيا',
  'اسيا',
  'امريكا الجنوبية',
  'أمريكا الجنوبية',
  'امريكا الشمالية',
  'أمريكا الشمالية',
  'العالم',
  'دولي',
]);

export const COUNTRY_CATALOG: CountryMeta[] = [
  {
    canonical: 'Algeria',
    nameAr: 'الجزائر',
    code: 'DZA',
    flag: '🇩🇿',
    federation: 'caf',
    aliases: ['algeria', 'algerie', 'algérie', 'dz', 'dza', 'alg', 'الجزائر', 'جزائر'],
  },
  {
    canonical: 'England',
    nameAr: 'إنجلترا',
    code: 'ENG',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    federation: 'uefa',
    aliases: ['england', 'eng', 'gb-eng', 'uk', 'انجلترا', 'إنجلترا', 'انكلترا'],
  },
  {
    canonical: 'Scotland',
    nameAr: 'اسكتلندا',
    code: 'SCO',
    flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
    federation: 'uefa',
    aliases: ['scotland', 'sco', 'gb-sct', 'اسكتلندا', 'إسكتلندا'],
  },
  {
    canonical: 'Wales',
    nameAr: 'ويلز',
    code: 'WAL',
    flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
    federation: 'uefa',
    aliases: ['wales', 'wal', 'gb-wls', 'ويلز'],
  },
  {
    canonical: 'Northern Ireland',
    nameAr: 'أيرلندا الشمالية',
    code: 'NIR',
    flag: '🇬🇧',
    federation: 'uefa',
    aliases: ['northern ireland', 'nir', 'gb-nir', 'ايرلندا الشمالية', 'أيرلندا الشمالية'],
  },
  {
    canonical: 'Spain',
    nameAr: 'إسبانيا',
    code: 'ESP',
    flag: '🇪🇸',
    federation: 'uefa',
    aliases: ['spain', 'espana', 'españa', 'esp', 'es', 'اسبانيا', 'إسبانيا'],
  },
  {
    canonical: 'Germany',
    nameAr: 'ألمانيا',
    code: 'GER',
    flag: '🇩🇪',
    federation: 'uefa',
    aliases: ['germany', 'deutschland', 'ger', 'deu', 'de', 'المانيا', 'ألمانيا'],
  },
  {
    canonical: 'Italy',
    nameAr: 'إيطاليا',
    code: 'ITA',
    flag: '🇮🇹',
    federation: 'uefa',
    aliases: ['italy', 'italia', 'ita', 'it', 'ايطاليا', 'إيطاليا'],
  },
  {
    canonical: 'France',
    nameAr: 'فرنسا',
    code: 'FRA',
    flag: '🇫🇷',
    federation: 'uefa',
    aliases: ['france', 'fra', 'fr', 'فرنسا'],
  },
  {
    canonical: 'Portugal',
    nameAr: 'البرتغال',
    code: 'POR',
    flag: '🇵🇹',
    federation: 'uefa',
    aliases: ['portugal', 'por', 'prt', 'pt', 'البرتغال', 'برتغال'],
  },
  {
    canonical: 'Netherlands',
    nameAr: 'هولندا',
    code: 'NED',
    flag: '🇳🇱',
    federation: 'uefa',
    aliases: ['netherlands', 'holland', 'nederland', 'ned', 'nld', 'nl', 'هولندا'],
  },
  {
    canonical: 'Belgium',
    nameAr: 'بلجيكا',
    code: 'BEL',
    flag: '🇧🇪',
    federation: 'uefa',
    aliases: ['belgium', 'belgie', 'belgique', 'bel', 'be', 'بلجيكا'],
  },
  {
    canonical: 'Brazil',
    nameAr: 'البرازيل',
    code: 'BRA',
    flag: '🇧🇷',
    federation: 'conmebol',
    aliases: ['brazil', 'brasil', 'bra', 'br', 'البرازيل', 'برازيل'],
  },
  {
    canonical: 'Argentina',
    nameAr: 'الأرجنتين',
    code: 'ARG',
    flag: '🇦🇷',
    federation: 'conmebol',
    aliases: ['argentina', 'arg', 'ar', 'الارجنتين', 'الأرجنتين', 'ارجنتين'],
  },
  {
    canonical: 'Uruguay',
    nameAr: 'أوروغواي',
    code: 'URY',
    flag: '🇺🇾',
    federation: 'conmebol',
    aliases: ['uruguay', 'uru', 'ury', 'uy', 'اوروغواي', 'أوروغواي', 'الأوروغواي'],
  },
  {
    canonical: 'Colombia',
    nameAr: 'كولومبيا',
    code: 'COL',
    flag: '🇨🇴',
    federation: 'conmebol',
    aliases: ['colombia', 'col', 'co', 'كولومبيا'],
  },
  {
    canonical: 'Ecuador',
    nameAr: 'الإكوادور',
    code: 'ECU',
    flag: '🇪🇨',
    federation: 'conmebol',
    aliases: ['ecuador', 'ecu', 'ec', 'الاكوادور', 'الإكوادور', 'اكوادور'],
  },
  {
    canonical: 'Chile',
    nameAr: 'تشيلي',
    code: 'CHI',
    flag: '🇨🇱',
    federation: 'conmebol',
    aliases: ['chile', 'chi', 'chl', 'cl', 'تشيلي'],
  },
  {
    canonical: 'Paraguay',
    nameAr: 'باراغواي',
    code: 'PAR',
    flag: '🇵🇾',
    federation: 'conmebol',
    aliases: ['paraguay', 'par', 'pry', 'py', 'باراغواي', 'الباراغواي'],
  },
  {
    canonical: 'Peru',
    nameAr: 'بيرو',
    code: 'PER',
    flag: '🇵🇪',
    federation: 'conmebol',
    aliases: ['peru', 'perú', 'per', 'pe', 'بيرو'],
  },
  {
    canonical: 'Bolivia',
    nameAr: 'بوليفيا',
    code: 'BOL',
    flag: '🇧🇴',
    federation: 'conmebol',
    aliases: ['bolivia', 'bol', 'bo', 'بوليفيا'],
  },
  {
    canonical: 'Venezuela',
    nameAr: 'فنزويلا',
    code: 'VEN',
    flag: '🇻🇪',
    federation: 'conmebol',
    aliases: ['venezuela', 'ven', 've', 'فنزويلا'],
  },
  {
    canonical: 'Mexico',
    nameAr: 'المكسيك',
    code: 'MEX',
    flag: '🇲🇽',
    federation: 'concacaf',
    aliases: ['mexico', 'méxico', 'mex', 'mx', 'المكسيك', 'مكسيك'],
  },
  {
    canonical: 'United States',
    nameAr: 'الولايات المتحدة',
    code: 'USA',
    flag: '🇺🇸',
    federation: 'concacaf',
    aliases: ['usa', 'united states', 'us', 'الولايات المتحدة', 'امريكا', 'أمريكا'],
  },
  {
    canonical: 'Canada',
    nameAr: 'كندا',
    code: 'CAN',
    flag: '🇨🇦',
    federation: 'concacaf',
    aliases: ['canada', 'can', 'ca', 'كندا'],
  },
  {
    canonical: 'Morocco',
    nameAr: 'المغرب',
    code: 'MAR',
    flag: '🇲🇦',
    federation: 'caf',
    aliases: ['morocco', 'maroc', 'mar', 'ma', 'المغرب', 'مغرب'],
  },
  {
    canonical: 'Tunisia',
    nameAr: 'تونس',
    code: 'TUN',
    flag: '🇹🇳',
    federation: 'caf',
    aliases: ['tunisia', 'tunisie', 'tun', 'tn', 'تونس'],
  },
  {
    canonical: 'Egypt',
    nameAr: 'مصر',
    code: 'EGY',
    flag: '🇪🇬',
    federation: 'caf',
    aliases: ['egypt', 'egypte', 'egy', 'eg', 'مصر'],
  },
  {
    canonical: 'Libya',
    nameAr: 'ليبيا',
    code: 'LBY',
    flag: '🇱🇾',
    federation: 'caf',
    aliases: ['libya', 'lby', 'ly', 'ليبيا'],
  },
  {
    canonical: 'Mauritania',
    nameAr: 'موريتانيا',
    code: 'MRT',
    flag: '🇲🇷',
    federation: 'caf',
    aliases: ['mauritania', 'mtn', 'mrt', 'mr', 'موريتانيا'],
  },
  {
    canonical: 'Sudan',
    nameAr: 'السودان',
    code: 'SDN',
    flag: '🇸🇩',
    federation: 'caf',
    aliases: ['sudan', 'sdn', 'sd', 'السودان'],
  },
  {
    canonical: 'Saudi Arabia',
    nameAr: 'السعودية',
    code: 'KSA',
    flag: '🇸🇦',
    federation: 'afc',
    aliases: ['saudi arabia', 'saudi', 'ksa', 'sau', 'sa', 'السعودية', 'سعودية'],
  },
  {
    canonical: 'United Arab Emirates',
    nameAr: 'الإمارات',
    code: 'UAE',
    flag: '🇦🇪',
    federation: 'afc',
    aliases: ['united arab emirates', 'uae', 'are', 'ae', 'الامارات', 'الإمارات'],
  },
  {
    canonical: 'Qatar',
    nameAr: 'قطر',
    code: 'QAT',
    flag: '🇶🇦',
    federation: 'afc',
    aliases: ['qatar', 'qat', 'qa', 'قطر'],
  },
  {
    canonical: 'Iraq',
    nameAr: 'العراق',
    code: 'IRQ',
    flag: '🇮🇶',
    federation: 'afc',
    aliases: ['iraq', 'irq', 'iq', 'العراق'],
  },
  {
    canonical: 'Jordan',
    nameAr: 'الأردن',
    code: 'JOR',
    flag: '🇯🇴',
    federation: 'afc',
    aliases: ['jordan', 'jor', 'jo', 'الاردن', 'الأردن'],
  },
  {
    canonical: 'Turkey',
    nameAr: 'تركيا',
    code: 'TUR',
    flag: '🇹🇷',
    federation: 'uefa',
    aliases: ['turkey', 'turkiye', 'türkiye', 'tur', 'tr', 'تركيا'],
  },
  {
    canonical: 'Switzerland',
    nameAr: 'سويسرا',
    code: 'SUI',
    flag: '🇨🇭',
    federation: 'uefa',
    aliases: ['switzerland', 'suisse', 'sui', 'che', 'ch', 'سويسرا'],
  },
  {
    canonical: 'Austria',
    nameAr: 'النمسا',
    code: 'AUT',
    flag: '🇦🇹',
    federation: 'uefa',
    aliases: ['austria', 'österreich', 'aut', 'at', 'النمسا'],
  },
  {
    canonical: 'Greece',
    nameAr: 'اليونان',
    code: 'GRE',
    flag: '🇬🇷',
    federation: 'uefa',
    aliases: ['greece', 'gre', 'grc', 'gr', 'اليونان'],
  },
  {
    canonical: 'Croatia',
    nameAr: 'كرواتيا',
    code: 'CRO',
    flag: '🇭🇷',
    federation: 'uefa',
    aliases: ['croatia', 'hrvatska', 'cro', 'hrv', 'hr', 'كرواتيا'],
  },
  {
    canonical: 'Serbia',
    nameAr: 'صربيا',
    code: 'SRB',
    flag: '🇷🇸',
    federation: 'uefa',
    aliases: ['serbia', 'srb', 'rs', 'صربيا'],
  },
  {
    canonical: 'Czechia',
    nameAr: 'التشيك',
    code: 'CZE',
    flag: '🇨🇿',
    federation: 'uefa',
    aliases: ['czechia', 'czech republic', 'cze', 'cz', 'التشيك', 'تشيك'],
  },
  {
    canonical: 'Poland',
    nameAr: 'بولندا',
    code: 'POL',
    flag: '🇵🇱',
    federation: 'uefa',
    aliases: ['poland', 'polska', 'pol', 'pl', 'بولندا'],
  },
  {
    canonical: 'Denmark',
    nameAr: 'الدنمارك',
    code: 'DEN',
    flag: '🇩🇰',
    federation: 'uefa',
    aliases: ['denmark', 'danmark', 'den', 'dnk', 'dk', 'الدنمارك'],
  },
  {
    canonical: 'Norway',
    nameAr: 'النرويج',
    code: 'NOR',
    flag: '🇳🇴',
    federation: 'uefa',
    aliases: ['norway', 'norge', 'nor', 'no', 'النرويج'],
  },
  {
    canonical: 'Sweden',
    nameAr: 'السويد',
    code: 'SWE',
    flag: '🇸🇪',
    federation: 'uefa',
    aliases: ['sweden', 'sverige', 'swe', 'se', 'السويد'],
  },
  {
    canonical: 'Ukraine',
    nameAr: 'أوكرانيا',
    code: 'UKR',
    flag: '🇺🇦',
    federation: 'uefa',
    aliases: ['ukraine', 'ukr', 'ua', 'اوكرانيا', 'أوكرانيا'],
  },
  {
    canonical: 'Russia',
    nameAr: 'روسيا',
    code: 'RUS',
    flag: '🇷🇺',
    federation: 'uefa',
    aliases: ['russia', 'rus', 'ru', 'روسيا'],
  },
  {
    canonical: 'Romania',
    nameAr: 'رومانيا',
    code: 'ROU',
    flag: '🇷🇴',
    federation: 'uefa',
    aliases: ['romania', 'rou', 'rom', 'ro', 'رومانيا'],
  },
  {
    canonical: 'Hungary',
    nameAr: 'المجر',
    code: 'HUN',
    flag: '🇭🇺',
    federation: 'uefa',
    aliases: ['hungary', 'hun', 'hu', 'المجر', 'هنغاريا'],
  },
  {
    canonical: 'Slovakia',
    nameAr: 'سلوفاكيا',
    code: 'SVK',
    flag: '🇸🇰',
    federation: 'uefa',
    aliases: ['slovakia', 'svk', 'sk', 'سلوفاكيا'],
  },
  {
    canonical: 'Slovenia',
    nameAr: 'سلوفينيا',
    code: 'SVN',
    flag: '🇸🇮',
    federation: 'uefa',
    aliases: ['slovenia', 'svn', 'si', 'سلوفينيا'],
  },
  {
    canonical: 'Azerbaijan',
    nameAr: 'أذربيجان',
    code: 'AZE',
    flag: '🇦🇿',
    federation: 'uefa',
    aliases: ['azerbaijan', 'aze', 'az', 'اذربيجان', 'أذربيجان'],
  },
  {
    canonical: 'Kazakhstan',
    nameAr: 'كازاخستان',
    code: 'KAZ',
    flag: '🇰🇿',
    federation: 'uefa',
    aliases: ['kazakhstan', 'kaz', 'kz', 'كازاخستان'],
  },
  {
    canonical: 'Cyprus',
    nameAr: 'قبرص',
    code: 'CYP',
    flag: '🇨🇾',
    federation: 'uefa',
    aliases: ['cyprus', 'cyp', 'cy', 'قبرص'],
  },
  {
    canonical: 'Ireland',
    nameAr: 'أيرلندا',
    code: 'IRL',
    flag: '🇮🇪',
    federation: 'uefa',
    aliases: ['ireland', 'republic of ireland', 'irl', 'ie', 'ايرلندا', 'أيرلندا'],
  },
  {
    canonical: 'South Africa',
    nameAr: 'جنوب إفريقيا',
    code: 'RSA',
    flag: '🇿🇦',
    federation: 'caf',
    aliases: ['south africa', 'rsa', 'zaf', 'za', 'جنوب افريقيا', 'جنوب إفريقيا'],
  },
  {
    canonical: 'Nigeria',
    nameAr: 'نيجيريا',
    code: 'NGA',
    flag: '🇳🇬',
    federation: 'caf',
    aliases: ['nigeria', 'nga', 'ng', 'نيجيريا'],
  },
  {
    canonical: 'Senegal',
    nameAr: 'السنغال',
    code: 'SEN',
    flag: '🇸🇳',
    federation: 'caf',
    aliases: ['senegal', 'sénégal', 'sen', 'sn', 'السنغال', 'سنغال'],
  },
  {
    canonical: 'Ivory Coast',
    nameAr: 'ساحل العاج',
    code: 'CIV',
    flag: '🇨🇮',
    federation: 'caf',
    aliases: ['ivory coast', "cote d'ivoire", 'côte d’ivoire', 'civ', 'ci', 'ساحل العاج', 'كوت ديفوار'],
  },
  {
    canonical: 'Cameroon',
    nameAr: 'الكاميرون',
    code: 'CMR',
    flag: '🇨🇲',
    federation: 'caf',
    aliases: ['cameroon', 'cameroun', 'cmr', 'cm', 'الكاميرون', 'كاميرون'],
  },
  {
    canonical: 'Ghana',
    nameAr: 'غانا',
    code: 'GHA',
    flag: '🇬🇭',
    federation: 'caf',
    aliases: ['ghana', 'gha', 'gh', 'غانا'],
  },
  {
    canonical: 'DR Congo',
    nameAr: 'الكونغو الديمقراطية',
    code: 'COD',
    flag: '🇨🇩',
    federation: 'caf',
    aliases: ['dr congo', 'congo dr', 'cod', 'cd', 'الكونغو الديمقراطية'],
  },
  {
    canonical: 'Tanzania',
    nameAr: 'تنزانيا',
    code: 'TAN',
    flag: '🇹🇿',
    federation: 'caf',
    aliases: ['tanzania', 'tan', 'tza', 'tz', 'تنزانيا'],
  },
  {
    canonical: 'Angola',
    nameAr: 'أنغولا',
    code: 'ANG',
    flag: '🇦🇴',
    federation: 'caf',
    aliases: ['angola', 'ang', 'ago', 'ao', 'انغولا', 'أنغولا'],
  },
  {
    canonical: 'Mali',
    nameAr: 'مالي',
    code: 'MLI',
    flag: '🇲🇱',
    federation: 'caf',
    aliases: ['mali', 'mli', 'ml', 'مالي'],
  },
  {
    canonical: 'Guinea',
    nameAr: 'غينيا',
    code: 'GUI',
    flag: '🇬🇳',
    federation: 'caf',
    aliases: ['guinea', 'gui', 'gin', 'gn', 'غينيا'],
  },
  {
    canonical: 'Japan',
    nameAr: 'اليابان',
    code: 'JPN',
    flag: '🇯🇵',
    federation: 'afc',
    aliases: ['japan', 'jpn', 'jp', 'اليابان'],
  },
  {
    canonical: 'South Korea',
    nameAr: 'كوريا الجنوبية',
    code: 'KOR',
    flag: '🇰🇷',
    federation: 'afc',
    aliases: ['south korea', 'korea republic', 'kor', 'kr', 'كوريا الجنوبية'],
  },
  {
    canonical: 'Australia',
    nameAr: 'أستراليا',
    code: 'AUS',
    flag: '🇦🇺',
    federation: 'afc',
    aliases: ['australia', 'aus', 'au', 'استراليا', 'أستراليا'],
  },
  {
    canonical: 'Iran',
    nameAr: 'إيران',
    code: 'IRN',
    flag: '🇮🇷',
    federation: 'afc',
    aliases: ['iran', 'irn', 'ir', 'ايران', 'إيران'],
  },
  {
    canonical: 'China',
    nameAr: 'الصين',
    code: 'CHN',
    flag: '🇨🇳',
    federation: 'afc',
    aliases: ['china', 'chn', 'cn', 'الصين'],
  },
  {
    canonical: 'India',
    nameAr: 'الهند',
    code: 'IND',
    flag: '🇮🇳',
    federation: 'afc',
    aliases: ['india', 'ind', 'in', 'الهند'],
  },
  {
    canonical: 'New Zealand',
    nameAr: 'نيوزيلندا',
    code: 'NZL',
    flag: '🇳🇿',
    federation: 'ofc',
    aliases: ['new zealand', 'nzl', 'nz', 'نيوزيلندا'],
  },
  {
    canonical: 'Kuwait',
    nameAr: 'الكويت',
    code: 'KUW',
    flag: '🇰🇼',
    federation: 'afc',
    aliases: ['kuwait', 'kuw', 'kw', 'الكويت'],
  },
  {
    canonical: 'Bahrain',
    nameAr: 'البحرين',
    code: 'BHR',
    flag: '🇧🇭',
    federation: 'afc',
    aliases: ['bahrain', 'bhr', 'bh', 'البحرين'],
  },
  {
    canonical: 'Oman',
    nameAr: 'عمان',
    code: 'OMA',
    flag: '🇴🇲',
    federation: 'afc',
    aliases: ['oman', 'oma', 'om', 'عمان', 'سلطنة عمان'],
  },
  {
    canonical: 'Lebanon',
    nameAr: 'لبنان',
    code: 'LBN',
    flag: '🇱🇧',
    federation: 'afc',
    aliases: ['lebanon', 'lbn', 'lb', 'لبنان'],
  },
  {
    canonical: 'Lithuania',
    nameAr: 'ليتوانيا',
    code: 'LTU',
    flag: '🇱🇹',
    federation: 'uefa',
    aliases: ['lithuania', 'ltu', 'lt', 'ليتوانيا'],
  },
  {
    canonical: 'Finland',
    nameAr: 'فنلندا',
    code: 'FIN',
    flag: '🇫🇮',
    federation: 'uefa',
    aliases: ['finland', 'suomi', 'fin', 'fi', 'فنلندا'],
  },
  {
    canonical: 'Bulgaria',
    nameAr: 'بلغاريا',
    code: 'BUL',
    flag: '🇧🇬',
    federation: 'uefa',
    aliases: ['bulgaria', 'bul', 'bgr', 'bg', 'بلغاريا'],
  },
  {
    canonical: 'Georgia',
    nameAr: 'جورجيا',
    code: 'GEO',
    flag: '🇬🇪',
    federation: 'uefa',
    aliases: ['georgia', 'geo', 'ge', 'جورجيا'],
  },
  {
    canonical: 'Belarus',
    nameAr: 'بيلاروسيا',
    code: 'BLR',
    flag: '🇧🇾',
    federation: 'uefa',
    aliases: ['belarus', 'blr', 'by', 'بيلاروسيا', 'روسيا البيضاء'],
  },
  {
    canonical: 'Latvia',
    nameAr: 'لاتفيا',
    code: 'LAT',
    flag: '🇱🇻',
    federation: 'uefa',
    aliases: ['latvia', 'lat', 'lva', 'lv', 'لاتفيا'],
  },
  // --- Additional CAF Nations ---
  {
    canonical: 'Benin',
    nameAr: 'بنين',
    code: 'BEN',
    flag: '🇧🇯',
    federation: 'caf',
    aliases: ['benin', 'bénin', 'ben', 'bj', 'بنين'],
  },
  {
    canonical: 'Botswana',
    nameAr: 'بوتسوانا',
    code: 'BOT',
    flag: '🇧🇼',
    federation: 'caf',
    aliases: ['botswana', 'bot', 'bwa', 'bw', 'بوتسوانا'],
  },
  {
    canonical: 'Burkina Faso',
    nameAr: 'بوركينا فاسو',
    code: 'BFA',
    flag: '🇧🇫',
    federation: 'caf',
    aliases: ['burkina faso', 'bfa', 'bf', 'بوركينا فاسو'],
  },
  {
    canonical: 'Burundi',
    nameAr: 'بوروندي',
    code: 'BDI',
    flag: '🇧🇮',
    federation: 'caf',
    aliases: ['burundi', 'bdi', 'bi', 'بوروندي'],
  },
  {
    canonical: 'Cape Verde',
    nameAr: 'الرأس الأخضر',
    code: 'CPV',
    flag: '🇨🇻',
    federation: 'caf',
    aliases: ['cape verde', 'cabo verde', 'cpv', 'cv', 'الراس الاخضر', 'الرأس الأخضر', 'كاب فيردي'],
  },
  {
    canonical: 'Central African Republic',
    nameAr: 'أفريقيا الوسطى',
    code: 'CTA',
    flag: '🇨🇫',
    federation: 'caf',
    aliases: ['central african republic', 'cta', 'caf', 'cf', 'افريقيا الوسطى', 'أفريقيا الوسطى', 'جمهورية افريقيا الوسطى'],
  },
  {
    canonical: 'Chad',
    nameAr: 'تشاد',
    code: 'CHA',
    flag: '🇹🇩',
    federation: 'caf',
    aliases: ['chad', 'tchad', 'cha', 'tcd', 'td', 'تشاد'],
  },
  {
    canonical: 'Comoros',
    nameAr: 'جزر القمر',
    code: 'COM',
    flag: '🇰🇲',
    federation: 'caf',
    aliases: ['comoros', 'com', 'km', 'جزر القمر'],
  },
  {
    canonical: 'Congo',
    nameAr: 'الكونغو',
    code: 'CGO',
    flag: '🇨🇬',
    federation: 'caf',
    aliases: ['congo', 'republic of the congo', 'cgo', 'cog', 'cg', 'الكونغو'],
  },
  {
    canonical: 'Djibouti',
    nameAr: 'جيبوتي',
    code: 'DJI',
    flag: '🇩🇯',
    federation: 'caf',
    aliases: ['djibouti', 'dji', 'dj', 'جيبوتي'],
  },
  {
    canonical: 'Equatorial Guinea',
    nameAr: 'غينيا الاستوائية',
    code: 'EQG',
    flag: '🇬🇶',
    federation: 'caf',
    aliases: ['equatorial guinea', 'eqg', 'gnq', 'gq', 'غينيا الاستوائية'],
  },
  {
    canonical: 'Eritrea',
    nameAr: 'إريتريا',
    code: 'ERI',
    flag: '🇪🇷',
    federation: 'caf',
    aliases: ['eritrea', 'eri', 'er', 'اريتريا', 'إريتريا'],
  },
  {
    canonical: 'Eswatini',
    nameAr: 'إسواتيني',
    code: 'SWZ',
    flag: '🇸🇿',
    federation: 'caf',
    aliases: ['eswatini', 'swaziland', 'swz', 'sz', 'اسواتيني', 'إسواتيني'],
  },
  {
    canonical: 'Ethiopia',
    nameAr: 'إثيوبيا',
    code: 'ETH',
    flag: '🇪🇹',
    federation: 'caf',
    aliases: ['ethiopia', 'eth', 'et', 'اثيوبيا', 'إثيوبيا'],
  },
  {
    canonical: 'Gabon',
    nameAr: 'الغابون',
    code: 'GAB',
    flag: '🇬🇦',
    federation: 'caf',
    aliases: ['gabon', 'gab', 'ga', 'الغابون', 'غابون'],
  },
  {
    canonical: 'Gambia',
    nameAr: 'غامبيا',
    code: 'GAM',
    flag: '🇬🇲',
    federation: 'caf',
    aliases: ['gambia', 'the gambia', 'gam', 'gmb', 'gm', 'غامبيا'],
  },
  {
    canonical: 'Guinea-Bissau',
    nameAr: 'غينيا بيساو',
    code: 'GNB',
    flag: '🇬🇼',
    federation: 'caf',
    aliases: ['guinea-bissau', 'guinea bissau', 'gnb', 'gw', 'غينيا بيساو'],
  },
  {
    canonical: 'Kenya',
    nameAr: 'كينيا',
    code: 'KEN',
    flag: '🇰🇪',
    federation: 'caf',
    aliases: ['kenya', 'ken', 'ke', 'كينيا'],
  },
  {
    canonical: 'Lesotho',
    nameAr: 'ليسوتو',
    code: 'LES',
    flag: '🇱🇸',
    federation: 'caf',
    aliases: ['lesotho', 'les', 'lso', 'ls', 'ليسوتو'],
  },
  {
    canonical: 'Liberia',
    nameAr: 'ليبيريا',
    code: 'LBR',
    flag: '🇱🇷',
    federation: 'caf',
    aliases: ['liberia', 'lbr', 'lr', 'ليبيريا'],
  },
  {
    canonical: 'Madagascar',
    nameAr: 'مدغشقر',
    code: 'MAD',
    flag: '🇲🇬',
    federation: 'caf',
    aliases: ['madagascar', 'mad', 'mdg', 'mg', 'مدغشقر'],
  },
  {
    canonical: 'Malawi',
    nameAr: 'مالاوي',
    code: 'MWI',
    flag: '🇲🇼',
    federation: 'caf',
    aliases: ['malawi', 'mwi', 'mw', 'مالاوي'],
  },
  {
    canonical: 'Mauritius',
    nameAr: 'موريشيوس',
    code: 'MRI',
    flag: '🇲🇺',
    federation: 'caf',
    aliases: ['mauritius', 'mri', 'mus', 'mu', 'موريشيوس'],
  },
  {
    canonical: 'Mozambique',
    nameAr: 'موزمبيق',
    code: 'MOZ',
    flag: '🇲🇿',
    federation: 'caf',
    aliases: ['mozambique', 'moz', 'mz', 'موزمبيق'],
  },
  {
    canonical: 'Namibia',
    nameAr: 'ناميبيا',
    code: 'NAM',
    flag: '🇳🇦',
    federation: 'caf',
    aliases: ['namibia', 'nam', 'na', 'ناميبيا'],
  },
  {
    canonical: 'Niger',
    nameAr: 'النيجر',
    code: 'NIG',
    flag: '🇳🇪',
    federation: 'caf',
    aliases: ['niger', 'nig', 'ner', 'ne', 'النيجر'],
  },
  {
    canonical: 'Rwanda',
    nameAr: 'رواندا',
    code: 'RWA',
    flag: '🇷🇼',
    federation: 'caf',
    aliases: ['rwanda', 'rwa', 'rw', 'رواندا'],
  },
  {
    canonical: 'Sao Tome and Principe',
    nameAr: 'ساو تومي وبرينسيب',
    code: 'STP',
    flag: '🇸🇹',
    federation: 'caf',
    aliases: ['sao tome and principe', 'sao tome', 'stp', 'st', 'ساو تومي'],
  },
  {
    canonical: 'Seychelles',
    nameAr: 'سيشل',
    code: 'SEY',
    flag: '🇸🇨',
    federation: 'caf',
    aliases: ['seychelles', 'sey', 'syc', 'sc', 'سيشل'],
  },
  {
    canonical: 'Sierra Leone',
    nameAr: 'سيراليون',
    code: 'SLE',
    flag: '🇸🇱',
    federation: 'caf',
    aliases: ['sierra leone', 'sle', 'sl', 'سيراليون'],
  },
  {
    canonical: 'Somalia',
    nameAr: 'الصومال',
    code: 'SOM',
    flag: '🇸🇴',
    federation: 'caf',
    aliases: ['somalia', 'som', 'so', 'الصومال', 'صومال'],
  },
  {
    canonical: 'South Sudan',
    nameAr: 'جنوب السودان',
    code: 'SSD',
    flag: '🇸🇸',
    federation: 'caf',
    aliases: ['south sudan', 'ssd', 'ss', 'جنوب السودان'],
  },
  {
    canonical: 'Togo',
    nameAr: 'توغو',
    code: 'TOG',
    flag: '🇹🇬',
    federation: 'caf',
    aliases: ['togo', 'tog', 'tgo', 'tg', 'توغو'],
  },
  {
    canonical: 'Uganda',
    nameAr: 'أوغندا',
    code: 'UGA',
    flag: '🇺🇬',
    federation: 'caf',
    aliases: ['uganda', 'uga', 'ug', 'اوغندا', 'أوغندا'],
  },
  {
    canonical: 'Zambia',
    nameAr: 'زامبيا',
    code: 'ZAM',
    flag: '🇿🇲',
    federation: 'caf',
    aliases: ['zambia', 'zam', 'zmb', 'zm', 'زامبيا'],
  },
  {
    canonical: 'Zimbabwe',
    nameAr: 'زيمبابوي',
    code: 'ZIM',
    flag: '🇿🇼',
    federation: 'caf',
    aliases: ['zimbabwe', 'zim', 'zwe', 'zw', 'زيمبابوي'],
  },
  // --- Additional AFC Nations ---
  {
    canonical: 'Palestine',
    nameAr: 'فلسطين',
    code: 'PLE',
    flag: '🇵🇸',
    federation: 'afc',
    aliases: ['palestine', 'ple', 'pse', 'ps', 'فلسطين'],
  },
  {
    canonical: 'Syria',
    nameAr: 'سوريا',
    code: 'SYR',
    flag: '🇸🇾',
    federation: 'afc',
    aliases: ['syria', 'syr', 'sy', 'سوريا'],
  },
  {
    canonical: 'Yemen',
    nameAr: 'اليمن',
    code: 'YEM',
    flag: '🇾🇪',
    federation: 'afc',
    aliases: ['yemen', 'yem', 'ye', 'اليمن'],
  },
  {
    canonical: 'Afghanistan',
    nameAr: 'أفغانستان',
    code: 'AFG',
    flag: '🇦🇫',
    federation: 'afc',
    aliases: ['afghanistan', 'afg', 'af', 'افغانستان', 'أفغانستان'],
  },
  {
    canonical: 'Bangladesh',
    nameAr: 'بنغلاديش',
    code: 'BAN',
    flag: '🇧🇩',
    federation: 'afc',
    aliases: ['bangladesh', 'ban', 'bgd', 'bd', 'بنغلاديش'],
  },
  {
    canonical: 'Bhutan',
    nameAr: 'بوتان',
    code: 'BHU',
    flag: '🇧🇹',
    federation: 'afc',
    aliases: ['bhutan', 'bhu', 'btn', 'bt', 'بوتان'],
  },
  {
    canonical: 'Brunei',
    nameAr: 'بروناي',
    code: 'BRU',
    flag: '🇧🇳',
    federation: 'afc',
    aliases: ['brunei', 'brunei darussalam', 'bru', 'brn', 'bn', 'بروناي'],
  },
  {
    canonical: 'Cambodia',
    nameAr: 'كمبوديا',
    code: 'CAM',
    flag: '🇰🇭',
    federation: 'afc',
    aliases: ['cambodia', 'cam', 'khm', 'kh', 'كمبوديا'],
  },
  {
    canonical: 'Chinese Taipei',
    nameAr: 'تايبيه الصينية',
    code: 'TPE',
    flag: '🇹🇼',
    federation: 'afc',
    aliases: ['chinese taipei', 'taiwan', 'tpe', 'tw', 'تايبيه الصينية', 'تايوان'],
  },
  {
    canonical: 'Hong Kong',
    nameAr: 'هونغ كونغ',
    code: 'HKG',
    flag: '🇭🇰',
    federation: 'afc',
    aliases: ['hong kong', 'hkg', 'hk', 'هونغ كونغ'],
  },
  {
    canonical: 'Indonesia',
    nameAr: 'إندونيسيا',
    code: 'IDN',
    flag: '🇮🇩',
    federation: 'afc',
    aliases: ['indonesia', 'idn', 'id', 'اندونيسيا', 'إندونيسيا'],
  },
  {
    canonical: 'Kyrgyzstan',
    nameAr: 'قرغيزستان',
    code: 'KGZ',
    flag: '🇰🇬',
    federation: 'afc',
    aliases: ['kyrgyzstan', 'kyrgyz republic', 'kgz', 'kg', 'قرغيزستان', 'قيرغيزستان'],
  },
  {
    canonical: 'Laos',
    nameAr: 'لاوس',
    code: 'LAO',
    flag: '🇱🇦',
    federation: 'afc',
    aliases: ['laos', 'lao', 'la', 'لاوس'],
  },
  {
    canonical: 'Macau',
    nameAr: 'ماكاو',
    code: 'MAC',
    flag: '🇲🇴',
    federation: 'afc',
    aliases: ['macau', 'macao', 'mac', 'mo', 'ماكاو'],
  },
  {
    canonical: 'Malaysia',
    nameAr: 'ماليزيا',
    code: 'MAS',
    flag: '🇲🇾',
    federation: 'afc',
    aliases: ['malaysia', 'mas', 'mys', 'my', 'ماليزيا'],
  },
  {
    canonical: 'Maldives',
    nameAr: 'المالديف',
    code: 'MDV',
    flag: '🇲🇻',
    federation: 'afc',
    aliases: ['maldives', 'mdv', 'mv', 'المالديف', 'جزر المالديف'],
  },
  {
    canonical: 'Mongolia',
    nameAr: 'منغوليا',
    code: 'MNG',
    flag: '🇲🇳',
    federation: 'afc',
    aliases: ['mongolia', 'mng', 'mn', 'منغوليا'],
  },
  {
    canonical: 'Myanmar',
    nameAr: 'ميانمار',
    code: 'MYA',
    flag: '🇲🇲',
    federation: 'afc',
    aliases: ['myanmar', 'burma', 'mya', 'mmr', 'mm', 'ميانمار'],
  },
  {
    canonical: 'Nepal',
    nameAr: 'نيبال',
    code: 'NEP',
    flag: '🇳🇵',
    federation: 'afc',
    aliases: ['nepal', 'nep', 'npl', 'np', 'نيبال'],
  },
  {
    canonical: 'North Korea',
    nameAr: 'كوريا الشمالية',
    code: 'PRK',
    flag: '🇰🇵',
    federation: 'afc',
    aliases: ['north korea', 'korea dpr', 'dpr korea', 'prk', 'kp', 'كوريا الشمالية'],
  },
  {
    canonical: 'Pakistan',
    nameAr: 'باكستان',
    code: 'PAK',
    flag: '🇵🇰',
    federation: 'afc',
    aliases: ['pakistan', 'pak', 'pk', 'باكستان'],
  },
  {
    canonical: 'Philippines',
    nameAr: 'الفلبين',
    code: 'PHI',
    flag: '🇵🇭',
    federation: 'afc',
    aliases: ['philippines', 'phi', 'phl', 'ph', 'الفلبين', 'فلبين'],
  },
  {
    canonical: 'Singapore',
    nameAr: 'سنغافورة',
    code: 'SGP',
    flag: '🇸🇬',
    federation: 'afc',
    aliases: ['singapore', 'sgp', 'sin', 'sg', 'سنغافورة'],
  },
  {
    canonical: 'Sri Lanka',
    nameAr: 'سريلانكا',
    code: 'SRI',
    flag: '🇱🇰',
    federation: 'afc',
    aliases: ['sri lanka', 'sri', 'lka', 'lk', 'سريلانكا'],
  },
  {
    canonical: 'Tajikistan',
    nameAr: 'طاجيكستان',
    code: 'TJK',
    flag: '🇹🇯',
    federation: 'afc',
    aliases: ['tajikistan', 'tjk', 'tj', 'طاجيكستان'],
  },
  {
    canonical: 'Thailand',
    nameAr: 'تايلاند',
    code: 'THA',
    flag: '🇹🇭',
    federation: 'afc',
    aliases: ['thailand', 'tha', 'th', 'تايلاند'],
  },
  {
    canonical: 'Timor-Leste',
    nameAr: 'تيمور الشرقية',
    code: 'TLS',
    flag: '🇹🇱',
    federation: 'afc',
    aliases: ['timor-leste', 'east timor', 'tls', 'tl', 'تيمور الشرقية'],
  },
  {
    canonical: 'Turkmenistan',
    nameAr: 'تركمانستان',
    code: 'TKM',
    flag: '🇹🇲',
    federation: 'afc',
    aliases: ['turkmenistan', 'tkm', 'tm', 'تركمانستان'],
  },
  {
    canonical: 'Uzbekistan',
    nameAr: 'أوزبكستان',
    code: 'UZB',
    flag: '🇺🇿',
    federation: 'afc',
    aliases: ['uzbekistan', 'uzb', 'uz', 'اوزبكستان', 'أوزبكستان'],
  },
  {
    canonical: 'Vietnam',
    nameAr: 'فيتنام',
    code: 'VIE',
    flag: '🇻🇳',
    federation: 'afc',
    aliases: ['vietnam', 'viet nam', 'vie', 'vnm', 'vn', 'فيتنام'],
  },
  // --- Additional UEFA Nations ---
  {
    canonical: 'Albania',
    nameAr: 'ألبانيا',
    code: 'ALB',
    flag: '🇦🇱',
    federation: 'uefa',
    aliases: ['albania', 'alb', 'al', 'البانيا', 'ألبانيا'],
  },
  {
    canonical: 'Andorra',
    nameAr: 'أندورا',
    code: 'AND',
    flag: '🇦🇩',
    federation: 'uefa',
    aliases: ['andorra', 'and', 'ad', 'اندورا', 'أندورا'],
  },
  {
    canonical: 'Armenia',
    nameAr: 'أرمينيا',
    code: 'ARM',
    flag: '🇦🇲',
    federation: 'uefa',
    aliases: ['armenia', 'arm', 'am', 'ارمينيا', 'أرمينيا'],
  },
  {
    canonical: 'Bosnia and Herzegovina',
    nameAr: 'البوسنة والهرسك',
    code: 'BIH',
    flag: '🇧🇦',
    federation: 'uefa',
    aliases: ['bosnia and herzegovina', 'bosnia', 'bih', 'ba', 'البوسنة والهرسك', 'البوسنة'],
  },
  {
    canonical: 'Estonia',
    nameAr: 'إستونيا',
    code: 'EST',
    flag: '🇪🇪',
    federation: 'uefa',
    aliases: ['estonia', 'est', 'ee', 'استونيا', 'إستونيا'],
  },
  {
    canonical: 'Faroe Islands',
    nameAr: 'جزر فارو',
    code: 'FRO',
    flag: '🇫🇴',
    federation: 'uefa',
    aliases: ['faroe islands', 'fro', 'fo', 'جزر فارو'],
  },
  {
    canonical: 'Gibraltar',
    nameAr: 'جبل طارق',
    code: 'GIB',
    flag: '🇬🇮',
    federation: 'uefa',
    aliases: ['gibraltar', 'gib', 'gi', 'جبل طارق'],
  },
  {
    canonical: 'Iceland',
    nameAr: 'آيسلندا',
    code: 'ISL',
    flag: '🇮🇸',
    federation: 'uefa',
    aliases: ['iceland', 'isl', 'is', 'ايسلندا', 'آيسلندا'],
  },
  {
    canonical: 'Kosovo',
    nameAr: 'كوسوفو',
    code: 'KVX',
    flag: '🇽🇰',
    federation: 'uefa',
    aliases: ['kosovo', 'kvx', 'kos', 'xk', 'كوسوفو'],
  },
  {
    canonical: 'Liechtenstein',
    nameAr: 'ليختنشتاين',
    code: 'LIE',
    flag: '🇱🇮',
    federation: 'uefa',
    aliases: ['liechtenstein', 'lie', 'li', 'ليختنشتاين'],
  },
  {
    canonical: 'Luxembourg',
    nameAr: 'لوكسمبورغ',
    code: 'LUX',
    flag: '🇱🇺',
    federation: 'uefa',
    aliases: ['luxembourg', 'lux', 'lu', 'لوكسمبورغ'],
  },
  {
    canonical: 'Malta',
    nameAr: 'مالطا',
    code: 'MLT',
    flag: '🇲🇹',
    federation: 'uefa',
    aliases: ['malta', 'mlt', 'mt', 'مالطا'],
  },
  {
    canonical: 'Moldova',
    nameAr: 'مولدوفا',
    code: 'MDA',
    flag: '🇲🇩',
    federation: 'uefa',
    aliases: ['moldova', 'mda', 'md', 'مولدوفا'],
  },
  {
    canonical: 'Montenegro',
    nameAr: 'الجبل الأسود',
    code: 'MNE',
    flag: '🇲🇪',
    federation: 'uefa',
    aliases: ['montenegro', 'mne', 'me', 'الجبل الاسود', 'الجبل الأسود', 'مونتينيغرو'],
  },
  {
    canonical: 'North Macedonia',
    nameAr: 'مقدونيا الشمالية',
    code: 'MKD',
    flag: '🇲🇰',
    federation: 'uefa',
    aliases: ['north macedonia', 'macedonia', 'mkd', 'mk', 'مقدونيا الشمالية', 'مقدونيا'],
  },
  {
    canonical: 'San Marino',
    nameAr: 'سان مارينو',
    code: 'SMR',
    flag: '🇸🇲',
    federation: 'uefa',
    aliases: ['san marino', 'smr', 'sm', 'سان مارينو'],
  },
  // --- Additional CONCACAF Nations ---
  {
    canonical: 'Aruba',
    nameAr: 'أروبا',
    code: 'ARU',
    flag: '🇦🇼',
    federation: 'concacaf',
    aliases: ['aruba', 'aru', 'abw', 'aw', 'اروبا', 'أروبا'],
  },
  {
    canonical: 'Bahamas',
    nameAr: 'جزر البهاما',
    code: 'BAH',
    flag: '🇧🇸',
    federation: 'concacaf',
    aliases: ['bahamas', 'bah', 'bhs', 'bs', 'البهاما', 'جزر البهاما'],
  },
  {
    canonical: 'Barbados',
    nameAr: 'باربادوس',
    code: 'BRB',
    flag: '🇧🇧',
    federation: 'concacaf',
    aliases: ['barbados', 'brb', 'bb', 'باربادوس'],
  },
  {
    canonical: 'Belize',
    nameAr: 'بليز',
    code: 'BLZ',
    flag: '🇧🇿',
    federation: 'concacaf',
    aliases: ['belize', 'blz', 'bz', 'بليز'],
  },
  {
    canonical: 'Bermuda',
    nameAr: 'برمودا',
    code: 'BER',
    flag: '🇧🇲',
    federation: 'concacaf',
    aliases: ['bermuda', 'ber', 'bmu', 'bm', 'برمودا'],
  },
  {
    canonical: 'Costa Rica',
    nameAr: 'كوستاريكا',
    code: 'CRC',
    flag: '🇨🇷',
    federation: 'concacaf',
    aliases: ['costa rica', 'crc', 'cri', 'cr', 'كوستاريكا'],
  },
  {
    canonical: 'Cuba',
    nameAr: 'كوبا',
    code: 'CUB',
    flag: '🇨🇺',
    federation: 'concacaf',
    aliases: ['cuba', 'cub', 'cu', 'كوبا'],
  },
  {
    canonical: 'Curacao',
    nameAr: 'كوراساو',
    code: 'CUW',
    flag: '🇨🇼',
    federation: 'concacaf',
    aliases: ['curacao', 'curaçao', 'cuw', 'cw', 'كوراساو'],
  },
  {
    canonical: 'Dominica',
    nameAr: 'دومينيكا',
    code: 'DMA',
    flag: '🇩🇲',
    federation: 'concacaf',
    aliases: ['dominica', 'dma', 'dm', 'دومينيكا'],
  },
  {
    canonical: 'Dominican Republic',
    nameAr: 'جمهورية الدومينيكان',
    code: 'DOM',
    flag: '🇩🇴',
    federation: 'concacaf',
    aliases: ['dominican republic', 'dom', 'do', 'الدومينيكان', 'جمهورية الدومينيكان'],
  },
  {
    canonical: 'El Salvador',
    nameAr: 'السلفادور',
    code: 'SLV',
    flag: '🇸🇻',
    federation: 'concacaf',
    aliases: ['el salvador', 'slv', 'sv', 'السلفادور'],
  },
  {
    canonical: 'Grenada',
    nameAr: 'غرينادا',
    code: 'GRN',
    flag: '🇬🇩',
    federation: 'concacaf',
    aliases: ['grenada', 'grn', 'grd', 'gd', 'غرينادا'],
  },
  {
    canonical: 'Guatemala',
    nameAr: 'غواتيمالا',
    code: 'GUA',
    flag: '🇬🇹',
    federation: 'concacaf',
    aliases: ['guatemala', 'gua', 'gtm', 'gt', 'غواتيمالا'],
  },
  {
    canonical: 'Guyana',
    nameAr: 'غيانا',
    code: 'GUY',
    flag: '🇬🇾',
    federation: 'concacaf',
    aliases: ['guyana', 'guy', 'gy', 'غيانا'],
  },
  {
    canonical: 'Haiti',
    nameAr: 'هايتي',
    code: 'HAI',
    flag: '🇭🇹',
    federation: 'concacaf',
    aliases: ['haiti', 'haïti', 'hai', 'hti', 'ht', 'هايتي'],
  },
  {
    canonical: 'Honduras',
    nameAr: 'هندوراس',
    code: 'HON',
    flag: '🇭🇳',
    federation: 'concacaf',
    aliases: ['honduras', 'hon', 'hnd', 'hn', 'هندوراس'],
  },
  {
    canonical: 'Jamaica',
    nameAr: 'جامايكا',
    code: 'JAM',
    flag: '🇯🇲',
    federation: 'concacaf',
    aliases: ['jamaica', 'jam', 'jm', 'جامايكا'],
  },
  {
    canonical: 'Nicaragua',
    nameAr: 'نيكاراغوا',
    code: 'NCA',
    flag: '🇳🇮',
    federation: 'concacaf',
    aliases: ['nicaragua', 'nca', 'nic', 'ni', 'نيكاراغوا'],
  },
  {
    canonical: 'Panama',
    nameAr: 'بنما',
    code: 'PAN',
    flag: '🇵🇦',
    federation: 'concacaf',
    aliases: ['panama', 'pan', 'pa', 'بنما'],
  },
  {
    canonical: 'Puerto Rico',
    nameAr: 'بورتوريكو',
    code: 'PUR',
    flag: '🇵🇷',
    federation: 'concacaf',
    aliases: ['puerto rico', 'pur', 'pri', 'pr', 'بورتوريكو'],
  },
  {
    canonical: 'Saint Kitts and Nevis',
    nameAr: 'سانت كيتس ونيفيس',
    code: 'SKN',
    flag: '🇰🇳',
    federation: 'concacaf',
    aliases: ['saint kitts and nevis', 'st kitts', 'skn', 'kn', 'سانت كيتس'],
  },
  {
    canonical: 'Saint Lucia',
    nameAr: 'سانت لوسيا',
    code: 'LCA',
    flag: '🇱🇨',
    federation: 'concacaf',
    aliases: ['saint lucia', 'st lucia', 'lca', 'lc', 'سانت لوسيا'],
  },
  {
    canonical: 'Suriname',
    nameAr: 'سورينام',
    code: 'SUR',
    flag: '🇸🇷',
    federation: 'concacaf',
    aliases: ['suriname', 'sur', 'sr', 'سورينام'],
  },
  {
    canonical: 'Trinidad and Tobago',
    nameAr: 'ترينيداد وتوباغو',
    code: 'TRI',
    flag: '🇹🇹',
    federation: 'concacaf',
    aliases: ['trinidad and tobago', 'trinidad', 'tri', 'tto', 'tt', 'ترينيداد وتوباغو'],
  },
  // --- Additional OFC Nations ---
  {
    canonical: 'Fiji',
    nameAr: 'فيجي',
    code: 'FIJ',
    flag: '🇫🇯',
    federation: 'ofc',
    aliases: ['fiji', 'fij', 'fji', 'fj', 'فيجي'],
  },
  {
    canonical: 'New Caledonia',
    nameAr: 'كاليدونيا الجديدة',
    code: 'NCL',
    flag: '🇳🇨',
    federation: 'ofc',
    aliases: ['new caledonia', 'ncl', 'nc', 'كاليدونيا الجديدة'],
  },
  {
    canonical: 'Papua New Guinea',
    nameAr: 'بابوا غينيا الجديدة',
    code: 'PNG',
    flag: '🇵🇬',
    federation: 'ofc',
    aliases: ['papua new guinea', 'png', 'pg', 'بابوا غينيا الجديدة'],
  },
  {
    canonical: 'Samoa',
    nameAr: 'ساموا',
    code: 'SAM',
    flag: '🇼🇸',
    federation: 'ofc',
    aliases: ['samoa', 'sam', 'wsm', 'ws', 'ساموا'],
  },
  {
    canonical: 'Solomon Islands',
    nameAr: 'جزر سليمان',
    code: 'SOL',
    flag: '🇸🇧',
    federation: 'ofc',
    aliases: ['solomon islands', 'sol', 'slb', 'sb', 'جزر سليمان'],
  },
  {
    canonical: 'Tahiti',
    nameAr: 'تاهيتي',
    code: 'TAH',
    flag: '🇵🇫',
    federation: 'ofc',
    aliases: ['tahiti', 'french polynesia', 'tah', 'pf', 'تاهيتي'],
  },
  {
    canonical: 'Tonga',
    nameAr: 'تونغا',
    code: 'TGA',
    flag: '🇹🇴',
    federation: 'ofc',
    aliases: ['tonga', 'tga', 'ton', 'to', 'تونغا'],
  },
  {
    canonical: 'Vanuatu',
    nameAr: 'فانواتو',
    code: 'VAN',
    flag: '🇻🇺',
    federation: 'ofc',
    aliases: ['vanuatu', 'van', 'vut', 'vu', 'فانواتو'],
  },
];

function normText(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXACT_ALIAS_MAP = new Map<string, CountryMeta>();
const PHRASE_ALIAS_MAP = new Map<string, CountryMeta>();
for (const entry of COUNTRY_CATALOG) {
  EXACT_ALIAS_MAP.set(normText(entry.canonical), entry);
  EXACT_ALIAS_MAP.set(normText(entry.nameAr), entry);
  EXACT_ALIAS_MAP.set(normText(entry.code), entry);
  for (const al of entry.aliases) {
    EXACT_ALIAS_MAP.set(normText(al), entry);
  }
  for (const candidate of [entry.canonical, entry.nameAr, ...entry.aliases]) {
    const nc = normText(candidate);
    if (nc.length >= 4) {
      PHRASE_ALIAS_MAP.set(nc, entry);
    }
  }
}

const COUNTRY_META_CACHE = new Map<string, CountryMeta | null>();

export function isContinentalAreaName(raw?: string): boolean {
  const n = normText(raw || '');
  return !n || CONTINENTAL_WORDS.has(n);
}

export function resolveCountryMeta(raw?: string | null): CountryMeta | null {
  if (!raw) return null;
  const cachedExactRaw = COUNTRY_META_CACHE.get(raw);
  if (cachedExactRaw !== undefined) return cachedExactRaw;

  const n = normText(raw);
  if (!n || CONTINENTAL_WORDS.has(n)) {
    if (COUNTRY_META_CACHE.size < 4000) COUNTRY_META_CACHE.set(raw, null);
    return null;
  }

  const exact = EXACT_ALIAS_MAP.get(n);
  if (exact) {
    if (COUNTRY_META_CACHE.size < 4000) COUNTRY_META_CACHE.set(raw, exact);
    return exact;
  }

  // O(words) 3/2/1-gram hash lookup instead of scanning 200+ countries linearly
  const words = n.split(' ').filter(Boolean);
  for (let len = Math.min(4, words.length); len >= 1; len--) {
    for (let i = 0; i <= words.length - len; i++) {
      const phrase = len === 1 ? words[i] : words.slice(i, i + len).join(' ');
      if (phrase.length < 4) continue;
      const hit = PHRASE_ALIAS_MAP.get(phrase);
      if (hit) {
        if (COUNTRY_META_CACHE.size < 4000) COUNTRY_META_CACHE.set(raw, hit);
        return hit;
      }
    }
  }

  if (COUNTRY_META_CACHE.size < 4000) COUNTRY_META_CACHE.set(raw, null);
  return null;
}

export function isPlaceholderTeamEntity(
  nameArOrEntity?: string | { nameAr?: string; nameLatin?: string } | null,
  nameLatin?: string
): boolean {
  const candidates = (
    nameArOrEntity && typeof nameArOrEntity === 'object'
      ? [nameArOrEntity.nameAr, nameArOrEntity.nameLatin]
      : [nameArOrEntity, nameLatin]
  ).filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  if (candidates.length === 0) return false;
  for (const c of candidates) {
    const clean = normText(c);
    if (
      clean === 'tbd' ||
      clean === 'tba' ||
      clean === 'غير محدد' ||
      clean === 'يحدد لاحقا' ||
      /^winner\b/.test(clean) ||
      /^loser\b/.test(clean) ||
      /^الفائز\s/.test(clean) ||
      /^الخاسر\s/.test(clean) ||
      /^group\s+[a-z0-9]+\s*(1st|2nd|3rd|winner|runner)/.test(clean)
    ) {
      return true;
    }
  }
  return false;
}

const COMP_KEY_COUNTRY_PREFIXES: Array<[string, string]> = [
  ['soccer_epl', 'England'],
  ['soccer_efl', 'England'],
  ['soccer_england', 'England'],
  ['soccer_fa_cup', 'England'],
  ['soccer_spain', 'Spain'],
  ['soccer_italy', 'Italy'],
  ['soccer_germany', 'Germany'],
  ['soccer_france', 'France'],
  ['soccer_portugal', 'Portugal'],
  ['soccer_netherlands', 'Netherlands'],
  ['soccer_brazil', 'Brazil'],
  ['soccer_argentina', 'Argentina'],
  ['soccer_turkey', 'Turkey'],
  ['soccer_belgium', 'Belgium'],
  ['soccer_spl', 'Scotland'],
  ['soccer_scotland', 'Scotland'],
  ['soccer_saudi', 'Saudi Arabia'],
  ['soccer_egypt', 'Egypt'],
  ['soccer_morocco', 'Morocco'],
  ['soccer_tunisia', 'Tunisia'],
  ['soccer_algeria', 'Algeria'],
  ['soccer_usa', 'United States'],
  ['soccer_mexico', 'Mexico'],
  ['soccer_japan', 'Japan'],
  ['soccer_korea', 'South Korea'],
  ['soccer_china', 'China'],
  ['soccer_australia', 'Australia'],
  ['soccer_greece', 'Greece'],
  ['soccer_switzerland', 'Switzerland'],
  ['soccer_austria', 'Austria'],
  ['soccer_denmark', 'Denmark'],
  ['soccer_sweden', 'Sweden'],
  ['soccer_norway', 'Norway'],
  ['soccer_finland', 'Finland'],
  ['soccer_poland', 'Poland'],
  ['soccer_chile', 'Chile'],
  ['soccer_colombia', 'Colombia'],
  ['soccer_russia', 'Russia'],
  ['soccer_ukraine', 'Ukraine'],
  ['soccer_croatia', 'Croatia'],
  ['soccer_romania', 'Romania'],
  ['soccer_ireland', 'Ireland'],
  ['soccer_league_of_ireland', 'Ireland'],
  ['basketball_nba', 'United States'],
  ['basketball_wnba', 'United States'],
  ['basketball_ncaab', 'United States'],
  ['basketball_wncaab', 'United States'],
  ['basketball_nbl', 'Australia'],
  ['basketball_spain', 'Spain'],
  ['basketball_turkey', 'Turkey'],
  ['basketball_france', 'France'],
  ['basketball_italy', 'Italy'],
  ['basketball_greece', 'Greece'],
  ['basketball_germany', 'Germany'],
  ['basketball_lithuania', 'Lithuania'],
  ['basketball_china', 'China'],
  ['handball_germany', 'Germany'],
  ['handball_france', 'France'],
  ['handball_spain', 'Spain'],
  ['handball_denmark', 'Denmark'],
  ['handball_poland', 'Poland'],
  ['handball_norway', 'Norway'],
  ['handball_sweden', 'Sweden'],
  ['volleyball_italy', 'Italy'],
  ['volleyball_poland', 'Poland'],
  ['volleyball_turkey', 'Turkey'],
  ['volleyball_brazil', 'Brazil'],
  ['volleyball_france', 'France'],
  ['icehockey_nhl', 'United States'],
  ['icehockey_ahl', 'United States'],
  ['icehockey_liiga', 'Finland'],
  ['icehockey_mestis', 'Finland'],
  ['icehockey_sweden', 'Sweden'],
  ['icehockey_shl', 'Sweden'],
  ['icehockey_allsvenskan', 'Sweden'],
  ['rugbyleague_nrl', 'Australia'],
  ['americanfootball_nfl', 'United States'],
  ['americanfootball_ncaaf', 'United States'],
  ['americanfootball_cfl', 'Canada'],
  ['baseball_mlb', 'United States'],
  ['baseball_ncaa', 'United States'],
  ['baseball_npb', 'Japan'],
  ['baseball_kbo', 'South Korea'],
  ['aussierules_afl', 'Australia'],
];

export function resolveCountryFromCompetitionKeyOrTitle(
  keyOrId?: string | null,
  title?: string | null
): CountryMeta | null {
  const cleanKey = (keyOrId || '')
    .trim()
    .toLowerCase()
    .replace(/^odds-/, '');
  for (const [prefix, canonical] of COMP_KEY_COUNTRY_PREFIXES) {
    if (cleanKey.startsWith(prefix)) {
      return resolveCountryMeta(canonical);
    }
  }
  const titleStr = (title || '').trim();
  if (!titleStr) return null;
  if (/\b(uefa|fifa|caf|afc|conmebol|concacaf|ofc|euroleague|eurocup|six nations|world cup|champions league|europa league|conference league|libertadores|sudamericana|copa america)\b/i.test(titleStr)) {
    return null;
  }
  const parts = titleStr.split(/[-–—/|,()]+/).map((p) => p.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const m = resolveCountryMeta(parts[i]);
    if (m) return m;
  }
  return resolveCountryMeta(titleStr);
}

export const DOMESTIC_COMP_COUNTRY_BY_CODE: Record<string, string> = {
  PL: 'England',
  ELC: 'England',
  EL1: 'England',
  EL2: 'England',
  FAC: 'England',
  PD: 'Spain',
  SD: 'Spain',
  CDR: 'Spain',
  BL1: 'Germany',
  BL2: 'Germany',
  DFB: 'Germany',
  SA: 'Italy',
  SB: 'Italy',
  CIT: 'Italy',
  FL1: 'France',
  FL2: 'France',
  PPL: 'Portugal',
  DED: 'Netherlands',
  BSA: 'Brazil',
  BSB: 'Brazil',
};

const COMP_FEDERATION_BY_CODE: Record<string, FootballFederation> = {
  CL: 'uefa',
  EL: 'uefa',
  UECL: 'uefa',
  EC: 'uefa',
  PL: 'uefa',
  ELC: 'uefa',
  PD: 'uefa',
  BL1: 'uefa',
  SA: 'uefa',
  FL1: 'uefa',
  PPL: 'uefa',
  DED: 'uefa',
  CLI: 'conmebol',
  CSA: 'conmebol',
  BSA: 'conmebol',
  CA: 'conmebol',
  'CAF-CL': 'caf',
  'CAF-CC': 'caf',
  AFCON: 'caf',
};

// Club name -> country keyed by federation (or 'any' only when globally unique)
const CONMEBOL_CLUB_COUNTRIES: Array<[string, string]> = [
  ['liverpool', 'Uruguay'],
  ['penarol', 'Uruguay'],
  ['defensor', 'Uruguay'],
  ['danubio', 'Uruguay'],
  ['cerro largo', 'Uruguay'],
  ['boston river', 'Uruguay'],
  ['wanderers', 'Uruguay'],
  ['nacional asuncion', 'Paraguay'],
  ['club nacional', 'Uruguay'],
  ['atletico nacional', 'Colombia'],
  ['independiente medellin', 'Colombia'],
  ['millonarios', 'Colombia'],
  ['america de cali', 'Colombia'],
  ['deportivo cali', 'Colombia'],
  ['junior', 'Colombia'],
  ['santa fe', 'Colombia'],
  ['deportes tolima', 'Colombia'],
  ['atletico bucaramanga', 'Colombia'],
  ['independiente del valle', 'Ecuador'],
  ['barcelona sc', 'Ecuador'],
  ['barcelona guayaquil', 'Ecuador'],
  ['ldu quito', 'Ecuador'],
  ['emelec', 'Ecuador'],
  ['el nacional', 'Ecuador'],
  ['flamengo', 'Brazil'],
  ['palmeiras', 'Brazil'],
  ['botafogo', 'Brazil'],
  ['atletico mineiro', 'Brazil'],
  ['sao paulo', 'Brazil'],
  ['internacional', 'Brazil'],
  ['gremio', 'Brazil'],
  ['fluminense', 'Brazil'],
  ['corinthians', 'Brazil'],
  ['cruzeiro', 'Brazil'],
  ['fortaleza', 'Brazil'],
  ['bahia', 'Brazil'],
  ['athletico paranaense', 'Brazil'],
  ['vasco da gama', 'Brazil'],
  ['santos', 'Brazil'],
  ['bragantino', 'Brazil'],
  ['river plate', 'Argentina'],
  ['boca juniors', 'Argentina'],
  ['racing club', 'Argentina'],
  ['estudiantes', 'Argentina'],
  ['san lorenzo', 'Argentina'],
  ['rosario central', 'Argentina'],
  ['talleres', 'Argentina'],
  ['velez sarsfield', 'Argentina'],
  ['argentinos juniors', 'Argentina'],
  ['lanus', 'Argentina'],
  ['huracan', 'Argentina'],
  ['godoy cruz', 'Argentina'],
  ['belgrano', 'Argentina'],
  ['central cordoba', 'Argentina'],
  ['arsenal sarandi', 'Argentina'],
  ['colo colo', 'Chile'],
  ['universidad de chile', 'Chile'],
  ['universidad catolica', 'Chile'],
  ['huachipato', 'Chile'],
  ['cobresal', 'Chile'],
  ['palestino', 'Chile'],
  ['everton vina', 'Chile'],
  ['olimpia', 'Paraguay'],
  ['cerro porteno', 'Paraguay'],
  ['libertad', 'Paraguay'],
  ['guarani', 'Paraguay'],
  ['sportivo trinidense', 'Paraguay'],
  ['alianza lima', 'Peru'],
  ['universitario', 'Peru'],
  ['sporting cristal', 'Peru'],
  ['melgar', 'Peru'],
  ['bolivar', 'Bolivia'],
  ['the strongest', 'Bolivia'],
  ['san antonio bulo', 'Bolivia'],
  ['caracas', 'Venezuela'],
  ['deportivo tachira', 'Venezuela'],
  ['carabobo', 'Venezuela'],
  ['monagas', 'Venezuela'],
];

const UEFA_CLUB_COUNTRIES: Array<[string, string]> = [
  ['liverpool', 'England'],
  ['arsenal', 'England'],
  ['manchester city', 'England'],
  ['manchester united', 'England'],
  ['chelsea', 'England'],
  ['tottenham', 'England'],
  ['aston villa', 'England'],
  ['newcastle', 'England'],
  ['west ham', 'England'],
  ['brighton', 'England'],
  ['everton', 'England'],
  ['wolverhampton', 'England'],
  ['nottingham forest', 'England'],
  ['crystal palace', 'England'],
  ['fulham', 'England'],
  ['brentford', 'England'],
  ['bournemouth', 'England'],
  ['ipswich', 'England'],
  ['leicester', 'England'],
  ['southampton', 'England'],
  ['leeds', 'England'],
  ['celtic', 'Scotland'],
  ['rangers', 'Scotland'],
  ['real madrid', 'Spain'],
  ['barcelona', 'Spain'],
  ['atletico madrid', 'Spain'],
  ['atletico de madrid', 'Spain'],
  ['athletic club', 'Spain'],
  ['athletic bilbao', 'Spain'],
  ['girona', 'Spain'],
  ['real sociedad', 'Spain'],
  ['villarreal', 'Spain'],
  ['real betis', 'Spain'],
  ['sevilla', 'Spain'],
  ['valencia', 'Spain'],
  ['bayern', 'Germany'],
  ['borussia dortmund', 'Germany'],
  ['bayer', 'Germany'],
  ['rb leipzig', 'Germany'],
  ['stuttgart', 'Germany'],
  ['eintracht frankfurt', 'Germany'],
  ['inter', 'Italy'],
  ['internazionale', 'Italy'],
  ['milan', 'Italy'],
  ['juventus', 'Italy'],
  ['atalanta', 'Italy'],
  ['bologna', 'Italy'],
  ['napoli', 'Italy'],
  ['roma', 'Italy'],
  ['lazio', 'Italy'],
  ['fiorentina', 'Italy'],
  ['paris saint germain', 'France'],
  ['paris saint-germain', 'France'],
  ['monaco', 'France'],
  ['brest', 'France'],
  ['lille', 'France'],
  ['lyon', 'France'],
  ['marseille', 'France'],
  ['nice', 'France'],
  ['lens', 'France'],
  ['benfica', 'Portugal'],
  ['sporting cp', 'Portugal'],
  ['sporting clube', 'Portugal'],
  ['porto', 'Portugal'],
  ['braga', 'Portugal'],
  ['psv', 'Netherlands'],
  ['feyenoord', 'Netherlands'],
  ['ajax', 'Netherlands'],
  ['az alkmaar', 'Netherlands'],
  ['twente', 'Netherlands'],
  ['club brugge', 'Belgium'],
  ['anderlecht', 'Belgium'],
  ['union saint-gilloise', 'Belgium'],
  ['galatasaray', 'Turkey'],
  ['fenerbahce', 'Turkey'],
  ['besiktas', 'Turkey'],
  ['salzburg', 'Austria'],
  ['sturm graz', 'Austria'],
  ['young boys', 'Switzerland'],
  ['basel', 'Switzerland'],
  ['sparta praha', 'Czechia'],
  ['sparta prague', 'Czechia'],
  ['slavia praha', 'Czechia'],
  ['slavia prague', 'Czechia'],
  ['dinamo zagreb', 'Croatia'],
  ['crvena zvezda', 'Serbia'],
  ['red star', 'Serbia'],
  ['shakhtar', 'Ukraine'],
  ['dynamo kyiv', 'Ukraine'],
  ['olympiacos', 'Greece'],
  ['paok', 'Greece'],
  ['panathinaikos', 'Greece'],
  ['copenhagen', 'Denmark'],
  ['midtjylland', 'Denmark'],
  ['bodo', 'Norway'],
  ['bodø', 'Norway'],
  ['malmo', 'Sweden'],
  ['ferencvaros', 'Hungary'],
  ['slovan bratislava', 'Slovakia'],
  ['qarabag', 'Azerbaijan'],
];

const CAF_CLUB_COUNTRIES: Array<[string, string]> = [
  ['mc alger', 'Algeria'],
  ['cr belouizdad', 'Algeria'],
  ['usm alger', 'Algeria'],
  ['js kabylie', 'Algeria'],
  ['cs constantine', 'Algeria'],
  ['es setif', 'Algeria'],
  ['paradou', 'Algeria'],
  ['js saoura', 'Algeria'],
  ['aso chlef', 'Algeria'],
  ['mc oran', 'Algeria'],
  ['al ahly', 'Egypt'],
  ['zamalek', 'Egypt'],
  ['pyramids', 'Egypt'],
  ['wydad', 'Morocco'],
  ['raja', 'Morocco'],
  ['as far', 'Morocco'],
  ['berkane', 'Morocco'],
  ['esperance', 'Tunisia'],
  ['etoile du sahel', 'Tunisia'],
  ['club africain', 'Tunisia'],
  ['cs sfaxien', 'Tunisia'],
  ['us monastir', 'Tunisia'],
  ['mamelodi sundowns', 'South Africa'],
  ['orlando pirates', 'South Africa'],
  ['kaizer chiefs', 'South Africa'],
  ['tp mazembe', 'DR Congo'],
  ['as vita', 'DR Congo'],
  ['simba', 'Tanzania'],
  ['young africans', 'Tanzania'],
  ['petro de luanda', 'Angola'],
  ['al hilal omdurman', 'Sudan'],
  ['asec mimosas', 'Ivory Coast'],
  ['horoya', 'Guinea'],
  ['stade malien', 'Mali'],
];

export function inferClubCountryFromFederationAndName(
  nameLatinOrAr: string,
  federation?: FootballFederation | null,
  compCode?: string
): CountryMeta | null {
  const cleanCode = (compCode || '').trim().toUpperCase();
  if (cleanCode && DOMESTIC_COMP_COUNTRY_BY_CODE[cleanCode]) {
    return resolveCountryMeta(DOMESTIC_COMP_COUNTRY_BY_CODE[cleanCode]);
  }

  const hay = normText(nameLatinOrAr);
  if (!hay) return null;

  const lookupList = (list: Array<[string, string]>): CountryMeta | null => {
    for (const [needle, countryName] of list) {
      if (hay === needle || hay.includes(needle)) {
        return resolveCountryMeta(countryName);
      }
    }
    return null;
  };

  if (federation === 'conmebol') {
    return lookupList(CONMEBOL_CLUB_COUNTRIES);
  }
  if (federation === 'uefa') {
    return lookupList(UEFA_CLUB_COUNTRIES);
  }
  if (federation === 'caf') {
    return lookupList(CAF_CLUB_COUNTRIES);
  }

  return null;
}

const CATEGORY_INFER_CACHE = new WeakMap<
  CategoryNode[],
  {
    len: number;
    byId: Map<string, CategoryNode>;
    infoById: Map<string, { country: CountryMeta | null; federation: FootballFederation | null; isDomestic: boolean }>;
  }
>();

function getCategoryInferCache(categories: CategoryNode[]) {
  const existing = CATEGORY_INFER_CACHE.get(categories);
  if (existing && existing.len === categories.length) {
    return existing;
  }
  const byId = new Map<string, CategoryNode>();
  for (const c of categories) byId.set(c.id, c);
  const entry = {
    len: categories.length,
    byId,
    infoById: new Map<
      string,
      { country: CountryMeta | null; federation: FootballFederation | null; isDomestic: boolean }
    >(),
  };
  CATEGORY_INFER_CACHE.set(categories, entry);
  return entry;
}

export function inferNodeCountryAndFederation(
  nodeId: string,
  categories: CategoryNode[] = []
): { country: CountryMeta | null; federation: FootballFederation | null; isDomestic: boolean } {
  const cleanId = (nodeId || '').trim();
  const lowId = cleanId.toLowerCase();

  // Direct fd-<code> check
  const fdMatch = lowId.match(/^fd-([a-z0-9-]+)$/);
  if (fdMatch) {
    const code = fdMatch[1].toUpperCase();
    const domCountry = DOMESTIC_COMP_COUNTRY_BY_CODE[code];
    if (domCountry) {
      const meta = resolveCountryMeta(domCountry);
      return { country: meta, federation: meta?.federation || 'uefa', isDomestic: true };
    }
    if (COMP_FEDERATION_BY_CODE[code]) {
      return { country: null, federation: COMP_FEDERATION_BY_CODE[code], isDomestic: false };
    }
  }

  // Known Algerian internal node prefixes
  if (/^(fb-dz-|fb-men|fb-women|fb-youth|bb-|hb-|vb-|ft-)/.test(lowId)) {
    const dz = resolveCountryMeta('Algeria');
    return { country: dz, federation: 'caf', isDomestic: true };
  }

  const cache = getCategoryInferCache(categories);
  const cachedInfo = cache.infoById.get(cleanId);
  if (cachedInfo) return cachedInfo;

  // Walk category ancestors if available
  const byId = cache.byId;
  let curr = byId.get(cleanId);
  const seen = new Set<string>();
  let inferredFed: FootballFederation | null = null;
  let inferredCountry: CountryMeta | null = null;
  let isContinental = false;

  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    const code = (curr.externalIds?.['football-data-code'] || '').toUpperCase();
    if (code && DOMESTIC_COMP_COUNTRY_BY_CODE[code]) {
      const meta = resolveCountryMeta(DOMESTIC_COMP_COUNTRY_BY_CODE[code]);
      if (meta) {
        const res = { country: meta, federation: meta.federation, isDomestic: true };
        cache.infoById.set(cleanId, res);
        return res;
      }
    }
    if (code && COMP_FEDERATION_BY_CODE[code]) {
      inferredFed = inferredFed || COMP_FEDERATION_BY_CODE[code];
    }

    if (
      curr.id === 'fb-continental-clubs' ||
      curr.id === 'fb-international-national' ||
      curr.id.includes('continental') ||
      curr.id.includes('international') ||
      curr.id.includes('qualifiers') ||
      curr.competitionScope === 'national'
    ) {
      isContinental = true;
    }

    const fedRaw = (curr.federation || curr.continent || '').toLowerCase();
    if (!inferredFed) {
      if (fedRaw.includes('concacaf') || fedRaw.includes('north')) inferredFed = 'concacaf';
      else if (fedRaw.includes('uefa') || fedRaw.includes('euro')) inferredFed = 'uefa';
      else if (fedRaw.includes('conmebol') || fedRaw.includes('south')) inferredFed = 'conmebol';
      else if (/\bcaf\b/.test(fedRaw) || fedRaw.includes('afric')) inferredFed = 'caf';
      else if (/\bafc\b/.test(fedRaw) || fedRaw.includes('asia')) inferredFed = 'afc';
      else if (/\bofc\b/.test(fedRaw) || fedRaw.includes('ocean')) inferredFed = 'ofc';
    }

    if (!inferredCountry && !isContinental) {
      const cMeta =
        resolveCountryMeta(curr.country) ||
        resolveCountryMeta(curr.apiCountry) ||
        (curr.id.startsWith('fb-country-')
          ? resolveCountryMeta(curr.nameLatin || curr.nameAr)
          : null);
      if (cMeta) {
        inferredCountry = cMeta;
        inferredFed = inferredFed || cMeta.federation;
      }
    }

    const rawText = normText(`${curr.id} ${curr.externalIds?.['the-odds-api'] || ''} ${curr.nameAr} ${curr.nameLatin}`);
    if (!inferredFed) {
      if (/\bconcacaf\b|leagues cup|gold cup|north america|الكونكاكاف|امريكا الشماليه|كاس الدوريات/.test(rawText)) {
        inferredFed = 'concacaf';
        isContinental = true;
      } else if (/libertadores|sudamericana|conmebol|ليبرتادوريس|امريكا الجنوبيه/.test(rawText)) {
        inferredFed = 'conmebol';
        isContinental = true;
      } else if (/champions league|europa league|conference league|uefa|اوروبا/.test(rawText) && !/افريقيا|افريقيه|\bcaf\b|\bafc\b/.test(rawText)) {
        inferredFed = 'uefa';
      } else if (/\bcaf\b|افريقيا|إفريقيا|الجزائر|alger/.test(rawText)) {
        inferredFed = 'caf';
      }
    }

    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }

  const finalRes = {
    country: isContinental ? null : inferredCountry,
    federation: inferredFed || inferredCountry?.federation || null,
    isDomestic: Boolean(!isContinental && inferredCountry),
  };
  cache.infoById.set(cleanId, finalRes);
  return finalRes;
}

const CLUB_MARKER_REGEX =
  /\b(fc|sc|ac|as|us|rc|ca|cf|cd|ud|sd|rb|ss|vfb|tsv|afc|bfc|cfc|united(?!\s+(?:states|arab\s+emirates|kingdom))|city|town|rovers|athletic|athletico|atletico|olympique|olympic|club|sporting|real|dynamo|lokomotiv|spartak|inter|juventus|rangers|celtic|wanderers|albion|femenil|femminile|feminin)\b|(نادي|اتحاد|وفاق|مولودية|شباب|شبيبة|أهلي|هلال|نصر|رجاء|وداد|ترجي|جمعية|اولمبي|أولمبي|رائد|اتليتيك|سبورتينغ|ريال)/i;

export function isPureCountryEntityName(nameAr?: string, nameLatin?: string): CountryMeta | null {
  const candidates = [nameLatin, nameAr].filter((x): x is string => Boolean(x && x.trim()));
  if (candidates.some((raw) => CLUB_MARKER_REGEX.test(raw))) return null;
  for (const raw of candidates) {
    const stripped = raw
      .replace(/\b(national team|men'?s|women'?s|u-?\d{2}|olympic|a'|local)\b/gi, ' ')
      .replace(/(منتخب|المنتخب|الأولمبي|للسيدات|سيدات|أقل من \d+)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!stripped || stripped.length < 3) continue;
    const norm = normText(stripped);
    if (!norm || CONTINENTAL_WORDS.has(norm)) continue;
    const matched = EXACT_ALIAS_MAP.get(norm);
    if (matched) return matched;
  }
  return null;
}

export function isNationalTeamEntity(
  team: Pick<Team, 'nameAr' | 'nameLatin' | 'nodeIds'>,
  categories: CategoryNode[] = []
): boolean {
  if (isPureCountryEntityName(team.nameAr, team.nameLatin)) return true;
  const nodeIds = Array.isArray(team.nodeIds) ? team.nodeIds : [];
  if (nodeIds.length === 0) return false;
  const byId = new Map(categories.map((c) => [c.id, c]));
  let hasNationalNode = false;
  let hasClubDomesticNode = false;
  for (const nid of nodeIds) {
    const low = nid.toLowerCase();
    const cat = byId.get(nid);
    if (
      cat?.competitionScope === 'national' ||
      low === 'fd-wc' ||
      low === 'fd-ec' ||
      low.includes('afcon') ||
      low.includes('world_cup') ||
      low.includes('national') ||
      low.includes('qualifiers') ||
      low.includes('afrobasket') ||
      low.includes('eurobasket') ||
      low.includes('ihf') ||
      low.includes('fivb') ||
      low.includes('vnl') ||
      low.includes('cahb') ||
      low.includes('fiba') ||
      low.includes('wafcon') ||
      low.includes('weuro') ||
      low.includes('chan') ||
      low.includes('arab-cup') ||
      low.includes('copa-america') ||
      low.includes('asian-cup') ||
      low.includes('gold_cup') ||
      low.includes('-nat-')
    ) {
      hasNationalNode = true;
    } else if (cat && cat.kind !== 'folder') {
      hasClubDomesticNode = true;
    }
  }
  return hasNationalNode && !hasClubDomesticNode;
}

export function resolveTeamCountryMeta(
  team: Pick<Team, 'nameAr' | 'nameLatin' | 'country' | 'countryName' | 'nodeIds' | 'apiTeamId' | 'externalIds'>,
  categories: CategoryNode[] = []
): CountryMeta | null {
  // 0. If the entity itself is a sovereign national team (e.g. "Ghana", "Algeria"), its name IS its country
  const pureNation = isPureCountryEntityName(team.nameAr, team.nameLatin);
  if (pureNation) return pureNation;

  // 1. Explicit valid team country (ignoring continental placeholders like "Europe" or "South America")
  const explicit = resolveCountryMeta(team.country) || resolveCountryMeta(team.countryName);
  if (explicit) return explicit;

  const nodeIds = Array.isArray(team.nodeIds) ? team.nodeIds : [];
  let fallbackFed: FootballFederation | null = null;
  let fallbackCompCode: string | undefined;

  // 2. Domestic competition node membership gives exact country
  for (const nid of nodeIds) {
    const info = inferNodeCountryAndFederation(nid, categories);
    if (info.isDomestic && info.country) {
      return info.country;
    }
    if (info.federation && !fallbackFed) {
      fallbackFed = info.federation;
    }
    const fdCodeMatch = nid.match(/^fd-([a-z0-9]+)$/i);
    if (fdCodeMatch && !fallbackCompCode) {
      fallbackCompCode = fdCodeMatch[1].toUpperCase();
    }
  }

  // 3. Curated club-country dictionary scoped by competition federation
  const combinedName = `${team.nameLatin || ''} ${team.nameAr || ''}`;
  if (fallbackFed) {
    const byFed = inferClubCountryFromFederationAndName(combinedName, fallbackFed, fallbackCompCode);
    if (byFed) return byFed;
  }

  // 4. For national-team competitions, team's own name IS its country
  const isNational = nodeIds.some((nid) => {
    const low = nid.toLowerCase();
    return low === 'fd-wc' || low === 'fd-ec' || low.includes('afcon') || low.includes('national');
  });
  if (isNational) {
    return resolveCountryMeta(team.nameLatin) || resolveCountryMeta(team.nameAr);
  }

  return null;
}

export function resolveTeamFederation(
  team: Pick<Team, 'nameAr' | 'nameLatin' | 'country' | 'countryName' | 'nodeIds' | 'apiTeamId' | 'externalIds'>,
  categories: CategoryNode[] = []
): FootballFederation | null {
  const cMeta = resolveTeamCountryMeta(team, categories);
  if (cMeta) return cMeta.federation;
  for (const nid of team.nodeIds || []) {
    const info = inferNodeCountryAndFederation(nid, categories);
    if (info.federation) return info.federation;
  }
  return null;
}

/**
 * Checks whether two club records can legitimately refer to the same real-world club.
 * Rejects any cross-country or cross-federation collision (e.g. Liverpool England vs Liverpool Uruguay).
 */
export function areTeamCountriesCompatible(
  teamA: Pick<Team, 'nameAr' | 'nameLatin' | 'country' | 'countryName' | 'nodeIds' | 'apiTeamId' | 'externalIds'>,
  teamB: Pick<Team, 'nameAr' | 'nameLatin' | 'country' | 'countryName' | 'nodeIds' | 'apiTeamId' | 'externalIds'>,
  categories: CategoryNode[] = []
): boolean {
  const countryA = resolveTeamCountryMeta(teamA, categories);
  const countryB = resolveTeamCountryMeta(teamB, categories);
  if (countryA && countryB) {
    return countryA.canonical === countryB.canonical;
  }
  const fedA = resolveTeamFederation(teamA, categories);
  const fedB = resolveTeamFederation(teamB, categories);
  if (fedA && fedB && fedA !== fedB) {
    return false;
  }
  return true;
}

export type ContinentKey =
  | 'africa'
  | 'europe'
  | 'asia'
  | 'south_america'
  | 'north_america'
  | 'oceania';

export interface ContinentMeta {
  key: ContinentKey;
  federation: FootballFederation;
  slug: string;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  colorHex: string;
  order: number;
}

export const CONTINENT_META: Record<ContinentKey, ContinentMeta> = {
  africa: {
    key: 'africa',
    federation: 'caf',
    slug: 'africa',
    nameAr: 'أفريقيا (CAF)',
    nameLatin: 'Africa (CAF)',
    shortCode: 'CAF',
    colorHex: '#066839',
    order: 1,
  },
  europe: {
    key: 'europe',
    federation: 'uefa',
    slug: 'europe',
    nameAr: 'أوروبا (UEFA)',
    nameLatin: 'Europe (UEFA)',
    shortCode: 'UEFA',
    colorHex: '#1D4ED8',
    order: 2,
  },
  asia: {
    key: 'asia',
    federation: 'afc',
    slug: 'asia',
    nameAr: 'آسيا (AFC)',
    nameLatin: 'Asia (AFC)',
    shortCode: 'AFC',
    colorHex: '#0F766E',
    order: 3,
  },
  south_america: {
    key: 'south_america',
    federation: 'conmebol',
    slug: 'south-america',
    nameAr: 'أمريكا الجنوبية (CONMEBOL)',
    nameLatin: 'South America (CONMEBOL)',
    shortCode: 'CON',
    colorHex: '#B45309',
    order: 4,
  },
  north_america: {
    key: 'north_america',
    federation: 'concacaf',
    slug: 'north-america',
    nameAr: 'أمريكا الشمالية (CONCACAF)',
    nameLatin: 'North America (CONCACAF)',
    shortCode: 'CCAF',
    colorHex: '#7C3AED',
    order: 5,
  },
  oceania: {
    key: 'oceania',
    federation: 'ofc',
    slug: 'oceania',
    nameAr: 'أوقيانوسيا (OFC)',
    nameLatin: 'Oceania (OFC)',
    shortCode: 'OFC',
    colorHex: '#0284C7',
    order: 6,
  },
};

export function federationToContinentKey(fed?: FootballFederation | string | null): ContinentKey | null {
  if (fed === 'caf') return 'africa';
  if (fed === 'uefa') return 'europe';
  if (fed === 'afc') return 'asia';
  if (fed === 'conmebol') return 'south_america';
  if (fed === 'concacaf') return 'north_america';
  if (fed === 'ofc') return 'oceania';
  return null;
}

export function federationToContinentLabel(fed?: FootballFederation | string | null): string | undefined {
  const key = federationToContinentKey(fed);
  return key ? CONTINENT_META[key].nameLatin.split(' ')[0] : undefined;
}

export function inferContinentKeyFromNode(
  node: Pick<CategoryNode, 'id' | 'nameAr' | 'nameLatin' | 'country' | 'continent' | 'federation' | 'externalIds'>
): ContinentKey | null {
  const oddsKey = (node.externalIds?.['the-odds-api'] || '').toLowerCase();
  const hay = `${node.id} ${oddsKey} ${node.continent || ''} ${node.country || ''} ${node.nameLatin} ${node.nameAr}`.toLowerCase();

  // Check explicit federation/competition identifiers BEFORE trusting stale node.federation
  // (e.g. prevents CONCACAF from matching 'caf' substring inside 'concacaf')
  if (/(\bconcacaf\b|leagues[\s_-]*cup|gold[\s_-]*cup|concacaf[\s_-]*champions|north[\s_-]*america|أمريكا[\s_-]*الشمالية|الكونكاكاف|كأس[\s_-]*الدوريات)/i.test(hay)) {
    return 'north_america';
  }
  if (/(\bconmebol\b|libertadores|sudamericana|copa[\s_-]*america|south[\s_-]*america|أمريكا[\s_-]*الجنوبية|ليبرتادوريس|سود[\s_-]*أمريكانا)/i.test(hay)) {
    return 'south_america';
  }
  if (/(\buefa\b|europe|europa|euroleague|eurocup|fiba[\s_-]*europe|six[\s_-]*nations|conference[\s_-]*league|أوروبا|الأوروبي|أبطال[\s_-]*أوروبا)/i.test(hay)) {
    return 'europe';
  }
  if (/(\bcaf\b|africa|afrobasket|afcon|أفريقيا|إفريقيا|الأفريقي|الإفريقي|أبطال[\s_-]*إفريقيا|أبطال[\s_-]*أفريقيا|الكونفدرالية|المغرب[\s_-]*العربي)/i.test(hay)) {
    return 'africa';
  }
  if (/(\bafc\b|asia|asian|آسيا|الآسيوي|الخليج)/i.test(hay)) {
    return 'asia';
  }
  if (/(\bofc\b|oceania|super[\s_-]*rugby|rugby[\s_-]*championship|أوقيانوسيا)/i.test(hay)) {
    return 'oceania';
  }

  const code = (node.externalIds?.['football-data-code'] || '').toUpperCase();
  if (code === 'CL' || code === 'EL' || code === 'UECL' || code === 'EC') return 'europe';
  if (code === 'CLI') return 'south_america';
  if (code === 'CAF-CL' || code === 'CAF-CC' || code === 'AFCON') return 'africa';

  if (/\b(champions[\s_-]*league|champions[\s_-]*cup)\b/i.test(hay)) {
    return 'europe';
  }

  if (node.federation && node.federation !== 'world') {
    const k = federationToContinentKey(node.federation);
    if (k) return k;
  }
  const cMeta = resolveCountryMeta(node.country || '');
  if (cMeta) return federationToContinentKey(cMeta.federation);
  return null;
}

export interface LocalizedOddsCompetitionMeta {
  nameAr: string;
  nameLatin: string;
  shortTag?: string;
  federation?: FootballFederation | 'world';
  competitionScope?: 'club' | 'national';
  kind?: 'league' | 'cup';
  competitionFormat?: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
  country?: string;
}

export const ODDS_KEY_LOCALIZATION_MAP: Record<string, LocalizedOddsCompetitionMeta> = {
  soccer_caf_champions_league: {
    nameAr: 'دوري أبطال إفريقيا',
    nameLatin: 'CAF Champions League',
    shortTag: 'CAFCL',
    federation: 'caf',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_caf_confederation_cup: {
    nameAr: 'كأس الكونفدرالية الإفريقية',
    nameLatin: 'CAF Confederation Cup',
    shortTag: 'CAFCC',
    federation: 'caf',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_caf_africa_cup_of_nations: {
    nameAr: 'كأس أمم إفريقيا',
    nameLatin: 'Africa Cup of Nations',
    shortTag: 'AFCON',
    federation: 'caf',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_africa_cup_of_nations: {
    nameAr: 'كأس أمم إفريقيا',
    nameLatin: 'Africa Cup of Nations',
    shortTag: 'AFCON',
    federation: 'caf',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_concacaf_champions_cup: {
    nameAr: 'كأس أبطال الكونكاكاف',
    nameLatin: 'CONCACAF Champions Cup',
    shortTag: 'CCUP',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'cup',
  },
  soccer_concacaf_gold_cup: {
    nameAr: 'كأس الكونكاكاف الذهبية',
    nameLatin: 'CONCACAF Gold Cup',
    shortTag: 'GOLD',
    federation: 'concacaf',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_concacaf_leagues_cup: {
    nameAr: 'كأس الدوريات (أمريكا الشمالية)',
    nameLatin: 'Leagues Cup',
    shortTag: 'LCUP',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_leagues_cup: {
    nameAr: 'كأس الدوريات (أمريكا الشمالية)',
    nameLatin: 'Leagues Cup',
    shortTag: 'LCUP',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_conmebol_copa_libertadores: {
    nameAr: 'كوبا ليبرتادوريس',
    nameLatin: 'Copa Libertadores',
    shortTag: 'CLI',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_copa_libertadores: {
    nameAr: 'كوبا ليبرتادوريس',
    nameLatin: 'Copa Libertadores',
    shortTag: 'CLI',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_conmebol_copa_sudamericana: {
    nameAr: 'كوبا سود أمريكانا',
    nameLatin: 'Copa Sudamericana',
    shortTag: 'CSU',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_copa_sudamericana: {
    nameAr: 'كوبا سود أمريكانا',
    nameLatin: 'Copa Sudamericana',
    shortTag: 'CSU',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_conmebol_copa_america: {
    nameAr: 'كوبا أمريكا',
    nameLatin: 'Copa América',
    shortTag: 'COPA',
    federation: 'conmebol',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_afc_champions_league: {
    nameAr: 'دوري أبطال آسيا للنخبة',
    nameLatin: 'AFC Champions League Elite',
    shortTag: 'ACL',
    federation: 'afc',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'league_knockout',
  },
  soccer_afc_champions_league_elite: {
    nameAr: 'دوري أبطال آسيا للنخبة',
    nameLatin: 'AFC Champions League Elite',
    shortTag: 'ACL',
    federation: 'afc',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'league_knockout',
  },
  soccer_afc_asian_cup: {
    nameAr: 'كأس آسيا',
    nameLatin: 'AFC Asian Cup',
    shortTag: 'ASIAN',
    federation: 'afc',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_uefa_champs_league: {
    nameAr: 'دوري أبطال أوروبا',
    nameLatin: 'UEFA Champions League',
    shortTag: 'UCL',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league_knockout',
  },
  soccer_uefa_champs_league_women: {
    nameAr: 'دوري أبطال أوروبا للسيدات',
    nameLatin: "UEFA Women's Champions League",
    shortTag: 'UWCL',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league_knockout',
  },
  soccer_uefa_europa_league: {
    nameAr: 'الدوري الأوروبي',
    nameLatin: 'UEFA Europa League',
    shortTag: 'UEL',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'league_knockout',
  },
  soccer_uefa_europa_conference_league: {
    nameAr: 'دوري المؤتمر الأوروبي',
    nameLatin: 'UEFA Conference League',
    shortTag: 'UECL',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'league_knockout',
  },
  soccer_uefa_nations_league: {
    nameAr: 'دوري الأمم الأوروبية',
    nameLatin: 'UEFA Nations League',
    shortTag: 'UNL',
    federation: 'uefa',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_uefa_european_championship: {
    nameAr: 'كأس أمم أوروبا (يورو)',
    nameLatin: 'UEFA European Championship',
    shortTag: 'EURO',
    federation: 'uefa',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_euro_2024: {
    nameAr: 'كأس أمم أوروبا (يورو)',
    nameLatin: 'UEFA European Championship',
    shortTag: 'EURO',
    federation: 'uefa',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_fifa_world_cup: {
    nameAr: 'كأس العالم',
    nameLatin: 'FIFA World Cup',
    shortTag: 'WC',
    federation: 'world',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_fifa_world_cup_winner: {
    nameAr: 'كأس العالم',
    nameLatin: 'FIFA World Cup',
    shortTag: 'WC',
    federation: 'world',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_fifa_world_cup_women: {
    nameAr: 'كأس العالم للسيدات',
    nameLatin: "FIFA Women's World Cup",
    shortTag: 'WWC',
    federation: 'world',
    competitionScope: 'national',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_fifa_club_world_cup: {
    nameAr: 'كأس العالم للأندية',
    nameLatin: 'FIFA Club World Cup',
    shortTag: 'CWC',
    federation: 'world',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
  soccer_algeria_ligue_1: {
    nameAr: 'القسم الأول موبيليس',
    nameLatin: 'Ligue 1 Mobilis',
    shortTag: 'DZ1',
    federation: 'caf',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league',
    country: 'Algeria',
  },
  soccer_saudi_pro_league: {
    nameAr: 'دوري روشن السعودي',
    nameLatin: 'Saudi Pro League',
    shortTag: 'SPL',
    federation: 'afc',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league',
    country: 'Saudi Arabia',
  },
  soccer_argentina_primera_division: {
    nameAr: 'الدوري الأرجنتيني الممتاز',
    nameLatin: 'Liga Profesional Argentina',
    shortTag: 'ARG',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'groups_knockout',
    country: 'Argentina',
  },
  soccer_brazil_campeonato: {
    nameAr: 'الدوري البرازيلي الممتاز',
    nameLatin: 'Campeonato Brasileiro Série A',
    shortTag: 'BSA',
    federation: 'conmebol',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league',
    country: 'Brazil',
  },
  soccer_usa_mls: {
    nameAr: 'الدوري الأمريكي للمحترفين (MLS)',
    nameLatin: 'MLS',
    shortTag: 'MLS',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'groups_knockout',
    country: 'United States',
  },
  soccer_usa_nwsl: {
    nameAr: 'الدوري الأمريكي للسيدات (NWSL)',
    nameLatin: 'NWSL',
    shortTag: 'NWSL',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league_knockout',
    country: 'United States',
  },
  basketball_nba: {
    nameAr: 'دوري السلة الأمريكي (NBA)',
    nameLatin: 'NBA',
    shortTag: 'NBA',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'groups_knockout',
    country: 'United States',
  },
  basketball_wnba: {
    nameAr: 'دوري السلة الأمريكي للسيدات (WNBA)',
    nameLatin: 'WNBA',
    shortTag: 'WNBA',
    federation: 'concacaf',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league_knockout',
    country: 'United States',
  },
  basketball_euroleague: {
    nameAr: 'الدوري الأوروبي لكرة السلة (يوروليغ)',
    nameLatin: 'EuroLeague',
    shortTag: 'ELB',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'league',
    competitionFormat: 'league_knockout',
  },
  basketball_eurocup: {
    nameAr: 'كأس أوروبا لكرة السلة (يوروكاب)',
    nameLatin: 'EuroCup Basketball',
    shortTag: 'ECP',
    federation: 'uefa',
    competitionScope: 'club',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
  },
};

const SLUG_ACRONYMS = new Set([
  'caf',
  'uefa',
  'concacaf',
  'afc',
  'conmebol',
  'ofc',
  'fifa',
  'fiba',
  'ehf',
  'ihf',
  'cev',
  'fivb',
  'nba',
  'wnba',
  'mls',
  'nwsl',
  'epl',
  'efl',
  'fa',
  'dfb',
  'hnl',
  'usa',
  'uae',
  'uk',
  'vtb',
  'acb',
  'nhl',
  'nfl',
  'mlb',
  'nrl',
  'atp',
  'wta',
  'pga',
  'ufc',
  'f1',
]);

export function isRawOddsSlug(value?: string | null): boolean {
  const clean = (value || '').trim();
  if (!clean) return false;
  if (
    /^(soccer|basketball|handball|volleyball|rugby|rugbyleague|rugbyunion|icehockey|americanfootball|baseball|cricket|tennis|golf|mma|boxing|aussierules|lacrosse)_/i.test(
      clean
    )
  ) {
    return true;
  }
  return clean.includes('_') && /^[a-z0-9_.-]+$/i.test(clean);
}

export function humanizeRawOddsSlug(slugOrKey: string): string {
  const clean = slugOrKey
    .trim()
    .replace(/^odds-/i, '')
    .replace(
      /^(soccer|basketball|handball|volleyball|rugbyleague|rugbyunion|rugby|icehockey|ice_hockey|americanfootball|baseball|cricket|tennis|golf|mma|boxing|aussierules|lacrosse|other_sports)_/i,
      ''
    );
  const words = clean.split(/[_\s-]+/).filter(Boolean);
  if (words.length === 0) return slugOrKey;
  return words
    .map((w) => {
      const low = w.toLowerCase();
      if (SLUG_ACRONYMS.has(low)) return low.toUpperCase();
      return low.charAt(0).toUpperCase() + low.slice(1);
    })
    .join(' ');
}

export function localizeOddsCompetitionMeta(
  oddsKeyOrId?: string | null,
  currentAr?: string | null,
  currentLatin?: string | null
): LocalizedOddsCompetitionMeta | null {
  const rawKey = (oddsKeyOrId || '').trim().toLowerCase().replace(/^odds-/, '');
  if (rawKey && ODDS_KEY_LOCALIZATION_MAP[rawKey]) {
    return ODDS_KEY_LOCALIZATION_MAP[rawKey];
  }
  const latClean = (currentLatin || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (latClean === 'leagues_cup' || rawKey.includes('leagues_cup')) {
    return ODDS_KEY_LOCALIZATION_MAP.soccer_concacaf_leagues_cup;
  }
  if (rawKey.includes('concacaf') && rawKey.includes('gold_cup')) {
    return ODDS_KEY_LOCALIZATION_MAP.soccer_concacaf_gold_cup;
  }
  if (rawKey.includes('concacaf') && rawKey.includes('champions')) {
    return ODDS_KEY_LOCALIZATION_MAP.soccer_concacaf_champions_cup;
  }
  if (rawKey.includes('caf') && rawKey.includes('champions')) {
    return ODDS_KEY_LOCALIZATION_MAP.soccer_caf_champions_league;
  }
  if (rawKey.includes('caf') && rawKey.includes('confed')) {
    return ODDS_KEY_LOCALIZATION_MAP.soccer_caf_confederation_cup;
  }
  const cleanLat = (currentLatin || '').trim();
  const cleanAr = (currentAr || '').trim();
  if (cleanLat && !isRawOddsSlug(cleanLat)) {
    return null;
  }
  const probe =
    (cleanAr && isRawOddsSlug(cleanAr) ? cleanAr : '') ||
    (cleanLat && isRawOddsSlug(cleanLat) ? cleanLat : '') ||
    rawKey;
  if (isRawOddsSlug(probe)) {
    const humanized = humanizeRawOddsSlug(probe);
    return {
      nameAr: humanized,
      nameLatin: humanized,
    };
  }
  return null;
}

const FLAG_SVG_BODIES: Record<string, string> = {
  DZA: `<rect width="30" height="40" fill="#006233"/><rect x="30" width="30" height="40" fill="#FFFFFF"/><circle cx="30" cy="20" r="10.2" fill="#D21034"/><circle cx="32.8" cy="20" r="8.2" fill="#FFFFFF"/><path d="M30 20m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0" fill="none"/><polygon points="34.2,15.4 35.3,18.4 38.4,18.4 35.9,20.3 36.8,23.3 34.2,21.5 31.6,23.3 32.5,20.3 30,18.4 33.1,18.4" fill="#D21034"/>`,
  ENG: `<rect width="60" height="40" fill="#FFFFFF"/><rect x="26" width="8" height="40" fill="#CE1124"/><rect y="16" width="60" height="8" fill="#CE1124"/>`,
  SCO: `<rect width="60" height="40" fill="#005EB8"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#FFFFFF" stroke-width="7.5"/>`,
  WAL: `<rect width="60" height="20" fill="#FFFFFF"/><rect y="20" width="60" height="20" fill="#00AD36"/><path d="M18 27 C22 17 31 14 40 16 C37 20 35 23 39 27 C34 28 28 29 18 27 Z" fill="#D30731"/><circle cx="29" cy="18" r="2.2" fill="#D30731"/>`,
  NIR: `<rect width="60" height="40" fill="#012169"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#FFFFFF" stroke-width="7"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#C8102E" stroke-width="3"/><rect x="24" width="12" height="40" fill="#FFFFFF"/><rect y="14" width="60" height="12" fill="#FFFFFF"/><rect x="26" width="8" height="40" fill="#C8102E"/><rect y="16" width="60" height="8" fill="#C8102E"/>`,
  GBR: `<rect width="60" height="40" fill="#012169"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#FFFFFF" stroke-width="7"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#C8102E" stroke-width="3"/><rect x="24" width="12" height="40" fill="#FFFFFF"/><rect y="14" width="60" height="12" fill="#FFFFFF"/><rect x="26" width="8" height="40" fill="#C8102E"/><rect y="16" width="60" height="8" fill="#C8102E"/>`,
  ESP: `<rect width="60" height="10" fill="#AA151B"/><rect y="10" width="60" height="20" fill="#F1BF00"/><rect y="30" width="60" height="10" fill="#AA151B"/><rect x="13" y="14" width="8" height="12" rx="3" fill="#AA151B" stroke="#854D0E" stroke-width="1"/><rect x="15" y="16" width="4" height="6" fill="#F1BF00"/>`,
  GER: `<rect width="60" height="13.4" fill="#111827"/><rect y="13.3" width="60" height="13.4" fill="#DD0000"/><rect y="26.6" width="60" height="13.4" fill="#FFCE00"/>`,
  ITA: `<rect width="20" height="40" fill="#009246"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#CE2B37"/>`,
  FRA: `<rect width="20" height="40" fill="#002395"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#ED2939"/>`,
  POR: `<rect width="24" height="40" fill="#006600"/><rect x="24" width="36" height="40" fill="#FF0000"/><circle cx="24" cy="20" r="8" fill="#FFCC00" stroke="#B45309" stroke-width="1"/><rect x="20.5" y="16" width="7" height="8" rx="2" fill="#FFFFFF" stroke="#003399" stroke-width="1"/>`,
  NED: `<rect width="60" height="13.4" fill="#AE1C28"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#21468B"/>`,
  BEL: `<rect width="20" height="40" fill="#111827"/><rect x="20" width="20" height="40" fill="#FAE042"/><rect x="40" width="20" height="40" fill="#ED2939"/>`,
  BRA: `<rect width="60" height="40" fill="#009C3B"/><polygon points="30,5 54,20 30,35 6,20" fill="#FFDF00"/><circle cx="30" cy="20" r="8.5" fill="#002776"/><path d="M22 18 Q30 16 38 22" fill="none" stroke="#FFFFFF" stroke-width="1.6"/>`,
  ARG: `<rect width="60" height="13.4" fill="#74ACDF"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#74ACDF"/><circle cx="30" cy="20" r="4.8" fill="#F6B40E" stroke="#853A00" stroke-width="0.8"/>`,
  URY: `<rect width="60" height="40" fill="#FFFFFF"/><rect y="4.5" width="60" height="4.5" fill="#0038A8"/><rect y="13.5" width="60" height="4.5" fill="#0038A8"/><rect y="22.5" width="60" height="4.5" fill="#0038A8"/><rect y="31.5" width="60" height="4.5" fill="#0038A8"/><rect width="24" height="22" fill="#FFFFFF"/><circle cx="12" cy="11" r="5" fill="#FCD116" stroke="#B45309" stroke-width="0.8"/>`,
  COL: `<rect width="60" height="20" fill="#FCD116"/><rect y="20" width="60" height="10" fill="#003893"/><rect y="30" width="60" height="10" fill="#CE1126"/>`,
  ECU: `<rect width="60" height="20" fill="#FFDD00"/><rect y="20" width="60" height="10" fill="#034EA2"/><rect y="30" width="60" height="10" fill="#ED1C24"/><circle cx="30" cy="20" r="4.5" fill="#92400E" stroke="#FDE047" stroke-width="1"/>`,
  CHI: `<rect width="60" height="20" fill="#FFFFFF"/><rect y="20" width="60" height="20" fill="#D52B1E"/><rect width="22" height="20" fill="#0039A6"/><polygon points="11,4.5 12.6,9 17.3,9 13.5,11.8 14.9,16.3 11,13.6 7.1,16.3 8.5,11.8 4.7,9 9.4,9" fill="#FFFFFF"/>`,
  PAR: `<rect width="60" height="13.4" fill="#D52B1E"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#0038A8"/><circle cx="30" cy="20" r="4.5" fill="#FACC15" stroke="#15803D" stroke-width="1"/>`,
  PER: `<rect width="20" height="40" fill="#D91023"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#D91023"/>`,
  BOL: `<rect width="60" height="13.4" fill="#D52B1E"/><rect y="13.3" width="60" height="13.4" fill="#F9E300"/><rect y="26.6" width="60" height="13.4" fill="#007934"/>`,
  VEN: `<rect width="60" height="13.4" fill="#CF142B"/><rect width="60" height="26.6" fill="#00247D"/><rect width="60" height="13.4" fill="#FFCC00"/><circle cx="30" cy="22" r="6" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-dasharray="2 2"/>`,
  MEX: `<rect width="20" height="40" fill="#006847"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#CE1126"/><circle cx="30" cy="20" r="4.2" fill="#92400E"/>`,
  USA: `<rect width="60" height="40" fill="#FFFFFF"/>${[0,6.2,12.4,18.6,24.8,31,37].map((y) => `<rect y="${y}" width="60" height="3.2" fill="#B22234"/>`).join('')}<rect width="26" height="21.5" fill="#3C3B6E"/><circle cx="6" cy="5.5" r="1.2" fill="#FFFFFF"/><circle cx="13" cy="5.5" r="1.2" fill="#FFFFFF"/><circle cx="20" cy="5.5" r="1.2" fill="#FFFFFF"/><circle cx="9.5" cy="10.5" r="1.2" fill="#FFFFFF"/><circle cx="16.5" cy="10.5" r="1.2" fill="#FFFFFF"/><circle cx="6" cy="15.5" r="1.2" fill="#FFFFFF"/><circle cx="13" cy="15.5" r="1.2" fill="#FFFFFF"/><circle cx="20" cy="15.5" r="1.2" fill="#FFFFFF"/>`,
  CAN: `<rect width="15" height="40" fill="#D80621"/><rect x="15" width="30" height="40" fill="#FFFFFF"/><rect x="45" width="15" height="40" fill="#D80621"/><polygon points="30,9 32.5,15.5 38,14 35,19 39,22 33,23 31,29 29,29 27,23 21,22 25,19 22,14 27.5,15.5" fill="#D80621"/>`,
  MAR: `<rect width="60" height="40" fill="#C1272D"/><polygon points="30,11 32.8,18.2 40.5,18.2 34.4,22.6 36.7,30 30,25.5 23.3,30 25.6,22.6 19.5,18.2 27.2,18.2" fill="none" stroke="#006233" stroke-width="2.1"/>`,
  TUN: `<rect width="60" height="40" fill="#E70013"/><circle cx="30" cy="20" r="9.5" fill="#FFFFFF"/><circle cx="30" cy="20" r="7" fill="#E70013"/><circle cx="32" cy="20" r="5.6" fill="#FFFFFF"/><polygon points="33.5,16.5 34.3,18.8 36.7,18.8 34.8,20.2 35.5,22.5 33.5,21.1 31.5,22.5 32.2,20.2 30.3,18.8 32.7,18.8" fill="#E70013"/>`,
  EGY: `<rect width="60" height="13.4" fill="#CE1126"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#111827"/><polygon points="30,15 33,20 31.5,24.5 28.5,24.5 27,20" fill="#C09300"/>`,
  LBY: `<rect width="60" height="10" fill="#E70013"/><rect y="10" width="60" height="20" fill="#111827"/><rect y="30" width="60" height="10" fill="#239E46"/><circle cx="29" cy="20" r="5.5" fill="#FFFFFF"/><circle cx="30.8" cy="20" r="4.5" fill="#111827"/><polygon points="35.2,17.4 35.9,19.3 37.8,19.3 36.3,20.4 36.8,22.3 35.2,21.2 33.6,22.3 34.1,20.4 32.6,19.3 34.5,19.3" fill="#FFFFFF"/>`,
  MRT: `<rect width="60" height="8" fill="#D01C1F"/><rect y="8" width="60" height="24" fill="#00A95C"/><rect y="32" width="60" height="8" fill="#D01C1F"/><path d="M22 18 A8.5 8.5 0 0 0 38 18 A7.2 7.2 0 0 1 22 18 Z" fill="#FFD700"/><polygon points="30,12 31.2,15 34.3,15 31.8,16.8 32.7,19.8 30,18 27.3,19.8 28.2,16.8 25.7,15 28.8,15" fill="#FFD700"/>`,
  SDN: `<rect width="60" height="13.4" fill="#D21034"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#111827"/><polygon points="0,0 24,20 0,40" fill="#007229"/>`,
  KSA: `<rect width="60" height="40" fill="#006C35"/><rect x="14" y="13" width="32" height="5" rx="2.5" fill="#FFFFFF"/><rect x="16" y="23" width="28" height="2.6" rx="1.2" fill="#FFFFFF"/>`,
  UAE: `<rect x="15" width="45" height="13.4" fill="#00732F"/><rect x="15" y="13.3" width="45" height="13.4" fill="#FFFFFF"/><rect x="15" y="26.6" width="45" height="13.4" fill="#111827"/><rect width="16" height="40" fill="#FF0000"/>`,
  QAT: `<rect width="60" height="40" fill="#8A1538"/><polygon points="0,0 18,0 22,2.5 18,5 22,7.5 18,10 22,12.5 18,15 22,17.5 18,20 22,22.5 18,25 22,27.5 18,30 22,32.5 18,35 22,37.5 18,40 0,40" fill="#FFFFFF"/>`,
  IRQ: `<rect width="60" height="13.4" fill="#CE1126"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#111827"/><rect x="18" y="17.5" width="24" height="5" rx="2" fill="#007A3D"/>`,
  JOR: `<rect width="60" height="13.4" fill="#111827"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#007A3D"/><polygon points="0,0 25,20 0,40" fill="#CE1126"/><circle cx="9" cy="20" r="2.6" fill="#FFFFFF"/>`,
  KUW: `<rect width="60" height="13.4" fill="#007A3D"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#CE1126"/><polygon points="0,0 16,13.4 16,26.6 0,40" fill="#111827"/>`,
  BHR: `<rect width="60" height="40" fill="#CE1126"/><polygon points="0,0 18,0 23,4 18,8 23,12 18,16 23,20 18,24 23,28 18,32 23,36 18,40 0,40" fill="#FFFFFF"/>`,
  OMA: `<rect x="16" width="44" height="13.4" fill="#FFFFFF"/><rect x="16" y="13.3" width="44" height="13.4" fill="#DB161B"/><rect x="16" y="26.6" width="44" height="13.4" fill="#008000"/><rect width="17" height="40" fill="#DB161B"/>`,
  LBN: `<rect width="60" height="10" fill="#ED1C24"/><rect y="10" width="60" height="20" fill="#FFFFFF"/><rect y="30" width="60" height="10" fill="#ED1C24"/><polygon points="30,12 36,24 32,24 32,28 28,28 28,24 24,24" fill="#00A651"/>`,
  TUR: `<rect width="60" height="40" fill="#E30A17"/><circle cx="24" cy="20" r="9" fill="#FFFFFF"/><circle cx="26.5" cy="20" r="7.2" fill="#E30A17"/><polygon points="35,16.5 36.2,19 39,19 36.8,20.7 37.6,23.3 35,21.7 32.4,23.3 33.2,20.7 31,19 33.8,19" fill="#FFFFFF"/>`,
  SUI: `<rect width="60" height="40" fill="#FF0000"/><rect x="25" y="8" width="10" height="24" fill="#FFFFFF"/><rect x="18" y="15" width="24" height="10" fill="#FFFFFF"/>`,
  AUT: `<rect width="60" height="13.4" fill="#ED2939"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#ED2939"/>`,
  GRE: `<rect width="60" height="40" fill="#0D5EAF"/>${[4.4,13.3,22.2,31.1].map((y) => `<rect y="${y}" width="60" height="4.4" fill="#FFFFFF"/>`).join('')}<rect width="22" height="22" fill="#0D5EAF"/><rect x="9" width="4.4" height="22" fill="#FFFFFF"/><rect y="8.8" width="22" height="4.4" fill="#FFFFFF"/>`,
  CRO: `<rect width="60" height="13.4" fill="#FF0000"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#171796"/><rect x="25" y="13" width="10" height="12" rx="2" fill="#FF0000" stroke="#FFFFFF" stroke-width="1"/>`,
  SRB: `<rect width="60" height="13.4" fill="#C6363C"/><rect y="13.3" width="60" height="13.4" fill="#0C4076"/><rect y="26.6" width="60" height="13.4" fill="#FFFFFF"/><rect x="15" y="13" width="8" height="12" rx="2" fill="#FFFFFF" stroke="#B45309" stroke-width="1"/>`,
  CZE: `<rect width="60" height="20" fill="#FFFFFF"/><rect y="20" width="60" height="20" fill="#D7141A"/><polygon points="0,0 28,20 0,40" fill="#11457E"/>`,
  POL: `<rect width="60" height="20" fill="#FFFFFF"/><rect y="20" width="60" height="20" fill="#DC143C"/>`,
  DEN: `<rect width="60" height="40" fill="#C60C30"/><rect x="18" width="6" height="40" fill="#FFFFFF"/><rect y="17" width="60" height="6" fill="#FFFFFF"/>`,
  NOR: `<rect width="60" height="40" fill="#BA0C2F"/><rect x="16" width="10" height="40" fill="#FFFFFF"/><rect y="15" width="60" height="10" fill="#FFFFFF"/><rect x="18" width="6" height="40" fill="#00205B"/><rect y="17" width="60" height="6" fill="#00205B"/>`,
  SWE: `<rect width="60" height="40" fill="#006AA7"/><rect x="17" width="7" height="40" fill="#FECC02"/><rect y="16.5" width="60" height="7" fill="#FECC02"/>`,
  FIN: `<rect width="60" height="40" fill="#FFFFFF"/><rect x="17" width="8" height="40" fill="#003580"/><rect y="16" width="60" height="8" fill="#003580"/>`,
  UKR: `<rect width="60" height="20" fill="#005BBB"/><rect y="20" width="60" height="20" fill="#FFD500"/>`,
  RUS: `<rect width="60" height="13.4" fill="#FFFFFF"/><rect y="13.3" width="60" height="13.4" fill="#0039A6"/><rect y="26.6" width="60" height="13.4" fill="#D52B1E"/>`,
  ROU: `<rect width="20" height="40" fill="#002B7F"/><rect x="20" width="20" height="40" fill="#FCD116"/><rect x="40" width="20" height="40" fill="#CE1126"/>`,
  HUN: `<rect width="60" height="13.4" fill="#CD2A3E"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#436F4D"/>`,
  SVK: `<rect width="60" height="13.4" fill="#FFFFFF"/><rect y="13.3" width="60" height="13.4" fill="#0B4EA2"/><rect y="26.6" width="60" height="13.4" fill="#EE1C25"/><rect x="14" y="13" width="8" height="12" rx="2" fill="#EE1C25" stroke="#FFFFFF" stroke-width="1"/>`,
  SVN: `<rect width="60" height="13.4" fill="#FFFFFF"/><rect y="13.3" width="60" height="13.4" fill="#005DA4"/><rect y="26.6" width="60" height="13.4" fill="#ED1C24"/>`,
  AZE: `<rect width="60" height="13.4" fill="#00B5E2"/><rect y="13.3" width="60" height="13.4" fill="#EF3340"/><rect y="26.6" width="60" height="13.4" fill="#509E2F"/><circle cx="29" cy="20" r="4.2" fill="#FFFFFF"/><circle cx="30.4" cy="20" r="3.4" fill="#EF3340"/>`,
  KAZ: `<rect width="60" height="40" fill="#00AFCA"/><circle cx="30" cy="19" r="6" fill="#FEC50C"/>`,
  CYP: `<rect width="60" height="40" fill="#FFFFFF"/><ellipse cx="30" cy="19" rx="10" ry="6" fill="#D57800"/>`,
  IRL: `<rect width="20" height="40" fill="#169B62"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#FF883E"/>`,
  LTU: `<rect width="60" height="13.4" fill="#FDB913"/><rect y="13.3" width="60" height="13.4" fill="#006A44"/><rect y="26.6" width="60" height="13.4" fill="#C1272D"/>`,
  BUL: `<rect width="60" height="13.4" fill="#FFFFFF"/><rect y="13.3" width="60" height="13.4" fill="#00966E"/><rect y="26.6" width="60" height="13.4" fill="#D62612"/>`,
  GEO: `<rect width="60" height="40" fill="#FFFFFF"/><rect x="26" width="8" height="40" fill="#FF0000"/><rect y="16" width="60" height="8" fill="#FF0000"/><rect x="11" y="5" width="4" height="8" fill="#FF0000"/><rect x="9" y="7" width="8" height="4" fill="#FF0000"/><rect x="45" y="5" width="4" height="8" fill="#FF0000"/><rect x="43" y="7" width="8" height="4" fill="#FF0000"/><rect x="11" y="27" width="4" height="8" fill="#FF0000"/><rect x="9" y="29" width="8" height="4" fill="#FF0000"/><rect x="45" y="27" width="4" height="8" fill="#FF0000"/><rect x="43" y="29" width="8" height="4" fill="#FF0000"/>`,
  BLR: `<rect width="60" height="27" fill="#C8313E"/><rect y="27" width="60" height="13" fill="#4AA657"/><rect width="8" height="40" fill="#FFFFFF"/><rect x="2" width="4" height="40" fill="#C8313E"/>`,
  LAT: `<rect width="60" height="16" fill="#9E3039"/><rect y="16" width="60" height="8" fill="#FFFFFF"/><rect y="24" width="60" height="16" fill="#9E3039"/>`,
  RSA: `<rect width="60" height="14" fill="#E03C31"/><rect y="14" width="60" height="12" fill="#FFFFFF"/><rect y="26" width="60" height="14" fill="#001489"/><path d="M0 0 L24 20 L0 40" fill="#111827" stroke="#FFB81C" stroke-width="4"/><path d="M0 4 L22 20 L0 36 M22 20 H60" fill="none" stroke="#007749" stroke-width="6"/>`,
  NGA: `<rect width="20" height="40" fill="#008751"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#008751"/>`,
  SEN: `<rect width="20" height="40" fill="#00853F"/><rect x="20" width="20" height="40" fill="#FDEF42"/><rect x="40" width="20" height="40" fill="#E31B23"/><polygon points="30,14 31.6,18.5 36.3,18.5 32.5,21.2 33.9,25.7 30,23 26.1,25.7 27.5,21.2 23.7,18.5 28.4,18.5" fill="#00853F"/>`,
  CIV: `<rect width="20" height="40" fill="#F77F00"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#009E60"/>`,
  CMR: `<rect width="20" height="40" fill="#007A5E"/><rect x="20" width="20" height="40" fill="#CE1126"/><rect x="40" width="20" height="40" fill="#FCD116"/><polygon points="30,14 31.6,18.5 36.3,18.5 32.5,21.2 33.9,25.7 30,23 26.1,25.7 27.5,21.2 23.7,18.5 28.4,18.5" fill="#FCD116"/>`,
  GHA: `<rect width="60" height="13.4" fill="#CE1126"/><rect y="13.3" width="60" height="13.4" fill="#FCD116"/><rect y="26.6" width="60" height="13.4" fill="#006B3F"/><polygon points="30,14 31.6,18.5 36.3,18.5 32.5,21.2 33.9,25.7 30,23 26.1,25.7 27.5,21.2 23.7,18.5 28.4,18.5" fill="#111827"/>`,
  COD: `<rect width="60" height="40" fill="#007FFF"/><path d="M0 36 L56 0 L60 4 L4 40 Z" fill="#F7D618"/><path d="M0 38 L58 0 L60 2 L2 40 Z" fill="#CE1021"/><polygon points="11,6 12.6,10.2 17,10.2 13.5,12.7 14.8,17 11,14.4 7.2,17 8.5,12.7 5,10.2 9.4,10.2" fill="#F7D618"/>`,
  TAN: `<rect width="60" height="40" fill="#1EB53A"/><polygon points="60,0 60,40 0,40" fill="#00A3DD"/><path d="M0 36 L54 0 L60 0 L60 4 L6 40 L0 40 Z" fill="#FCD116"/><path d="M0 38 L57 0 L60 0 L60 2 L3 40 L0 40 Z" fill="#111827"/>`,
  ANG: `<rect width="60" height="20" fill="#CC092F"/><rect y="20" width="60" height="20" fill="#111827"/><circle cx="30" cy="20" r="6.5" fill="none" stroke="#FFCB00" stroke-width="2.4" stroke-dasharray="3 1.5"/>`,
  MLI: `<rect width="20" height="40" fill="#14B53A"/><rect x="20" width="20" height="40" fill="#FCD116"/><rect x="40" width="20" height="40" fill="#CE1126"/>`,
  GUI: `<rect width="20" height="40" fill="#CE1126"/><rect x="20" width="20" height="40" fill="#FCD116"/><rect x="40" width="20" height="40" fill="#009460"/>`,
  JPN: `<rect width="60" height="40" fill="#FFFFFF"/><circle cx="30" cy="20" r="10.5" fill="#BC002D"/>`,
  KOR: `<rect width="60" height="40" fill="#FFFFFF"/><circle cx="30" cy="20" r="9" fill="#CD2E3A"/><path d="M21 20 A4.5 4.5 0 0 1 30 20 A4.5 4.5 0 0 0 39 20 A9 9 0 0 1 21 20 Z" fill="#0047A0"/>`,
  AUS: `<rect width="60" height="40" fill="#00008B"/><rect width="26" height="19" fill="#012169"/><path d="M0 0 L26 19 M26 0 L0 19" stroke="#FFFFFF" stroke-width="3"/><rect x="11" width="4" height="19" fill="#FFFFFF"/><rect y="7.5" width="26" height="4" fill="#FFFFFF"/><rect x="11.8" width="2.4" height="19" fill="#E4002B"/><rect y="8.3" width="26" height="2.4" fill="#E4002B"/><circle cx="44" cy="12" r="2.2" fill="#FFFFFF"/><circle cx="49" cy="19" r="1.8" fill="#FFFFFF"/><circle cx="42" cy="25" r="2.2" fill="#FFFFFF"/><circle cx="13" cy="29" r="3" fill="#FFFFFF"/>`,
  IRN: `<rect width="60" height="13.4" fill="#239F40"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#DA0000"/><circle cx="30" cy="20" r="3.6" fill="none" stroke="#DA0000" stroke-width="1.8"/>`,
  CHN: `<rect width="60" height="40" fill="#DE2910"/><polygon points="12,6 13.8,11 19,11 14.8,14 16.4,19 12,16 7.6,19 9.2,14 5,11 10.2,11" fill="#FFDE00"/><circle cx="22" cy="7" r="1.4" fill="#FFDE00"/><circle cx="25" cy="11" r="1.4" fill="#FFDE00"/><circle cx="25" cy="16" r="1.4" fill="#FFDE00"/><circle cx="22" cy="20" r="1.4" fill="#FFDE00"/>`,
  IND: `<rect width="60" height="13.4" fill="#FF9933"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#138808"/><circle cx="30" cy="20" r="4.6" fill="none" stroke="#000080" stroke-width="1.4"/>`,
  NZL: `<rect width="60" height="40" fill="#00247D"/><rect width="26" height="19" fill="#012169"/><rect x="11" width="4" height="19" fill="#FFFFFF"/><rect y="7.5" width="26" height="4" fill="#FFFFFF"/><rect x="11.8" width="2.4" height="19" fill="#CC142B"/><rect y="8.3" width="26" height="2.4" fill="#CC142B"/><circle cx="44" cy="10" r="2.1" fill="#CC142B" stroke="#FFFFFF" stroke-width="0.9"/><circle cx="49" cy="18" r="1.9" fill="#CC142B" stroke="#FFFFFF" stroke-width="0.9"/><circle cx="44" cy="29" r="2.2" fill="#CC142B" stroke="#FFFFFF" stroke-width="0.9"/><circle cx="38" cy="18" r="1.9" fill="#CC142B" stroke="#FFFFFF" stroke-width="0.9"/>`,
  SYR: `<rect width="60" height="13.4" fill="#007A3D"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#111827"/><polygon points="20,16 21.3,19.2 24.5,19.2 21.9,21.1 22.8,24.2 20,22.3 17.2,24.2 18.1,21.1 15.5,19.2 18.7,19.2" fill="#CE1126"/><polygon points="30,16 31.3,19.2 34.5,19.2 31.9,21.1 32.8,24.2 30,22.3 27.2,24.2 28.1,21.1 25.5,19.2 28.7,19.2" fill="#CE1126"/><polygon points="40,16 41.3,19.2 44.5,19.2 41.9,21.1 42.8,24.2 40,22.3 37.2,24.2 38.1,21.1 35.5,19.2 38.7,19.2" fill="#CE1126"/>`,
  PLE: `<rect width="60" height="13.4" fill="#111827"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#007A3D"/><polygon points="0,0 24,20 0,40" fill="#CE1126"/>`,
  YEM: `<rect width="60" height="13.4" fill="#CE1126"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#111827"/>`,
  BEN: `<rect width="22" height="40" fill="#008751"/><rect x="22" width="38" height="20" fill="#FCD116"/><rect x="22" y="20" width="38" height="20" fill="#E8112D"/>`,
  BFA: `<rect width="60" height="20" fill="#EF2B2D"/><rect y="20" width="60" height="20" fill="#009E49"/><polygon points="30,13 31.8,17.8 36.8,17.8 32.8,20.8 34.2,25.6 30,22.8 25.8,25.6 27.2,20.8 23.2,17.8 28.2,17.8" fill="#FCD116"/>`,
  BOT: `<rect width="60" height="15" fill="#75AADB"/><rect y="15" width="60" height="10" fill="#FFFFFF"/><rect y="17" width="60" height="6" fill="#111827"/><rect y="25" width="60" height="15" fill="#75AADB"/>`,
  CPV: `<rect width="60" height="40" fill="#003893"/><rect y="21" width="60" height="3" fill="#FFFFFF"/><rect y="24" width="60" height="3" fill="#CF2027"/><rect y="27" width="60" height="3" fill="#FFFFFF"/><circle cx="24" cy="24" r="8" fill="none" stroke="#F7D116" stroke-width="1.8" stroke-dasharray="2 3"/>`,
  COM: `<rect width="60" height="10" fill="#FFC61E"/><rect y="10" width="60" height="10" fill="#FFFFFF"/><rect y="20" width="60" height="10" fill="#CE1126"/><rect y="30" width="60" height="10" fill="#3A75C4"/><polygon points="0,0 26,20 0,40" fill="#3D8E33"/><circle cx="10" cy="20" r="4.5" fill="#FFFFFF"/><circle cx="11.8" cy="20" r="3.8" fill="#3D8E33"/>`,
  GAB: `<rect width="60" height="13.4" fill="#009E60"/><rect y="13.3" width="60" height="13.4" fill="#FCD116"/><rect y="26.6" width="60" height="13.4" fill="#3A75C4"/>`,
  MOZ: `<rect width="60" height="13" fill="#007168"/><rect y="13.5" width="60" height="13" fill="#111827"/><rect y="27" width="60" height="13" fill="#FCE100"/><polygon points="0,0 25,20 0,40" fill="#D21034"/><polygon points="8,15 9.2,18.2 12.6,18.2 9.9,20.2 10.9,23.5 8,21.5 5.1,23.5 6.1,20.2 3.4,18.2 6.8,18.2" fill="#FCE100"/>`,
  ZAM: `<rect width="60" height="40" fill="#198A00"/><rect x="38" y="16" width="7.3" height="24" fill="#DE2010"/><rect x="45.3" y="16" width="7.3" height="24" fill="#111827"/><rect x="52.6" y="16" width="7.4" height="24" fill="#EF7D00"/><circle cx="49" cy="10" r="3" fill="#EF7D00"/>`,
  UGA: `<rect width="60" height="6.7" fill="#111827"/><rect y="6.7" width="60" height="6.7" fill="#FCDC04"/><rect y="13.4" width="60" height="6.7" fill="#D90000"/><rect y="20.1" width="60" height="6.7" fill="#111827"/><rect y="26.8" width="60" height="6.6" fill="#FCDC04"/><rect y="33.4" width="60" height="6.6" fill="#D90000"/><circle cx="30" cy="20" r="6" fill="#FFFFFF"/>`,
  ZIM: `<rect width="60" height="5.7" fill="#319208"/><rect y="5.7" width="60" height="5.7" fill="#FFD200"/><rect y="11.4" width="60" height="5.7" fill="#DE2010"/><rect y="17.1" width="60" height="5.8" fill="#111827"/><rect y="22.9" width="60" height="5.7" fill="#DE2010"/><rect y="28.6" width="60" height="5.7" fill="#FFD200"/><rect y="34.3" width="60" height="5.7" fill="#319208"/><polygon points="0,0 24,20 0,40" fill="#FFFFFF" stroke="#111827" stroke-width="1.2"/>`,
  UZB: `<rect width="60" height="13" fill="#0099B5"/><rect y="13.5" width="60" height="13" fill="#FFFFFF"/><rect y="27" width="60" height="13" fill="#1EB53A"/><rect y="12.5" width="60" height="1.2" fill="#CE1126"/><rect y="26.5" width="60" height="1.2" fill="#CE1126"/>`,
  IDN: `<rect width="60" height="20" fill="#CE1126"/><rect y="20" width="60" height="20" fill="#FFFFFF"/>`,
  THA: `<rect width="60" height="6.7" fill="#A51931"/><rect y="6.7" width="60" height="6.7" fill="#F4F5F8"/><rect y="13.4" width="60" height="13.2" fill="#2D2A4A"/><rect y="26.6" width="60" height="6.7" fill="#F4F5F8"/><rect y="33.3" width="60" height="6.7" fill="#A51931"/>`,
  VIE: `<rect width="60" height="40" fill="#DA251D"/><polygon points="30,10 32.8,18.2 41.4,18.2 34.4,23.2 37,31.4 30,26.5 23,31.4 25.6,23.2 18.6,18.2 27.2,18.2" fill="#FFFF00"/>`,
  PRK: `<rect width="60" height="7" fill="#024FA2"/><rect y="7" width="60" height="2" fill="#FFFFFF"/><rect y="9" width="60" height="22" fill="#ED1C27"/><rect y="31" width="60" height="2" fill="#FFFFFF"/><rect y="33" width="60" height="7" fill="#024FA2"/><circle cx="21" cy="20" r="7.5" fill="#FFFFFF"/><polygon points="21,13.5 22.8,18.2 27.8,18.2 23.8,21.2 25.2,26 21,23.1 16.8,26 18.2,21.2 14.2,18.2 19.2,18.2" fill="#ED1C27"/>`,
  ISL: `<rect width="60" height="40" fill="#02529C"/><rect x="16" width="10" height="40" fill="#FFFFFF"/><rect y="15" width="60" height="10" fill="#FFFFFF"/><rect x="18" width="6" height="40" fill="#DC1E35"/><rect y="17" width="60" height="6" fill="#DC1E35"/>`,
  CRC: `<rect width="60" height="6.7" fill="#002B7F"/><rect y="6.7" width="60" height="6.7" fill="#FFFFFF"/><rect y="13.4" width="60" height="13.2" fill="#CE1126"/><rect y="26.6" width="60" height="6.7" fill="#FFFFFF"/><rect y="33.3" width="60" height="6.7" fill="#002B7F"/>`,
  JAM: `<rect width="60" height="40" fill="#009B3A"/><polygon points="0,0 26,20 0,40" fill="#111827"/><polygon points="60,0 34,20 60,40" fill="#111827"/><path d="M0 0 L60 40 M60 0 L0 40" stroke="#FED100" stroke-width="6"/>`,
  PAN: `<rect width="30" height="20" fill="#FFFFFF"/><rect x="30" width="30" height="20" fill="#D21034"/><rect y="20" width="30" height="20" fill="#005293"/><rect x="30" y="20" width="30" height="20" fill="#FFFFFF"/><polygon points="15,5 16.4,9 20.6,9 17.2,11.4 18.5,15.5 15,13 11.5,15.5 12.8,11.4 9.4,9 13.6,9" fill="#005293"/><polygon points="45,25 46.4,29 50.6,29 47.2,31.4 48.5,35.5 45,33 41.5,35.5 42.8,31.4 39.4,29 43.6,29" fill="#D21034"/>`,
};

const COUNTRY_FLAG_URL_CACHE = new Map<string, string>();

export function makeCountryFlagDataUrl(
  countryOrCode?: string | null,
  fallbackName?: string
): string {
  const meta = resolveCountryMeta(countryOrCode) || resolveCountryMeta(fallbackName);
  const code = (meta?.code || (countryOrCode || '').trim().slice(0, 3) || 'INT').toUpperCase();
  const cached = COUNTRY_FLAG_URL_CACHE.get(code);
  if (cached) return cached;

  const body =
    FLAG_SVG_BODIES[code] ||
    `<rect width="60" height="13.4" fill="#066839"/><rect y="13.3" width="60" height="13.4" fill="#F8FAFC"/><rect y="26.6" width="60" height="13.4" fill="#0F172A"/><rect x="17" y="11" width="26" height="18" rx="4" fill="#066839" stroke="#D4AF37" stroke-width="1.5"/><text x="30" y="23.5" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-weight="800" font-size="11" fill="#FFFFFF">${code}</text>`;

  const clipId = `fc_${code.replace(/[^A-Z0-9]/g, '')}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-flag-svg="1" viewBox="0 0 64 44">
    <defs><clipPath id="${clipId}"><rect x="2" y="2" width="60" height="40" rx="6"/></clipPath></defs>
    <g clip-path="url(#${clipId})" transform="translate(2,2)">${body}</g>
    <rect x="2" y="2" width="60" height="40" rx="6" fill="none" stroke="rgba(148,163,184,0.55)" stroke-width="1.5"/>
  </svg>`;

  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  COUNTRY_FLAG_URL_CACHE.set(code, dataUrl);
  return dataUrl;
}

export function isCountryFlagDataUrl(url?: string | null): boolean {
  const s = (url || '').trim();
  return s.includes('data-flag-svg') || s.includes('data-flag-svg%3D');
}


