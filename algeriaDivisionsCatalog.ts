import type { CuratedClubRecord } from './curatedFootballClubsExtra';
import type { CategoryNode } from '../types/dzsport';
import { makeCompetitionLogoUrl } from './seedCatalog';

export const ALGERIA_LIGUE_1_NODE_ID = 'dz-ligue-1';
export const ALGERIA_LIGUE_1_SEASON = '2025/2026';

export const ALGERIA_LIGUE_2_NODE_ID = 'dz-ligue-2';
export const ALGERIA_LIGUE_2_SEASON = '2026/2027';

export const ALGERIA_WOMEN_LIGUE_1_NODE_ID = 'dz-women-ligue-1';
export const ALGERIA_WOMEN_LIGUE_1_SEASON = '2026/2027';

export const ALGERIA_WOMEN_LIGUE_2_NODE_ID = 'dz-women-ligue-2';
export const ALGERIA_WOMEN_LIGUE_2_SEASON = '2026/2027';

export const ALGERIA_REGIONAL_LEAGUES_FOLDER_ID = 'dz-regional-leagues-folder';
export const ALGERIA_REGIONAL_SEASON = '2026/2027';

export interface AlgeriaLigue2GroupConfig {
  branchId: string;
  labelAr: string;
  labelLatin: string;
  shortTag: string;
  teamCount: number;
  promotionCount: number;
  promotionPlayoffStart: number;
  promotionPlayoffEnd: number;
  relegationCount: number;
  order: number;
}

export const ALGERIA_LIGUE_2_GROUP_CONFIGS: readonly AlgeriaLigue2GroupConfig[] = [
  {
    branchId: 'dz-ligue-2-centre-east',
    labelAr: 'وسط شرق',
    labelLatin: 'Centre East',
    shortTag: 'DZ2E',
    teamCount: 16,
    promotionCount: 1,
    promotionPlayoffStart: 2,
    promotionPlayoffEnd: 3,
    relegationCount: 3,
    order: 1,
  },
  {
    branchId: 'dz-ligue-2-centre-west',
    labelAr: 'وسط غرب',
    labelLatin: 'Centre West',
    shortTag: 'DZ2W',
    teamCount: 16,
    promotionCount: 1,
    promotionPlayoffStart: 2,
    promotionPlayoffEnd: 3,
    relegationCount: 3,
    order: 2,
  },
];

export const ALGERIA_LIGUE_2_BRANCH_ID_BY_GROUP: Record<string, string> = Object.fromEntries(
  ALGERIA_LIGUE_2_GROUP_CONFIGS.map((g) => [g.labelAr, g.branchId])
);

export const ALGERIA_LIGUE_2_BRANCH_IDS = new Set(
  ALGERIA_LIGUE_2_GROUP_CONFIGS.map((g) => g.branchId)
);

export const ALGERIA_LIGUE_2_GROUP_LABELS: readonly string[] = ALGERIA_LIGUE_2_GROUP_CONFIGS.map(
  (g) => g.labelAr
);

export const ALGERIA_LIGUE_2_GROUP_BY_LABEL: Record<string, AlgeriaLigue2GroupConfig> =
  Object.fromEntries(ALGERIA_LIGUE_2_GROUP_CONFIGS.map((g) => [g.labelAr, g]));

export interface AlgeriaWomenLigue2GroupConfig {
  branchId: string;
  regionKey: 'east' | 'center' | 'west';
  labelAr: string;
  labelLatin: string;
  shortTag: string;
  teamCount: number;
  promotionCount: number;
  relegationCount: number;
  order: number;
}

export const ALGERIA_WOMEN_LIGUE_2_GROUP_CONFIGS: readonly AlgeriaWomenLigue2GroupConfig[] = [
  {
    branchId: 'dz-women-ligue-2-east',
    regionKey: 'east',
    labelAr: 'الشرق',
    labelLatin: 'East Group',
    shortTag: 'DZW2E',
    teamCount: 9,
    promotionCount: 1,
    relegationCount: 1,
    order: 1,
  },
  {
    branchId: 'dz-women-ligue-2-center',
    regionKey: 'center',
    labelAr: 'الوسط',
    labelLatin: 'Center Group',
    shortTag: 'DZW2C',
    teamCount: 9,
    promotionCount: 1,
    relegationCount: 1,
    order: 2,
  },
  {
    branchId: 'dz-women-ligue-2-west',
    regionKey: 'west',
    labelAr: 'الغرب',
    labelLatin: 'West Group',
    shortTag: 'DZW2W',
    teamCount: 9,
    promotionCount: 1,
    relegationCount: 1,
    order: 3,
  },
];

export const ALGERIA_WOMEN_LIGUE_2_BRANCH_ID_BY_GROUP: Record<string, string> = Object.fromEntries(
  ALGERIA_WOMEN_LIGUE_2_GROUP_CONFIGS.map((g) => [g.labelAr, g.branchId])
);

export const ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS = new Set(
  ALGERIA_WOMEN_LIGUE_2_GROUP_CONFIGS.map((g) => g.branchId)
);

export interface AlgeriaLigue1StandingSeed {
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  nameAr: string;
  nameLatin: string;
}

/**
 * Algerian Ligue 1 Mobilis (2025/2026) — Final 30-match standings table (16 clubs)
 */
export const ALGERIA_LIGUE_1_STANDINGS: readonly AlgeriaLigue1StandingSeed[] = [
  { rank: 1, played: 30, won: 20, drawn: 5, lost: 5, scored: 41, conceded: 18, diff: 23, points: 65, nameAr: 'مولودية الجزائر', nameLatin: 'MC Alger' },
  { rank: 2, played: 30, won: 16, drawn: 7, lost: 7, scored: 40, conceded: 26, diff: 14, points: 55, nameAr: 'شبيبة الساورة', nameLatin: 'JS Saoura' },
  { rank: 3, played: 30, won: 14, drawn: 11, lost: 5, scored: 47, conceded: 24, diff: 23, points: 53, nameAr: 'شباب بلوزداد', nameLatin: 'CR Belouizdad' },
  { rank: 4, played: 30, won: 14, drawn: 7, lost: 9, scored: 36, conceded: 31, diff: 5, points: 49, nameAr: 'مولودية وهران', nameLatin: 'MC Oran' },
  { rank: 5, played: 30, won: 12, drawn: 9, lost: 9, scored: 35, conceded: 27, diff: 8, points: 45, nameAr: 'شبيبة القبائل', nameLatin: 'JS Kabylie' },
  { rank: 6, played: 30, won: 12, drawn: 9, lost: 9, scored: 33, conceded: 28, diff: 5, points: 45, nameAr: 'أولمبيك أقبو', nameLatin: 'Olympique Akbou' },
  { rank: 7, played: 30, won: 12, drawn: 8, lost: 10, scored: 32, conceded: 30, diff: 2, points: 44, nameAr: 'اتحاد خنشلة', nameLatin: 'USM Khenchela' },
  { rank: 8, played: 30, won: 11, drawn: 10, lost: 9, scored: 34, conceded: 29, diff: 5, points: 43, nameAr: 'النادي الرياضي القسنطيني', nameLatin: 'CS Constantine' },
  { rank: 9, played: 30, won: 11, drawn: 10, lost: 9, scored: 30, conceded: 28, diff: 2, points: 43, nameAr: 'نجم بن عكنون', nameLatin: 'ES Ben Aknoun' },
  { rank: 10, played: 30, won: 10, drawn: 9, lost: 11, scored: 31, conceded: 30, diff: 1, points: 39, nameAr: 'اتحاد الجزائر', nameLatin: 'USM Alger' },
  { rank: 11, played: 30, won: 10, drawn: 9, lost: 11, scored: 29, conceded: 31, diff: -2, points: 39, nameAr: 'وفاق سطيف', nameLatin: 'ES Sétif' },
  { rank: 12, played: 30, won: 10, drawn: 6, lost: 14, scored: 27, conceded: 35, diff: -8, points: 36, nameAr: 'مستقبل الرويسات', nameLatin: 'MB Rouissat' },
  { rank: 13, played: 30, won: 9, drawn: 7, lost: 14, scored: 26, conceded: 34, diff: -8, points: 34, nameAr: 'جمعيات الشلف', nameLatin: 'ASO Chlef' },
  { rank: 14, played: 30, won: 6, drawn: 6, lost: 18, scored: 24, conceded: 44, diff: -20, points: 24, nameAr: 'نادي بارادو', nameLatin: 'Paradou AC' },
  { rank: 15, played: 30, won: 4, drawn: 7, lost: 19, scored: 19, conceded: 45, diff: -26, points: 19, nameAr: 'ترجي مستغانم', nameLatin: 'ES Mostaganem' },
  { rank: 16, played: 30, won: 4, drawn: 5, lost: 21, scored: 18, conceded: 49, diff: -31, points: 17, nameAr: 'مولودية البيض', nameLatin: 'MC El Bayadh' },
];

export interface AlgeriaLigue2ClubSeed extends CuratedClubRecord {
  groupLabel: 'وسط شرق' | 'وسط غرب';
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
}

export interface AlgeriaWomenClubSeed extends CuratedClubRecord {
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  gender: 'women';
  lnffId?: string;
  logoUrl?: string;
}

export interface AlgeriaWomenLigue2ClubSeed extends CuratedClubRecord {
  groupLabel: 'الشرق' | 'الوسط' | 'الغرب';
  regionKey: 'east' | 'center' | 'west';
  gender: 'women';
  lnffId: string;
  logoUrl: string;
}

/**
 * Algerian Ligue 2 Mobilis (Men) — 2026/2027 (2 Separate Branch Divisions x 16 clubs = 32 clubs, P=11)
 */
export const ALGERIA_LIGUE_2_CLUBS: readonly AlgeriaLigue2ClubSeed[] = [
  // Branch 1: وسط شرق (Centre East)
  { groupLabel: 'وسط شرق', rank: 1, played: 11, won: 6, drawn: 2, lost: 3, scored: 14, conceded: 9, diff: 5, points: 20, nameAr: 'مولودية بجاية', nameLatin: 'MO Bejaia', shortCode: 'MOB', colorHex: '#15803D', stadiumAr: 'ملعب الوحدة المغاربية', stadiumLatin: 'Stade de lUnité Maghrébine', city: 'Béjaïa', foundedYear: 1954, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 2, played: 11, won: 6, drawn: 2, lost: 3, scored: 15, conceded: 9, diff: 6, points: 20, nameAr: 'نادي بارادو', nameLatin: 'Paradou AC', shortCode: 'PAC', colorHex: '#2563EB', stadiumAr: 'ملعب عمر بن رابح', stadiumLatin: 'Omar Benrabah Stadium', city: 'Algiers', foundedYear: 1994, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 3, played: 11, won: 5, drawn: 4, lost: 2, scored: 13, conceded: 10, diff: 3, points: 19, nameAr: 'شبيبة سكيكدة', nameLatin: 'JSM Skikda', shortCode: 'JSMS', colorHex: '#0F172A', stadiumAr: 'ملعب 20 أوت 1955 بسكيكدة', stadiumLatin: 'Stade 20 Août 1955 Skikda', city: 'Skikda', foundedYear: 1936, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 4, played: 11, won: 5, drawn: 3, lost: 3, scored: 13, conceded: 11, diff: 2, points: 18, nameAr: 'شبيبة عزازقة', nameLatin: 'JS Azazga', shortCode: 'JSA', colorHex: '#DC2626', stadiumAr: 'ملعب تيرساتين', stadiumLatin: 'Stade de Tirsatine', city: 'Azazga', foundedYear: 1946, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 5, played: 11, won: 5, drawn: 3, lost: 3, scored: 14, conceded: 8, diff: 6, points: 18, nameAr: 'اتحاد عنابة', nameLatin: 'USM Annaba', shortCode: 'USMAN', colorHex: '#DC2626', stadiumAr: 'ملعب 19 ماي 1956', stadiumLatin: 'Stade 19 Mai 1956', city: 'Annaba', foundedYear: 1983, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 6, played: 11, won: 5, drawn: 3, lost: 3, scored: 14, conceded: 12, diff: 2, points: 18, nameAr: 'مولودية شباب باتنة', nameLatin: 'MSP Batna', shortCode: 'MSPB', colorHex: '#15803D', stadiumAr: 'ملعب 1 نوفمبر 1954 بباتنة', stadiumLatin: 'Stade 1er Novembre 1954 Batna', city: 'Batna', foundedYear: 1962, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 7, played: 11, won: 5, drawn: 2, lost: 4, scored: 13, conceded: 10, diff: 3, points: 17, nameAr: 'نجم مقرة', nameLatin: 'NC Magra', shortCode: 'NCM', colorHex: '#1D4ED8', stadiumAr: 'ملعب الإخوة بوشليق', stadiumLatin: 'Stade des Frères Boucheligue', city: 'Magra', foundedYear: 1998, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 8, played: 11, won: 4, drawn: 4, lost: 3, scored: 9, conceded: 8, diff: 1, points: 16, nameAr: 'جمعية الخروب', nameLatin: 'AS Khroub', shortCode: 'ASK', colorHex: '#E11D48', stadiumAr: 'ملعب عابد حمداني', stadiumLatin: 'Stade Abed Hamdani', city: 'El Khroub', foundedYear: 1927, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 9, played: 11, won: 4, drawn: 4, lost: 3, scored: 11, conceded: 12, diff: -1, points: 16, nameAr: 'مولودية قسنطينة', nameLatin: 'MO Constantine', shortCode: 'MOC', colorHex: '#2563EB', stadiumAr: 'ملعب الشهيد حملاوي', stadiumLatin: 'Mohamed Hamlaoui Stadium', city: 'Constantine', foundedYear: 1939, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 10, played: 11, won: 4, drawn: 3, lost: 4, scored: 7, conceded: 8, diff: -1, points: 15, nameAr: 'نجم بني أولبان', nameLatin: 'NRB Beni Oulbene', shortCode: 'NRBBO', colorHex: '#0284C7', stadiumAr: 'ملعب حمو بوكفة ببني أولبان', stadiumLatin: 'Stade Hammou Boukouffa', city: 'Beni Oulbene', country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 11, played: 11, won: 4, drawn: 3, lost: 4, scored: 9, conceded: 12, diff: -3, points: 15, nameAr: 'اتحاد الشاوية', nameLatin: 'US Chaouia', shortCode: 'USC', colorHex: '#CA8A04', stadiumAr: 'ملعب حسونة زرداني', stadiumLatin: 'Stade Hassouna Zerdani', city: 'Oum El Bouaghi', foundedYear: 1936, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 12, played: 11, won: 3, drawn: 4, lost: 4, scored: 12, conceded: 13, diff: -1, points: 13, nameAr: 'نادي تلاغمة', nameLatin: 'NRB Teleghma', shortCode: 'NRBT', colorHex: '#1D4ED8', stadiumAr: 'ملعب بشير خبازة', stadiumLatin: 'Stade Bachir Khabaza', city: 'Teleghma', foundedYear: 1992, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 13, played: 11, won: 3, drawn: 3, lost: 5, scored: 6, conceded: 6, diff: 0, points: 12, nameAr: 'شباب باتنة', nameLatin: 'CA Batna', shortCode: 'CAB', colorHex: '#B91C1C', stadiumAr: 'ملعب 1 نوفمبر 1954 بباتنة', stadiumLatin: 'Stade 1er Novembre 1954 Batna', city: 'Batna', foundedYear: 1932, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 14, played: 11, won: 2, drawn: 4, lost: 5, scored: 5, conceded: 10, diff: -5, points: 10, nameAr: 'شبيبة جيجل', nameLatin: 'JSD Jijel', shortCode: 'JSDJ', colorHex: '#16A34A', stadiumAr: 'ملعب رويبح حسين', stadiumLatin: 'Stade Rouibah Hocine', city: 'Jijel', foundedYear: 1936, country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 15, played: 11, won: 2, drawn: 2, lost: 7, scored: 9, conceded: 16, diff: -7, points: 8, nameAr: 'اتحاد النزلة', nameLatin: 'IRB Nezla', shortCode: 'IRBN', colorHex: '#CA8A04', stadiumAr: 'ملعب النزلة البلدي', stadiumLatin: 'Stade Municipal de Nezla', city: 'Touggourt', country: 'Algeria' },
  { groupLabel: 'وسط شرق', rank: 16, played: 11, won: 1, drawn: 3, lost: 7, scored: 10, conceded: 20, diff: -10, points: 6, nameAr: 'شباب بني ثور', nameLatin: 'CR Beni Thour', shortCode: 'CRBT', colorHex: '#15803D', stadiumAr: 'ملعب 18 فبراير ورقلة', stadiumLatin: 'Stade 18 Février Ouargla', city: 'Ouargla', foundedYear: 1990, country: 'Algeria' },

  // Branch 2: وسط غرب (Centre West)
  { groupLabel: 'وسط غرب', rank: 1, played: 11, won: 8, drawn: 3, lost: 0, scored: 24, conceded: 6, diff: 18, points: 27, nameAr: 'غالي معسكر', nameLatin: 'GC Mascara', shortCode: 'GCM', colorHex: '#15803D', stadiumAr: 'ملعب الوحدة الإفريقية', stadiumLatin: 'Stade de lUnité Africaine', city: 'Mascara', foundedYear: 1925, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 2, played: 11, won: 8, drawn: 3, lost: 0, scored: 18, conceded: 4, diff: 14, points: 27, nameAr: 'اتحاد البليدة', nameLatin: 'USM Blida', shortCode: 'USMB', colorHex: '#16A34A', stadiumAr: 'ملعب مصطفى تشاكر', stadiumLatin: 'Stade Mustapha Tchaker', city: 'Blida', foundedYear: 1932, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 3, played: 11, won: 7, drawn: 2, lost: 2, scored: 21, conceded: 6, diff: 15, points: 23, nameAr: 'رائد القبة', nameLatin: 'RC Kouba', shortCode: 'RCK', colorHex: '#15803D', stadiumAr: 'ملعب محمد بن حداد', stadiumLatin: 'Stade Mohamed Benhaddad', city: 'Algiers', foundedYear: 1945, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 4, played: 11, won: 5, drawn: 4, lost: 2, scored: 14, conceded: 10, diff: 4, points: 19, nameAr: 'ترجي مستغانم', nameLatin: 'ES Mostaganem', shortCode: 'ESM', colorHex: '#15803D', stadiumAr: 'ملعب محمد بن سعيد', stadiumLatin: 'Mohamed Bensaïd Stadium', city: 'Mostaganem', foundedYear: 1940, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 5, played: 11, won: 5, drawn: 3, lost: 3, scored: 11, conceded: 11, diff: 0, points: 18, nameAr: 'مولودية سعيدة', nameLatin: 'MC Saida', shortCode: 'MCS', colorHex: '#B91C1C', stadiumAr: 'ملعب 13 أبريل 1958', stadiumLatin: 'Stade 13 Avril 1958', city: 'Saïda', foundedYear: 1947, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 6, played: 11, won: 5, drawn: 3, lost: 3, scored: 13, conceded: 11, diff: 2, points: 18, nameAr: 'اتحاد الحراش', nameLatin: 'USM El Harrach', shortCode: 'USMH', colorHex: '#CA8A04', stadiumAr: 'ملعب 1 نوفمبر 1954 بالمحمدية', stadiumLatin: 'Stade 1er Novembre 1954 El Harrach', city: 'Algiers', foundedYear: 1935, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 7, played: 11, won: 5, drawn: 2, lost: 4, scored: 10, conceded: 11, diff: -1, points: 17, nameAr: 'اتحاد سيدي امحمد بن علي', nameLatin: 'IRBSMB', shortCode: 'IRBSM', colorHex: '#B91C1C', stadiumAr: 'ملعب عدة مختاري', stadiumLatin: 'Stade Adda Mokhtari', city: 'Relizane', country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 8, played: 11, won: 4, drawn: 4, lost: 3, scored: 15, conceded: 8, diff: 7, points: 16, nameAr: 'جمعية وهران', nameLatin: 'ASM Oran', shortCode: 'ASMO', colorHex: '#15803D', stadiumAr: 'ملعب الحبيب بوعقل', stadiumLatin: 'Stade Habib Bouakeul', city: 'Oran', foundedYear: 1933, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 9, played: 11, won: 4, drawn: 3, lost: 4, scored: 10, conceded: 11, diff: -1, points: 15, nameAr: 'نجم القليعة', nameLatin: 'ESM Kolea', shortCode: 'ESMK', colorHex: '#16A34A', stadiumAr: 'ملعب محمد موازر بالقليعة', stadiumLatin: 'Stade Mohamed Mouazar Kolea', city: 'Koléa', foundedYear: 1946, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 10, played: 11, won: 3, drawn: 4, lost: 4, scored: 9, conceded: 16, diff: -7, points: 13, nameAr: 'نصر حسين داي', nameLatin: 'NA Hussein Dey', shortCode: 'NAHD', colorHex: '#DC2626', stadiumAr: 'ملعب 20 أوت 1955 بالعاصمة', stadiumLatin: 'Stade 20 Août 1955 Algiers', city: 'Algiers', foundedYear: 1947, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 11, played: 11, won: 2, drawn: 4, lost: 5, scored: 8, conceded: 12, diff: -4, points: 10, nameAr: 'وداد مستغانم', nameLatin: 'WA Mostaganem', shortCode: 'WAM', colorHex: '#DC2626', stadiumAr: 'ملعب محمد بن سعيد', stadiumLatin: 'Mohamed Bensaïd Stadium', city: 'Mostaganem', foundedYear: 1945, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 12, played: 11, won: 2, drawn: 4, lost: 5, scored: 7, conceded: 13, diff: -6, points: 10, nameAr: 'وداد تلمسان', nameLatin: 'WA Tlemcen', shortCode: 'WAT', colorHex: '#1D4ED8', stadiumAr: 'ملعب العقيد لطفي', stadiumLatin: 'Stade Akid Lotfi', city: 'Tlemcen', foundedYear: 1962, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 13, played: 11, won: 2, drawn: 4, lost: 5, scored: 12, conceded: 11, diff: 1, points: 10, nameAr: 'شبيبة تيارت', nameLatin: 'JSM Tiaret', shortCode: 'JSMT', colorHex: '#1D4ED8', stadiumAr: 'ملعب قايد أحمد', stadiumLatin: 'Stade Ahmed Kaïd', city: 'Tiaret', foundedYear: 1943, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 14, played: 11, won: 1, drawn: 4, lost: 6, scored: 7, conceded: 13, diff: -6, points: 7, nameAr: 'أمل الأربعاء', nameLatin: 'RC Arbaa', shortCode: 'RCA', colorHex: '#0284C7', stadiumAr: 'ملعب إسماعيل مخلوف', stadiumLatin: 'Stade Ismaïl Makhlouf', city: 'Larbaâ', foundedYear: 1941, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 15, played: 11, won: 1, drawn: 4, lost: 6, scored: 6, conceded: 13, diff: -7, points: 7, nameAr: 'مولودية البيض', nameLatin: 'MC El Bayadh', shortCode: 'MCEB', colorHex: '#1D4ED8', stadiumAr: 'ملعب زكرياء مجدوب', stadiumLatin: 'Zakaria Medjdoub Stadium', city: 'El Bayadh', foundedYear: 1936, country: 'Algeria' },
  { groupLabel: 'وسط غرب', rank: 16, played: 11, won: 1, drawn: 1, lost: 9, scored: 4, conceded: 33, diff: -29, points: 4, nameAr: 'شبيبة تاغيت', nameLatin: 'JRB Taghit', shortCode: 'JRBT', colorHex: '#15803D', stadiumAr: 'ملعب تاغيت البلدي', stadiumLatin: 'Stade Communal de Taghit', city: 'Taghit', country: 'Algeria' },
];

/**
 * Algerian Women's First Division (القسم الأول الجزائري نساء) — 2026/2027 (14 clubs, P=9)
 * Strictly kept gender='women' so clubs sharing names with men's clubs never merge.
 */
export const ALGERIA_WOMEN_LIGUE_1_CLUBS: readonly AlgeriaWomenClubSeed[] = [
  { lnffId: 'D1_1', logoUrl: 'https://live.lnff.dz/uploads/logo_69c967967827e.png', rank: 1, played: 9, won: 9, drawn: 0, lost: 0, scored: 35, conceded: 3, diff: 32, points: 27, gender: 'women', nameAr: 'فتيات أقبو', nameLatin: 'CF Akbou', shortCode: 'CFA', colorHex: '#0284C7', stadiumAr: 'ملعب 1 نوفمبر 1954 بأقبو', stadiumLatin: 'Stade 1er Novembre 1954 Akbou', city: 'Akbou', foundedYear: 2010, country: 'Algeria' },
  { lnffId: 'D1_3', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca87c23f700.png', rank: 2, played: 9, won: 8, drawn: 0, lost: 1, scored: 40, conceded: 4, diff: 36, points: 24, gender: 'women', nameAr: 'شبيبة القبائل', nameLatin: 'JS Kabylie', shortCode: 'JSK', colorHex: '#15803D', stadiumAr: 'ملعب حسين آيت أحمد', stadiumLatin: 'Hocine Ait Ahmed Stadium', city: 'Tizi Ouzou', foundedYear: 1946, country: 'Algeria' },
  { lnffId: 'D1_2', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca872594ee1.png', rank: 3, played: 9, won: 7, drawn: 0, lost: 2, scored: 28, conceded: 5, diff: 23, points: 21, gender: 'women', nameAr: 'آفاق غليزان', nameLatin: 'Afak Relizane', shortCode: 'AFAK', colorHex: '#047857', stadiumAr: 'ملعب طاهر زوغاري', stadiumLatin: 'Stade Tahar Zoughari', city: 'Relizane', foundedYear: 1995, country: 'Algeria' },
  { lnffId: 'C_6abd883a7f399', logoUrl: 'https://live.lnff.dz/uploads/logo_6abd883a7f149.png', rank: 4, played: 9, won: 7, drawn: 0, lost: 2, scored: 25, conceded: 5, diff: 20, points: 21, gender: 'women', nameAr: 'وفاق أعالي سطيف', nameLatin: 'CEAS Setif', shortCode: 'CEAS', colorHex: '#0F172A', stadiumAr: 'ملعب محمد قصاب', stadiumLatin: 'Stade Mohamed Guessab', city: 'Sétif', country: 'Algeria' },
  { lnffId: 'C_6a8d8d78d302a', logoUrl: 'https://live.lnff.dz/uploads/logo_6a8d8d78d2edf.png', rank: 5, played: 9, won: 6, drawn: 1, lost: 2, scored: 20, conceded: 7, diff: 13, points: 19, gender: 'women', nameAr: 'مولودية وهران', nameLatin: 'MC Oran', shortCode: 'MCO', colorHex: '#E11D48', stadiumAr: 'ملعب الحبيب بوعقل', stadiumLatin: 'Stade Habib Bouakeul', city: 'Oran', foundedYear: 1917, country: 'Algeria' },
  { lnffId: 'D1_5', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca8785896c6.png', rank: 6, played: 9, won: 4, drawn: 2, lost: 3, scored: 12, conceded: 10, diff: 2, points: 14, gender: 'women', nameAr: 'شباب بلوزداد', nameLatin: 'CR Belouizdad', shortCode: 'CRB', colorHex: '#DC2626', stadiumAr: 'ملعب 20 أوت 1955', stadiumLatin: 'Stade 20 Août 1955', city: 'Algiers', foundedYear: 1962, country: 'Algeria' },
  { lnffId: 'D1_8', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca8874c62b5.png', rank: 7, played: 9, won: 3, drawn: 2, lost: 4, scored: 8, conceded: 23, diff: -15, points: 11, gender: 'women', nameAr: 'الجزائر الوسطى', nameLatin: 'Ase Alger Centre', shortCode: 'ASEAC', colorHex: '#1D4ED8', stadiumAr: 'ملعب الأبيار البلدي', stadiumLatin: 'Stade Communal El Biar', city: 'Algiers', foundedYear: 1997, country: 'Algeria' },
  { lnffId: 'D1_6', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca8804ed558.png', rank: 8, played: 9, won: 3, drawn: 1, lost: 5, scored: 9, conceded: 18, diff: -9, points: 10, gender: 'women', nameAr: 'النادي الرياضي القسنطيني', nameLatin: 'CS Constantine', shortCode: 'CSC', colorHex: '#047857', stadiumAr: 'ملعب بن عبد المالك رمضان', stadiumLatin: 'Stade Benabdelmalek Ramdane', city: 'Constantine', foundedYear: 1898, country: 'Algeria' },
  { lnffId: 'C_6a8d8d5ebd150', logoUrl: 'https://live.lnff.dz/uploads/logo_6aecf858cb812.png', rank: 9, played: 9, won: 3, drawn: 1, lost: 5, scored: 8, conceded: 19, diff: -11, points: 10, gender: 'women', nameAr: 'اتحاد الجزائر', nameLatin: 'USM Alger', shortCode: 'USMA', colorHex: '#B91C1C', stadiumAr: 'ملعب عمر حمادي', stadiumLatin: 'Stade Omar Hamadi', city: 'Algiers', foundedYear: 1937, country: 'Algeria' },
  { lnffId: 'D1_4', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca87648eb04.png', rank: 10, played: 9, won: 2, drawn: 2, lost: 5, scored: 9, conceded: 17, diff: -8, points: 8, gender: 'women', nameAr: 'فتيات الخروب', nameLatin: 'JF Khroub', shortCode: 'JFK', colorHex: '#15803D', stadiumAr: 'ملعب عابد حمداني', stadiumLatin: 'Stade Abed Hamdani', city: 'El Khroub', foundedYear: 2012, country: 'Algeria' },
  { lnffId: 'D1_9', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca889dedbae.png', rank: 11, played: 9, won: 1, drawn: 3, lost: 5, scored: 7, conceded: 20, diff: -13, points: 6, gender: 'women', nameAr: 'اتحاد بسكرة', nameLatin: 'US Biskra', shortCode: 'USB', colorHex: '#15803D', stadiumAr: 'ملعب 18 فبراير بالعالية', stadiumLatin: 'Stade 18 Février El Alia', city: 'Biskra', foundedYear: 1934, country: 'Algeria' },
  { lnffId: 'C_6a8d8d3c58b16', logoUrl: 'https://live.lnff.dz/uploads/logo_6a8d8d3c58a00.png', rank: 12, played: 9, won: 1, drawn: 3, lost: 5, scored: 6, conceded: 24, diff: -18, points: 6, gender: 'women', nameAr: 'مولودية الجزائر', nameLatin: 'MC Alger', shortCode: 'MCA', colorHex: '#066839', stadiumAr: 'ملعب 5 جويلية 1962', stadiumLatin: 'Stade 5 Juillet 1962', city: 'Algiers', foundedYear: 1921, country: 'Algeria' },
  { lnffId: 'C_6abfa07855c80', logoUrl: 'https://live.lnff.dz/uploads/logo_6abfa07855a77.png', rank: 13, played: 9, won: 2, drawn: 0, lost: 7, scored: 5, conceded: 28, diff: -23, points: 6, gender: 'women', nameAr: 'شبيبة الساورة', nameLatin: 'JS Saoura', shortCode: 'JSS', colorHex: '#16A34A', stadiumAr: 'ملعب 20 أوت 1955 ببشار', stadiumLatin: 'Stade 20 Août 1955 Béchar', city: 'Béchar', foundedYear: 2008, country: 'Algeria' },
  { lnffId: 'D1_10', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca88e64ea5d.png', rank: 14, played: 9, won: 0, drawn: 1, lost: 8, scored: 4, conceded: 33, diff: -29, points: 1, gender: 'women', nameAr: 'نادي بجاية', nameLatin: 'FC Bejaia', shortCode: 'FCB', colorHex: '#0284C7', stadiumAr: 'ملعب الناصرية ببجاية', stadiumLatin: 'Stade Communal de Naceria', city: 'Béjaïa', foundedYear: 1995, country: 'Algeria' },
];

/**
 * Algerian Women's Second Division (القسم الثاني الجزائري نساء) — 3 Regional Groups x 9 clubs = 27 clubs
 * Verified directly from live.lnff.dz (gender='women' strict isolation).
 */
export const ALGERIA_WOMEN_LIGUE_2_CLUBS: readonly AlgeriaWomenLigue2ClubSeed[] = [
  // East Group (الشرق - 9 clubs)
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D1_11', nameAr: 'أتلتيك قالمة (سيدات)', nameLatin: 'ARG Guelma Women', shortCode: 'ARG', colorHex: '#DC2626', city: 'Guelma', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca892bc576a.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D1_12', nameAr: 'إكسل سبور باتنة (سيدات)', nameLatin: 'ALSB Batna Women', shortCode: 'ALSB', colorHex: '#0284C7', city: 'Batna', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_69ca896e955c7.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'C_6a8ceabed0ae8', nameAr: 'مجد باتنة (سيدات)', nameLatin: 'CMB Batna Women', shortCode: 'CMB', colorHex: '#15803D', city: 'Batna', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_6a8ceabed09af.jpg' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'C_6ab04ca678d6e', nameAr: 'اتحاد مدينة خنشلة (سيدات)', nameLatin: 'USMK Khenchela Women', shortCode: 'USMK', colorHex: '#0F172A', city: 'Khenchela', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_6ab04ca678bfd.jpg' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D2_3633df5d', nameAr: 'نجم ر. تبسة (سيدات)', nameLatin: 'ARTSF Tebessa Women', shortCode: 'ARTSF', colorHex: '#B91C1C', city: 'Tébessa', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792685563684.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D2_fc42bb13', nameAr: 'أمل برج بوعريريج (سيدات)', nameLatin: 'ABBA Bordj Bou Arreridj Women', shortCode: 'ABBA', colorHex: '#CA8A04', city: 'Bordj Bou Arréridj', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792685563350.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D2_c6bbb68a', nameAr: 'شباب تماسين (سيدات)', nameLatin: 'CRAT Temacine Women', shortCode: 'CRAT', colorHex: '#16A34A', city: 'Temacine', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792685563514.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D2_722f72ca', nameAr: 'وفاق سطيف (سيدات)', nameLatin: 'ES Setif Women', shortCode: 'ESS', colorHex: '#1E293B', city: 'Sétif', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792685563556.png' },
  { groupLabel: 'الشرق', regionKey: 'east', gender: 'women', lnffId: 'D2_7c526239', nameAr: 'مستقبل الرويسات (سيدات)', nameLatin: 'MB Rouissat Women', shortCode: 'MBR', colorHex: '#0D9488', city: 'Ouargla', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792685563907.png' },

  // Center Group (الوسط - 9 clubs)
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'C_6ab7c104d4b0a', nameAr: 'إنفلات بجاية (سيدات)', nameLatin: 'ASEB Bejaia Women', shortCode: 'ASEB', colorHex: '#1D4ED8', city: 'Béjaïa', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_6ab7c104d46fc.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_92a327be', nameAr: 'شباب الأبيار (سيدات)', nameLatin: 'JSEB El Biar Women', shortCode: 'JSEB', colorHex: '#0284C7', city: 'Algiers', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526812.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_7af369f9', nameAr: 'نادي مولودية البويرة (سيدات)', nameLatin: 'NEB Bouira Women', shortCode: 'NEB', colorHex: '#15803D', city: 'Bouira', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526173.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_0eb19af4', nameAr: 'نجم بن عكنون (سيدات)', nameLatin: 'ESBA Ben Aknoun Women', shortCode: 'ESBA', colorHex: '#991B1B', city: 'Algiers', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526154.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_3a65a1d8', nameAr: 'نجم تيزي وزو (سيدات)', nameLatin: 'ASD Tizi Ouzou Women', shortCode: 'ASD', colorHex: '#16A34A', city: 'Tizi Ouzou', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526239.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_ec95de60', nameAr: 'نادي أمل مشدالة (سيدات)', nameLatin: 'OM Mchedallah Women', shortCode: 'OM', colorHex: '#DC2626', city: 'Mchedallah', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526541.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_d555e112', nameAr: 'جمعية سوق الإثنين (سيدات)', nameLatin: 'AESS Souk El Tenine Women', shortCode: 'AESS', colorHex: '#047857', city: 'Béjaïa', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526133.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_cc94dcac', nameAr: 'أولمبيك أقبو (سيدات)', nameLatin: 'OA Akbou Women', shortCode: 'OA', colorHex: '#0284C7', city: 'Akbou', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526560.png' },
  { groupLabel: 'الوسط', regionKey: 'center', gender: 'women', lnffId: 'D2_2a8a4781', nameAr: 'فتيات ن. بومرداس (سيدات)', nameLatin: 'CFNB Boumerdes Women', shortCode: 'CFNB', colorHex: '#CA8A04', city: 'Boumerdès', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792684526412.png' },

  // West Group (الغرب - 9 clubs)
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'C_6ab12c8d57f1f', nameAr: 'فتيات بلعباس (سيدات)', nameLatin: 'FCBA Sidi Bel Abbes Women', shortCode: 'FCBA', colorHex: '#15803D', city: 'Sidi Bel Abbès', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_6ab12c8d57dd8.jpg' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'C_6ab7cac119f06', nameAr: 'شباب عين تموشنت الذئاب الحمراء (سيدات)', nameLatin: 'CRT Ain Temouchent Women', shortCode: 'CRT', colorHex: '#DC2626', city: 'Aïn Témouchent', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_6ab7cac119aba.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_7b31492e', nameAr: 'مولودية وهران ب (سيدات)', nameLatin: 'MABO Oran Women', shortCode: 'MABO', colorHex: '#E11D48', city: 'Oran', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246474.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_d99e1b49', nameAr: 'نادي أدرار (سيدات)', nameLatin: 'ECAFF Adrar Women', shortCode: 'ECAFF', colorHex: '#CA8A04', city: 'Adrar', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246985.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_8c5176e7', nameAr: 'هلال تنس (سيدات)', nameLatin: 'CFT Tenes Women', shortCode: 'CFT', colorHex: '#0284C7', city: 'Ténès', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246895.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_f082e716', nameAr: 'جمعية و. تيارت (سيدات)', nameLatin: 'APDSF Tiaret Women', shortCode: 'APDSF', colorHex: '#1D4ED8', city: 'Tiaret', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246746.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_a7858fcd', nameAr: 'جمعيات الشلف (سيدات)', nameLatin: 'ASO Chlef Women', shortCode: 'ASO', colorHex: '#B91C1C', city: 'Chlef', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246377.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_6ecefa45', nameAr: 'جمعية أمل تيارت (سيدات)', nameLatin: 'DST Tiaret Women', shortCode: 'DST', colorHex: '#0F172A', city: 'Tiaret', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246312.png' },
  { groupLabel: 'الغرب', regionKey: 'west', gender: 'women', lnffId: 'D2_1550c76f', nameAr: 'مولودية عين الأربعاء (سيدات)', nameLatin: 'CSAMCA Ain El Arba Women', shortCode: 'CSAMCA', colorHex: '#16A34A', city: 'Aïn El Arba', country: 'Algeria', logoUrl: 'https://live.lnff.dz/uploads/logo_1792682246196.png' },
];

export interface AlgeriaRegionalBranchSpec {
  id: string;
  divisionKey: string;
  nameAr: string;
  nameLatin: string;
  shortTag: string;
  teamCount: number;
  order: number;
}

export interface AlgeriaRegionalAssociationSpec {
  folderId: string;
  sourceId:
    | 'lrf_ouargla'
    | 'lrf_alger'
    | 'lrf_blida'
    | 'lrf_batna'
    | 'lrf_annaba'
    | 'lrf_oran'
    | 'lrf_saida';
  nameAr: string;
  nameLatin: string;
  shortTag: string;
  websiteUrl: string;
  order: number;
  branches: readonly AlgeriaRegionalBranchSpec[];
}

export const ALGERIA_REGIONAL_ASSOCIATIONS: readonly AlgeriaRegionalAssociationSpec[] = [
  {
    folderId: 'dz-lrf-ouargla',
    sourceId: 'lrf_ouargla',
    nameAr: 'الرابطة الجهوية ورقلة',
    nameLatin: 'LRF Ouargla',
    shortTag: 'LRFO',
    websiteUrl: 'https://www.lrfouargla.com/ar/calendar',
    order: 1,
    branches: [
      { id: 'dz-lrf-ouargla-r1-a', divisionKey: '4376', nameAr: 'الجهوي الأول - المجموعة أ', nameLatin: 'Régional 1 - Groupe A', shortTag: 'OR1A', teamCount: 14, order: 1 },
      { id: 'dz-lrf-ouargla-r1-b', divisionKey: '4377', nameAr: 'الجهوي الأول - المجموعة ب', nameLatin: 'Régional 1 - Groupe B', shortTag: 'OR1B', teamCount: 14, order: 2 },
      { id: 'dz-lrf-ouargla-r2-1', divisionKey: '4378', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'OR2A', teamCount: 16, order: 3 },
      { id: 'dz-lrf-ouargla-r2-2', divisionKey: '4379', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'OR2B', teamCount: 16, order: 4 },
      { id: 'dz-lrf-ouargla-r2-3', divisionKey: '4381', nameAr: 'الجهوي الثاني - المجموعة ج', nameLatin: 'Régional 2 - Groupe C', shortTag: 'OR2C', teamCount: 16, order: 5 },
      { id: 'dz-lrf-ouargla-r2-4', divisionKey: '4382', nameAr: 'الجهوي الثاني - المجموعة د أ', nameLatin: 'Régional 2 - Groupe D-A', shortTag: 'OR2DA', teamCount: 8, order: 6 },
      { id: 'dz-lrf-ouargla-r2-5', divisionKey: '4383', nameAr: 'الجهوي الثاني - المجموعة د 2', nameLatin: 'Régional 2 - Groupe D-2', shortTag: 'OR2D2', teamCount: 8, order: 7 },
      { id: 'dz-lrf-ouargla-r2-6', divisionKey: '4384', nameAr: 'الجهوي الثاني - المجموعة د 3', nameLatin: 'Régional 2 - Groupe D-3', shortTag: 'OR2D3', teamCount: 8, order: 8 },
      { id: 'dz-lrf-ouargla-r2-7', divisionKey: '4385', nameAr: 'الجهوي الثاني - المجموعة د 4', nameLatin: 'Régional 2 - Groupe D-4', shortTag: 'OR2D4', teamCount: 8, order: 9 },
    ],
  },
  {
    folderId: 'dz-lrf-alger',
    sourceId: 'lrf_alger',
    nameAr: 'الرابطة الجهوية الجزائر',
    nameLatin: 'LRF Alger',
    shortTag: 'LRFA',
    websiteUrl: 'https://www.lrfalger.dz/ar/calendar',
    order: 2,
    branches: [
      { id: 'dz-lrf-alger-r1', divisionKey: '4298', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'ALR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-alger-r2-a', divisionKey: '4299', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'AL2A', teamCount: 16, order: 2 },
      { id: 'dz-lrf-alger-r2-b', divisionKey: '4300', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'AL2B', teamCount: 16, order: 3 },
      { id: 'dz-lrf-alger-r2-c', divisionKey: '4301', nameAr: 'الجهوي الثاني - المجموعة ج', nameLatin: 'Régional 2 - Groupe C', shortTag: 'AL2C', teamCount: 16, order: 4 },
    ],
  },
  {
    folderId: 'dz-lrf-blida',
    sourceId: 'lrf_blida',
    nameAr: 'الرابطة الجهوية البليدة',
    nameLatin: 'LRF Blida',
    shortTag: 'LRFB',
    websiteUrl: 'https://www.lrf-blida.dz/calendar',
    order: 3,
    branches: [
      { id: 'dz-lrf-blida-r1', divisionKey: 'r1', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'BLR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-blida-r2-a', divisionKey: 'r2a', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'BL2A', teamCount: 16, order: 2 },
      { id: 'dz-lrf-blida-r2-b', divisionKey: 'r2b', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'BL2B', teamCount: 16, order: 3 },
    ],
  },
  {
    folderId: 'dz-lrf-batna',
    sourceId: 'lrf_batna',
    nameAr: 'الرابطة الجهوية باتنة',
    nameLatin: 'LRF Batna',
    shortTag: 'LRFBT',
    websiteUrl: 'https://www.lrf-batna.org/fr/calendar',
    order: 4,
    branches: [
      { id: 'dz-lrf-batna-r1', divisionKey: '4260', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'BTR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-batna-r2-1', divisionKey: '4261', nameAr: 'الجهوي الثاني - المجموعة 1', nameLatin: 'Régional 2 - Groupe 1', shortTag: 'BT21', teamCount: 16, order: 2 },
      { id: 'dz-lrf-batna-r2-2', divisionKey: '4262', nameAr: 'الجهوي الثاني - المجموعة 2', nameLatin: 'Régional 2 - Groupe 2', shortTag: 'BT22', teamCount: 16, order: 3 },
    ],
  },
  {
    folderId: 'dz-lrf-annaba',
    sourceId: 'lrf_annaba',
    nameAr: 'الرابطة الجهوية عنابة',
    nameLatin: 'LRF Annaba',
    shortTag: 'LRFAN',
    websiteUrl: 'https://www.lrf-annaba.org/',
    order: 5,
    branches: [
      { id: 'dz-lrf-annaba-r1', divisionKey: 'regionale-1', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'ANR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-annaba-r2-a', divisionKey: 'regionale-2-a', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'AN2A', teamCount: 16, order: 2 },
      { id: 'dz-lrf-annaba-r2-b', divisionKey: 'regionale-2-b', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'AN2B', teamCount: 16, order: 3 },
    ],
  },
  {
    folderId: 'dz-lrf-oran',
    sourceId: 'lrf_oran',
    nameAr: 'الرابطة الجهوية وهران',
    nameLatin: 'LRF Oran',
    shortTag: 'LRFOR',
    websiteUrl: 'https://www.lrf-oran.com/championnat/calendrier.php?d=3',
    order: 6,
    branches: [
      { id: 'dz-lrf-oran-r1', divisionKey: '1', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'ORR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-oran-r2-a', divisionKey: '2', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'OR2A', teamCount: 16, order: 2 },
      { id: 'dz-lrf-oran-r2-b', divisionKey: '3', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'OR2B', teamCount: 16, order: 3 },
    ],
  },
  {
    folderId: 'dz-lrf-saida',
    sourceId: 'lrf_saida',
    nameAr: 'الرابطة الجهوية سعيدة',
    nameLatin: 'LRF Saïda',
    shortTag: 'LRFS',
    websiteUrl: 'https://www.lrf-saida.dz/ar/calendar',
    order: 7,
    branches: [
      { id: 'dz-lrf-saida-r1', divisionKey: '1681', nameAr: 'القسم الجهوي الأول', nameLatin: 'Régional 1', shortTag: 'SDR1', teamCount: 16, order: 1 },
      { id: 'dz-lrf-saida-r2-a', divisionKey: '1770', nameAr: 'الجهوي الثاني - المجموعة أ', nameLatin: 'Régional 2 - Groupe A', shortTag: 'SD2A', teamCount: 16, order: 2 },
      { id: 'dz-lrf-saida-r2-b', divisionKey: '1771', nameAr: 'الجهوي الثاني - المجموعة ب', nameLatin: 'Régional 2 - Groupe B', shortTag: 'SD2B', teamCount: 16, order: 3 },
    ],
  },
];

export const ALGERIA_REGIONAL_BRANCH_IDS = new Set<string>(
  ALGERIA_REGIONAL_ASSOCIATIONS.flatMap((assoc) => assoc.branches.map((b) => b.id))
);

export function buildAlgeriaRegionalCategories(
  season: string = ALGERIA_REGIONAL_SEASON
): CategoryNode[] {
  const footballRules = {
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    allowDraws: true,
  };

  const nodes: CategoryNode[] = [
    {
      id: ALGERIA_REGIONAL_LEAGUES_FOLDER_ID,
      parentId: 'fb-country-algeria',
      sportType: 'football',
      nameAr: 'الرابطات الجهوية لكرة القدم',
      nameLatin: 'Regional Football Leagues (LRF)',
      kind: 'folder',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      logoUrl: makeCompetitionLogoUrl('LRF', 'league'),
      order: 6,
      rulesConfig: footballRules,
    },
  ];

  for (const assoc of ALGERIA_REGIONAL_ASSOCIATIONS) {
    nodes.push({
      id: assoc.folderId,
      parentId: ALGERIA_REGIONAL_LEAGUES_FOLDER_ID,
      sportType: 'football',
      nameAr: assoc.nameAr,
      nameLatin: assoc.nameLatin,
      kind: 'folder',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      logoUrl: makeCompetitionLogoUrl(assoc.shortTag, 'league'),
      order: assoc.order,
      externalIds: { 'dz-source': assoc.sourceId },
      rulesConfig: footballRules,
    });

    for (const br of assoc.branches) {
      nodes.push({
        id: br.id,
        parentId: assoc.folderId,
        sportType: 'football',
        nameAr: br.nameAr,
        nameLatin: br.nameLatin,
        kind: 'league',
        competitionFormat: 'league',
        competitionScope: 'club',
        country: 'Algeria',
        federation: 'caf',
        gender: 'men',
        genderCategory: 'men',
        season,
        teamCount: br.teamCount,
        promotionCount: 1,
        relegationCount: 2,
        logoUrl: makeCompetitionLogoUrl(br.shortTag, 'league'),
        order: br.order,
        externalIds: {
          'dz-source': assoc.sourceId,
          'dz-division': br.divisionKey,
        },
        rulesConfig: footballRules,
      });
    }
  }

  return nodes;
}

