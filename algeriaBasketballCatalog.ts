import type { CuratedClubRecord } from './curatedFootballClubsExtra';
import type { CategoryNode, MatchItem, Team } from '../types/dzsport';
import { getCanonicalClubKey, normalizeArabicText } from '../utils/standingsEngine';
import { makeCompetitionLogoUrl } from './seedCatalog';

export const ALGERIA_BBALL_SEASON = '2026/2027';
export const ALGERIA_BBALL_SUPER_DIV_ID = 'bball-algeria-league';
export const ALGERIA_BBALL_DN1_MEN_FOLDER_ID = 'bball-dz-dn1-men';
export const ALGERIA_BBALL_DN1_MEN_A_ID = 'bball-dz-dn1-men-a';
export const ALGERIA_BBALL_DN1_MEN_B_ID = 'bball-dz-dn1-men-b';
export const ALGERIA_BBALL_DN1_WOMEN_ID = 'bball-dz-dn1-women';

export interface AlgeriaBasketballGroupConfig {
  branchId: string;
  code: 'sup' | 'd1a' | 'd1b' | 'dn1w';
  labelAr: string;
  labelLatin: string;
  shortTag: string;
  gender: 'men' | 'women';
  teamCount: number;
  order: number;
}

export const ALGERIA_BBALL_DN1_MEN_BRANCH_CONFIGS: readonly AlgeriaBasketballGroupConfig[] = [
  {
    branchId: ALGERIA_BBALL_DN1_MEN_A_ID,
    code: 'd1a',
    labelAr: 'المجموعة أ (وسط - شرق)',
    labelLatin: 'Groupe A (Centre-Est)',
    shortTag: 'BBD1A',
    gender: 'men',
    teamCount: 10,
    order: 1,
  },
  {
    branchId: ALGERIA_BBALL_DN1_MEN_B_ID,
    code: 'd1b',
    labelAr: 'المجموعة ب (وسط - غرب)',
    labelLatin: 'Groupe B (Centre-Ouest)',
    shortTag: 'BBD1B',
    gender: 'men',
    teamCount: 10,
    order: 2,
  },
];

export const ALGERIA_BBALL_BRANCH_IDS = new Set<string>([
  ALGERIA_BBALL_DN1_MEN_A_ID,
  ALGERIA_BBALL_DN1_MEN_B_ID,
]);

export interface AlgeriaBasketballClubSeed extends CuratedClubRecord {
  fabbCode: string;
  gender: 'men' | 'women';
}

export const ALGERIA_BBALL_SUPER_DIV_CLUBS: readonly AlgeriaBasketballClubSeed[] = [
  { fabbCode: 'CMO', gender: 'men', nameAr: 'شباب مرجان وهران (سلة)', nameLatin: 'CM Oran Basketball', shortCode: 'CMO', colorHex: '#DC2626', stadiumAr: 'قصر الرياضات حمو بوتليليس', stadiumLatin: 'Palais des Sports Hamou Boutlélis', city: 'Oran', country: 'Algeria' },
  { fabbCode: 'MCA', gender: 'men', nameAr: 'مولودية الجزائر (سلة)', nameLatin: 'MC Alger Basketball', shortCode: 'MCAB', colorHex: '#066839', stadiumAr: 'قاعة حرشة حسان', stadiumLatin: 'Salle Harcha Hacène', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'WOB', gender: 'men', nameAr: 'وداد بوفاريك', nameLatin: 'WO Boufarik', shortCode: 'WOB', colorHex: '#EA580C', stadiumAr: 'قاعة موسى شرف', stadiumLatin: 'Salle Moussa Charef', city: 'Boufarik', country: 'Algeria' },
  { fabbCode: 'USMB', gender: 'men', nameAr: 'اتحاد البليدة (سلة)', nameLatin: 'USM Blida Basketball', shortCode: 'USMB', colorHex: '#15803D', stadiumAr: 'قاعة مصطفى تشاكر', stadiumLatin: 'Salle Mustapha Tchaker', city: 'Blida', country: 'Algeria' },
  { fabbCode: 'USMA', gender: 'men', nameAr: 'اتحاد الجزائر (سلة)', nameLatin: 'USM Alger Basketball', shortCode: 'USMA', colorHex: '#B91C1C', stadiumAr: 'قاعة أول ماي', stadiumLatin: 'Salle 1er Mai', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'USS', gender: 'men', nameAr: 'اتحاد سطيف (سلة)', nameLatin: 'US Sétif Basketball', shortCode: 'USS', colorHex: '#0F172A', stadiumAr: 'قاعة 8 ماي 1945 سطيف', stadiumLatin: 'Salle 8 Mai 1945 Sétif', city: 'Sétif', country: 'Algeria' },
  { fabbCode: 'RCB', gender: 'men', nameAr: 'رائد بوفاريك (سلة)', nameLatin: 'RC Boufarik Basketball', shortCode: 'RCB', colorHex: '#0284C7', stadiumAr: 'قاعة بوفاريك', stadiumLatin: 'Salle Boufarik', city: 'Boufarik', country: 'Algeria' },
  { fabbCode: 'CRBS', gender: 'men', nameAr: 'شباب بني صاف (سلة)', nameLatin: 'CRB Béni Saf Basketball', shortCode: 'CRBS', colorHex: '#DC2626', stadiumAr: 'قاعة بني صاف', stadiumLatin: 'Salle Béni Saf', city: 'Béni Saf', country: 'Algeria' },
  { fabbCode: 'NAHD', gender: 'men', nameAr: 'نصر حسين داي (سلة)', nameLatin: 'NA Hussein Dey Basket', shortCode: 'NAHD', colorHex: '#CA8A04', stadiumAr: 'قاعة حسين داي', stadiumLatin: 'Salle Hussein Dey', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'CRBDB', gender: 'men', nameAr: 'شباب الدار البيضاء', nameLatin: 'CRB Dar El Beïda', shortCode: 'CRBD', colorHex: '#0284C7', stadiumAr: 'قاعة الدار البيضاء', stadiumLatin: 'Salle Dar El Beïda', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'NBS', gender: 'men', nameAr: 'نادي سطاوالي', nameLatin: 'NB Staouéli', shortCode: 'NBS', colorHex: '#1D4ED8', stadiumAr: 'قاعة سطاوالي', stadiumLatin: 'Salle Staouéli', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'WRBEE', gender: 'men', nameAr: 'وداد العلمة (سلة)', nameLatin: 'WRB El Eulma Basketball', shortCode: 'WRBEE', colorHex: '#15803D', stadiumAr: 'قاعة العلمة', stadiumLatin: 'Salle El Eulma', city: 'El Eulma', country: 'Algeria' },
  { fabbCode: 'CSCDK', gender: 'men', nameAr: 'جسر قسنطينة (سلة)', nameLatin: 'CSC Djisr Kasentina', shortCode: 'CSCDK', colorHex: '#15803D', stadiumAr: 'قاعة جسر قسنطينة', stadiumLatin: 'Salle Djisr Kasentina', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'CST', gender: 'men', nameAr: 'شباب تلمسان (سلة)', nameLatin: 'CS Tlemcen Basketball', shortCode: 'CST', colorHex: '#1D4ED8', stadiumAr: 'قاعة تلمسان', stadiumLatin: 'Salle Tlemcen', city: 'Tlemcen', country: 'Algeria' },
];

export const ALGERIA_BBALL_DN1_WOMEN_CLUBS: readonly AlgeriaBasketballClubSeed[] = [
  { fabbCode: 'GSC', gender: 'women', nameAr: 'المجمع الرياضي كوسيدار (سيدات - سلة)', nameLatin: 'GS Cosider Women Basketball', shortCode: 'GSC', colorHex: '#1D4ED8', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'RCBBA', gender: 'women', nameAr: 'رائد برج بوعريريج (سيدات - سلة)', nameLatin: 'RC Bordj Bou Arréridj Women', shortCode: 'RCBBA', colorHex: '#CA8A04', city: 'Bordj Bou Arréridj', country: 'Algeria' },
  { fabbCode: 'RCB', gender: 'women', nameAr: 'رائد بوفاريك (سيدات - سلة)', nameLatin: 'RC Boufarik Women Basketball', shortCode: 'RCBW', colorHex: '#0284C7', city: 'Boufarik', country: 'Algeria' },
  { fabbCode: 'USA', gender: 'women', nameAr: 'اتحاد عنابة (سيدات - سلة)', nameLatin: 'US Annaba Women Basketball', shortCode: 'USAW', colorHex: '#DC2626', city: 'Annaba', country: 'Algeria' },
  { fabbCode: 'MCA', gender: 'women', nameAr: 'مولودية الجزائر (سيدات - سلة)', nameLatin: 'MC Alger Women Basketball', shortCode: 'MCAW', colorHex: '#066839', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'MTS', gender: 'women', nameAr: 'أمل سطيف (سيدات - سلة)', nameLatin: 'MT Sétif Women Basketball', shortCode: 'MTS', colorHex: '#0F172A', city: 'Sétif', country: 'Algeria' },
  { fabbCode: 'FSS', gender: 'women', nameAr: 'نجم سطيف (سيدات - سلة)', nameLatin: 'FS Sétif Women Basketball', shortCode: 'FSS', colorHex: '#1E293B', city: 'Sétif', country: 'Algeria' },
  { fabbCode: 'USMA', gender: 'women', nameAr: 'اتحاد الجزائر (سيدات - سلة)', nameLatin: 'USM Alger Women Basketball', shortCode: 'USMAW', colorHex: '#B91C1C', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'HDM', gender: 'women', nameAr: 'حسين داي مارينز (سيدات)', nameLatin: 'Hussein Dey Marines Women', shortCode: 'HDM', colorHex: '#0284C7', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'EIA', gender: 'women', nameAr: 'نجم عنابة (سيدات - سلة)', nameLatin: 'EI Annaba Women Basketball', shortCode: 'EIA', colorHex: '#B91C1C', city: 'Annaba', country: 'Algeria' },
  { fabbCode: 'JFK', gender: 'women', nameAr: 'فتيات الخروب (سيدات - سلة)', nameLatin: 'JF Khroub Women Basketball', shortCode: 'JFK', colorHex: '#15803D', city: 'El Khroub', country: 'Algeria' },
  { fabbCode: 'NOR', gender: 'women', nameAr: 'النور الرياضي (سيدات - سلة)', nameLatin: 'El Nour Sportif Women', shortCode: 'NOR', colorHex: '#0D9488', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'NBS', gender: 'women', nameAr: 'نادي سطاوالي (سيدات - سلة)', nameLatin: 'NB Staouéli Women Basketball', shortCode: 'NBSW', colorHex: '#1D4ED8', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'SBB', gender: 'women', nameAr: 'ساراسين بجاية (سيدات)', nameLatin: 'SB Béjaïa Women Basketball', shortCode: 'SBB', colorHex: '#16A34A', city: 'Béjaïa', country: 'Algeria' },
];

export const ALGERIA_BBALL_DN1_MEN_A_CLUBS: readonly AlgeriaBasketballClubSeed[] = [
  { fabbCode: 'OB', gender: 'men', nameAr: 'أولمبي باتنة (سلة)', nameLatin: 'O Batna Basketball', shortCode: 'OB', colorHex: '#DC2626', city: 'Batna', country: 'Algeria' },
  { fabbCode: 'ASOB', gender: 'men', nameAr: 'أمل أم البواقي (سلة)', nameLatin: 'AS Oum El Bouaghi Basket', shortCode: 'ASOB', colorHex: '#15803D', city: 'Oum El Bouaghi', country: 'Algeria' },
  { fabbCode: 'SOCA', gender: 'men', nameAr: 'سوس عنابة (سلة)', nameLatin: 'SOC Annaba Basketball', shortCode: 'SOCA', colorHex: '#B91C1C', city: 'Annaba', country: 'Algeria' },
  { fabbCode: 'ASC', gender: 'men', nameAr: 'نجم قسنطينة (سلة)', nameLatin: 'AS Constantine Basketball', shortCode: 'ASC', colorHex: '#047857', city: 'Constantine', country: 'Algeria' },
  { fabbCode: 'PSE', gender: 'men', nameAr: 'أمل العلمة (سلة)', nameLatin: 'PS El Eulma Basketball', shortCode: 'PSE', colorHex: '#15803D', city: 'El Eulma', country: 'Algeria' },
  { fabbCode: 'UMB', gender: 'men', nameAr: 'اتحاد المسيلة (سلة)', nameLatin: "US M'Sila Basketball", shortCode: 'UMB', colorHex: '#0284C7', city: "M'Sila", country: 'Algeria' },
  { fabbCode: 'OSBBA', gender: 'men', nameAr: 'أولمبي برج بوعريريج (سلة)', nameLatin: 'OS Bou Arréridj Basket', shortCode: 'OSBA', colorHex: '#CA8A04', city: 'Bordj Bou Arréridj', country: 'Algeria' },
  { fabbCode: 'CRMT', gender: 'men', nameAr: 'شباب تبسة (سلة)', nameLatin: 'CRM Tébessa Basketball', shortCode: 'CRMT', colorHex: '#0F172A', city: 'Tébessa', country: 'Algeria' },
  { fabbCode: 'USAB', gender: 'men', nameAr: 'اتحاد باتنة (سلة)', nameLatin: 'USA Batna Basketball', shortCode: 'USAB', colorHex: '#B91C1C', city: 'Batna', country: 'Algeria' },
  { fabbCode: 'TRAD', gender: 'men', nameAr: 'ترجي درارية (سلة)', nameLatin: 'TRA Draria', shortCode: 'TRAD', colorHex: '#0F172A', city: 'Algiers', country: 'Algeria' },
];

export const ALGERIA_BBALL_DN1_MEN_B_CLUBS: readonly AlgeriaBasketballClubSeed[] = [
  { fabbCode: 'CSMBBO', gender: 'men', nameAr: 'شباب ورقلة (سلة)', nameLatin: 'CSMBB Ouargla', shortCode: 'CSMBBO', colorHex: '#15803D', city: 'Ouargla', country: 'Algeria' },
  { fabbCode: 'MRC', gender: 'men', nameAr: 'مولودية الشراقة (سلة)', nameLatin: 'MR Chéraga Basketball', shortCode: 'MRC', colorHex: '#066839', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'RTK', gender: 'men', nameAr: 'ريد تيم خميس مليانة (سلة)', nameLatin: 'RT Khemis Miliana Basket', shortCode: 'RTK', colorHex: '#DC2626', city: 'Khemis Miliana', country: 'Algeria' },
  { fabbCode: 'CRBT', gender: 'men', nameAr: 'شباب عين تموشنت (سلة)', nameLatin: 'CRB Témouchent Basket', shortCode: 'CRBT', colorHex: '#DC2626', city: 'Aïn Témouchent', country: 'Algeria' },
  { fabbCode: 'IRDK', gender: 'men', nameAr: 'اتحاد جسر قسنطينة (سلة)', nameLatin: 'IR Djasr Kasentina Basket', shortCode: 'IRDK', colorHex: '#15803D', city: 'Algiers', country: 'Algeria' },
  { fabbCode: 'MOC', gender: 'men', nameAr: 'مولودية قسنطينة (سلة)', nameLatin: 'MO Constantine Basketball', shortCode: 'MOCB', colorHex: '#2563EB', city: 'Constantine', country: 'Algeria' },
  { fabbCode: 'ESBO', gender: 'men', nameAr: 'اتحاد وهران (سلة)', nameLatin: 'ESB Oran Basketball', shortCode: 'ESBO', colorHex: '#E11D48', city: 'Oran', country: 'Algeria' },
  { fabbCode: 'CSCBBS', gender: 'men', nameAr: 'نادي سيدي بن عودة (سلة)', nameLatin: 'CSC Bou Sfer Basketball', shortCode: 'CSCBBS', colorHex: '#0284C7', city: 'Oran', country: 'Algeria' },
  { fabbCode: 'JSBAEA', gender: 'men', nameAr: 'شبيبة عين الأربعاء (سلة)', nameLatin: 'JSB Aïn El Arba Basket', shortCode: 'JSBAEA', colorHex: '#16A34A', city: 'Aïn El Arba', country: 'Algeria' },
  { fabbCode: 'USA', gender: 'men', nameAr: 'اتحاد الجزائر ب (سلة)', nameLatin: 'US Alger B Basketball', shortCode: 'USAB2', colorHex: '#B91C1C', city: 'Algiers', country: 'Algeria' },
];

// Official 2026/2027 FABB PDF First-Leg Pairings (left-to-right adjacent pairs; Second-Leg reverses Home/Away)
const FABB_SUPER_DIV_FIRST_LEG: readonly (readonly string[])[] = [
  ['CMO', 'MCA', 'WOB', 'USMB', 'USMA', 'USS', 'RCB', 'CRBS', 'NAHD', 'CRBDB', 'NBS', 'WRBEE', 'CSCDK', 'CST'],
  ['MCA', 'CST', 'CMO', 'WOB', 'USMB', 'USMA', 'USS', 'RCB', 'CRBS', 'NAHD', 'CRBDB', 'NBS', 'WRBEE', 'CSCDK'],
  ['WOB', 'MCA', 'USMA', 'CMO', 'RCB', 'USMB', 'NAHD', 'USS', 'NBS', 'CRBS', 'CSCDK', 'CRBDB', 'CST', 'WRBEE'],
  ['MCA', 'WRBEE', 'WOB', 'USMA', 'CMO', 'RCB', 'USMB', 'NAHD', 'USS', 'NBS', 'CRBS', 'CSCDK', 'CRBDB', 'CST'],
  ['USMA', 'MCA', 'RCB', 'WOB', 'NAHD', 'CMO', 'NBS', 'USMB', 'CSCDK', 'USS', 'CST', 'CRBS', 'WRBEE', 'CRBDB'],
  ['MCA', 'CRBDB', 'USMA', 'RCB', 'WOB', 'NAHD', 'CMO', 'NBS', 'USMB', 'CSCDK', 'USS', 'CST', 'CRBS', 'WRBEE'],
  ['RCB', 'MCA', 'NAHD', 'USMA', 'NBS', 'WOB', 'CSCDK', 'CMO', 'CST', 'USMB', 'WRBEE', 'USS', 'CRBDB', 'CRBS'],
  ['MCA', 'CRBS', 'RCB', 'NAHD', 'USMA', 'NBS', 'WOB', 'CSCDK', 'CMO', 'CST', 'USMB', 'WRBEE', 'USS', 'CRBDB'],
  ['NAHD', 'MCA', 'NBS', 'RCB', 'CSCDK', 'USMA', 'CST', 'WOB', 'WRBEE', 'CMO', 'CRBDB', 'USMB', 'CRBS', 'USS'],
  ['MCA', 'USS', 'NAHD', 'NBS', 'RCB', 'CSCDK', 'USMA', 'CST', 'WOB', 'WRBEE', 'CMO', 'CRBDB', 'USMB', 'CRBS'],
  ['NBS', 'MCA', 'CSCDK', 'NAHD', 'CST', 'RCB', 'WRBEE', 'USMA', 'CRBDB', 'WOB', 'CRBS', 'CMO', 'USS', 'USMB'],
  ['MCA', 'USMB', 'NBS', 'CSCDK', 'NAHD', 'CST', 'RCB', 'WRBEE', 'USMA', 'CRBDB', 'WOB', 'CRBS', 'CMO', 'USS'],
  ['CSCDK', 'MCA', 'CST', 'NBS', 'WRBEE', 'NAHD', 'CRBDB', 'RCB', 'CRBS', 'USMA', 'USS', 'WOB', 'USMB', 'CMO'],
];

const FABB_DN1_WOMEN_FIRST_LEG: readonly (readonly string[])[] = [
  ['GSC', 'RCBBA', 'RCB', 'USA', 'MCA', 'MTS', 'FSS', 'USMA', 'HDM', 'EIA', 'JFK', 'NOR', 'NBS', 'SBB'],
  ['RCBBA', 'SBB', 'GSC', 'RCB', 'USA', 'MCA', 'MTS', 'FSS', 'USMA', 'HDM', 'EIA', 'JFK', 'NOR', 'NBS'],
  ['RCB', 'RCBBA', 'MCA', 'GSC', 'FSS', 'USA', 'HDM', 'MTS', 'JFK', 'USMA', 'NBS', 'EIA', 'SBB', 'NOR'],
  ['RCBBA', 'NOR', 'RCB', 'MCA', 'GSC', 'FSS', 'USA', 'HDM', 'MTS', 'JFK', 'USMA', 'NBS', 'EIA', 'SBB'],
  ['MCA', 'RCBBA', 'FSS', 'RCB', 'HDM', 'GSC', 'JFK', 'USA', 'NBS', 'MTS', 'SBB', 'USMA', 'NOR', 'EIA'],
  ['RCBBA', 'EIA', 'MCA', 'FSS', 'RCB', 'HDM', 'GSC', 'JFK', 'USA', 'NBS', 'MTS', 'SBB', 'USMA', 'NOR'],
  ['FSS', 'RCBBA', 'HDM', 'MCA', 'JFK', 'RCB', 'NBS', 'GSC', 'SBB', 'USA', 'NOR', 'MTS', 'EIA', 'USMA'],
  ['RCBBA', 'USMA', 'FSS', 'HDM', 'MCA', 'JFK', 'RCB', 'NBS', 'GSC', 'SBB', 'USA', 'NOR', 'MTS', 'EIA'],
  ['HDM', 'RCBBA', 'JFK', 'FSS', 'NBS', 'MCA', 'SBB', 'RCB', 'NOR', 'GSC', 'EIA', 'USA', 'USMA', 'MTS'],
  ['RCBBA', 'MTS', 'HDM', 'JFK', 'FSS', 'NBS', 'MCA', 'SBB', 'RCB', 'NOR', 'GSC', 'EIA', 'USA', 'USMA'],
  ['JFK', 'RCBBA', 'NBS', 'HDM', 'SBB', 'FSS', 'NOR', 'MCA', 'EIA', 'RCB', 'USMA', 'GSC', 'MTS', 'USA'],
  ['RCBBA', 'USA', 'JFK', 'NBS', 'HDM', 'SBB', 'FSS', 'NOR', 'MCA', 'EIA', 'RCB', 'USMA', 'GSC', 'MTS'],
  ['NBS', 'RCBBA', 'SBB', 'JFK', 'NOR', 'HDM', 'EIA', 'FSS', 'USMA', 'MCA', 'MTS', 'RCB', 'USA', 'GSC'],
];

const FABB_DN1_MEN_A_FIRST_LEG: readonly (readonly string[])[] = [
  ['OB', 'ASOB', 'SOCA', 'ASC', 'PSE', 'UMB', 'OSBBA', 'CRMT', 'USAB', 'TRAD'],
  ['ASOB', 'TRAD', 'OB', 'SOCA', 'ASC', 'PSE', 'UMB', 'OSBBA', 'CRMT', 'USAB'],
  ['SOCA', 'ASOB', 'PSE', 'OB', 'OSBBA', 'ASC', 'USAB', 'UMB', 'TRAD', 'CRMT'],
  ['ASOB', 'CRMT', 'SOCA', 'PSE', 'OB', 'OSBBA', 'ASC', 'USAB', 'UMB', 'TRAD'],
  ['PSE', 'ASOB', 'OSBBA', 'SOCA', 'USAB', 'OB', 'TRAD', 'ASC', 'CRMT', 'UMB'],
  ['ASOB', 'UMB', 'PSE', 'OSBBA', 'SOCA', 'USAB', 'OB', 'TRAD', 'ASC', 'CRMT'],
  ['OSBBA', 'ASOB', 'USAB', 'PSE', 'TRAD', 'SOCA', 'CRMT', 'OB', 'UMB', 'ASC'],
  ['ASOB', 'ASC', 'OSBBA', 'USAB', 'PSE', 'TRAD', 'SOCA', 'CRMT', 'OB', 'UMB'],
  ['USAB', 'ASOB', 'TRAD', 'OSBBA', 'CRMT', 'PSE', 'UMB', 'SOCA', 'ASC', 'OB'],
];

const FABB_DN1_MEN_B_FIRST_LEG: readonly (readonly string[])[] = [
  ['CSMBBO', 'MRC', 'RTK', 'CRBT', 'IRDK', 'MOC', 'ESBO', 'CSCBBS', 'JSBAEA', 'USA'],
  ['MRC', 'USA', 'CSMBBO', 'RTK', 'CRBT', 'IRDK', 'MOC', 'ESBO', 'CSCBBS', 'JSBAEA'],
  ['RTK', 'MRC', 'IRDK', 'CSMBBO', 'ESBO', 'CRBT', 'JSBAEA', 'MOC', 'USA', 'CSCBBS'],
  ['MRC', 'CSCBBS', 'RTK', 'IRDK', 'CSMBBO', 'ESBO', 'CRBT', 'JSBAEA', 'MOC', 'USA'],
  ['IRDK', 'MRC', 'ESBO', 'RTK', 'JSBAEA', 'CSMBBO', 'USA', 'CRBT', 'CSCBBS', 'MOC'],
  ['MRC', 'MOC', 'IRDK', 'ESBO', 'RTK', 'JSBAEA', 'CSMBBO', 'USA', 'CRBT', 'CSCBBS'],
  ['ESBO', 'MRC', 'JSBAEA', 'IRDK', 'USA', 'RTK', 'CSCBBS', 'CSMBBO', 'MOC', 'CRBT'],
  ['MRC', 'CRBT', 'ESBO', 'JSBAEA', 'IRDK', 'USA', 'RTK', 'CSCBBS', 'CSMBBO', 'MOC'],
  ['JSBAEA', 'MRC', 'USA', 'ESBO', 'CSCBBS', 'IRDK', 'MOC', 'RTK', 'CRBT', 'CSMBBO'],
];

interface FabbDivisionScheduleSpec {
  divCode: 'sup' | 'd1a' | 'd1b' | 'dn1w';
  nodeId: string;
  gender: 'men' | 'women';
  clubs: readonly AlgeriaBasketballClubSeed[];
  firstLegRounds: readonly (readonly string[])[];
  startDateIso: string;
}

const FABB_DIVISION_SCHEDULE_SPECS: readonly FabbDivisionScheduleSpec[] = [
  {
    divCode: 'sup',
    nodeId: ALGERIA_BBALL_SUPER_DIV_ID,
    gender: 'men',
    clubs: ALGERIA_BBALL_SUPER_DIV_CLUBS,
    firstLegRounds: FABB_SUPER_DIV_FIRST_LEG,
    startDateIso: '2026-10-16',
  },
  {
    divCode: 'dn1w',
    nodeId: ALGERIA_BBALL_DN1_WOMEN_ID,
    gender: 'women',
    clubs: ALGERIA_BBALL_DN1_WOMEN_CLUBS,
    firstLegRounds: FABB_DN1_WOMEN_FIRST_LEG,
    startDateIso: '2026-10-16',
  },
  {
    divCode: 'd1a',
    nodeId: ALGERIA_BBALL_DN1_MEN_A_ID,
    gender: 'men',
    clubs: ALGERIA_BBALL_DN1_MEN_A_CLUBS,
    firstLegRounds: FABB_DN1_MEN_A_FIRST_LEG,
    startDateIso: '2026-10-23',
  },
  {
    divCode: 'd1b',
    nodeId: ALGERIA_BBALL_DN1_MEN_B_ID,
    gender: 'men',
    clubs: ALGERIA_BBALL_DN1_MEN_B_CLUBS,
    firstLegRounds: FABB_DN1_MEN_B_FIRST_LEG,
    startDateIso: '2026-10-23',
  },
];

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function buildFabbSeedScheduleMatches(teams: Team[]): MatchItem[] {
  const result: MatchItem[] = [];

  for (const spec of FABB_DIVISION_SCHEDULE_SPECS) {
    const nodeTeams = teams.filter(
      (t) =>
        t.sportType === 'basketball' &&
        t.nodeIds.includes(spec.nodeId) &&
        (spec.gender === 'women' ? t.gender === 'women' : t.gender !== 'women')
    );
    if (nodeTeams.length < 2) continue;

    const codeToTeamId = new Map<string, string>();
    for (const club of spec.clubs) {
      const targetLat = normalizeArabicText(club.nameLatin);
      const targetAr = normalizeArabicText(club.nameAr);
      const targetKey = getCanonicalClubKey(club);
      const matched = nodeTeams.find((tm) => {
        if (tm.externalIds?.['fabb-code'] === club.fabbCode) return true;
        if (tm.shortCode.toLowerCase() === club.shortCode.toLowerCase()) return true;
        if (normalizeArabicText(tm.nameLatin) === targetLat) return true;
        if (normalizeArabicText(tm.nameAr) === targetAr) return true;
        return getCanonicalClubKey(tm) === targetKey;
      });
      if (matched) {
        codeToTeamId.set(club.fabbCode, matched.id);
      }
    }

    const legLen = spec.firstLegRounds.length;
    const totalLegs = [false, true] as const;

    for (const isSecondLeg of totalLegs) {
      spec.firstLegRounds.forEach((orderCodes, legRoundIdx) => {
        const roundNumber = isSecondLeg ? legLen + legRoundIdx + 1 : legRoundIdx + 1;
        const roundDate = addDaysIso(spec.startDateIso, (roundNumber - 1) * 7);
        const matchTime = spec.gender === 'women' ? '15:00' : '16:00';

        for (let i = 0; i + 1 < orderCodes.length; i += 2) {
          const homeCode = isSecondLeg ? orderCodes[i + 1] : orderCodes[i];
          const awayCode = isSecondLeg ? orderCodes[i] : orderCodes[i + 1];
          const homeTeamId = codeToTeamId.get(homeCode);
          const awayTeamId = codeToTeamId.get(awayCode);
          if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) continue;

          const pairIdx = Math.floor(i / 2) + 1;
          result.push({
            id: `seed-fabb-${spec.divCode}-r${roundNumber}-${pairIdx}`,
            apiSport: 'basketball',
            nodeId: spec.nodeId,
            season: ALGERIA_BBALL_SEASON,
            round: `الجولة ${roundNumber}`,
            date: roundDate,
            time: matchTime,
            status: 'scheduled',
            homeTeamId,
            awayTeamId,
            homeScore: null,
            awayScore: null,
            events: [],
          });
        }
      });
    }
  }

  return result;
}

export function buildAlgeriaBasketballExtraCategories(
  season: string = ALGERIA_BBALL_SEASON
): CategoryNode[] {
  const bballRules = {
    pointsWin: 2,
    pointsDraw: 0,
    pointsLoss: 1,
    winPoints: 2,
    drawPoints: 0,
    lossPoints: 1,
    allowDraws: false,
  };

  return [
    {
      id: ALGERIA_BBALL_DN1_MEN_FOLDER_ID,
      parentId: 'bball-country-algeria',
      sportType: 'basketball',
      nameAr: 'القسم الوطني الأول لكرة السلة (رجال)',
      nameLatin: 'Division Nationale 1 Messieurs',
      kind: 'folder',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      logoUrl: makeCompetitionLogoUrl('BB1M', 'league'),
      order: 2,
      rulesConfig: bballRules,
    },
    ...ALGERIA_BBALL_DN1_MEN_BRANCH_CONFIGS.map(
      (b): CategoryNode => ({
        id: b.branchId,
        parentId: ALGERIA_BBALL_DN1_MEN_FOLDER_ID,
        sportType: 'basketball',
        nameAr: `القسم الوطني الأول - ${b.labelAr}`,
        nameLatin: `DN1 Messieurs - ${b.labelLatin}`,
        kind: 'league',
        competitionFormat: 'league',
        competitionScope: 'club',
        country: 'Algeria',
        federation: 'caf',
        gender: 'men',
        genderCategory: 'men',
        season,
        teamCount: b.teamCount,
        promotionCount: 1,
        relegationCount: 2,
        logoUrl: makeCompetitionLogoUrl(b.shortTag, 'league'),
        order: b.order,
        rulesConfig: bballRules,
      })
    ),
    {
      id: ALGERIA_BBALL_DN1_WOMEN_ID,
      parentId: 'bball-country-algeria',
      sportType: 'basketball',
      nameAr: 'القسم الوطني الأول لكرة السلة (سيدات)',
      nameLatin: 'Division Nationale 1 Dames',
      kind: 'league',
      competitionFormat: 'league',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'women',
      genderCategory: 'women',
      season,
      teamCount: 14,
      promotionCount: 0,
      relegationCount: 2,
      logoUrl: makeCompetitionLogoUrl('BBD1W', 'league'),
      order: 3,
      rulesConfig: bballRules,
    },
  ];
}
