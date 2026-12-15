import { CategoryNode } from '../types/dzsport';
import { makeCompetitionLogoUrl } from './seedCatalog';

export const ALGERIA_WILAYAS_FOLDER_ID = 'dz-wilayas-folder';
export const ALGERIA_WILAYAS_SEASON = '2026/2027';

export interface AlgeriaWilayaSpec {
  code: string;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
}

/**
 * All 48 Algerian Wilayas in official administrative order (01 .. 48)
 * paired with their Wilaya Football Associations (الرابطات الولائية لكرة القدم).
 */
export const ALGERIA_WILAYAS_48: readonly AlgeriaWilayaSpec[] = [
  { code: '01', nameAr: 'أدرار', nameLatin: 'Adrar', shortCode: 'LW01' },
  { code: '02', nameAr: 'الشلف', nameLatin: 'Chlef', shortCode: 'LW02' },
  { code: '03', nameAr: 'الأغواط', nameLatin: 'Laghouat', shortCode: 'LW03' },
  { code: '04', nameAr: 'أم البواقي', nameLatin: 'Oum El Bouaghi', shortCode: 'LW04' },
  { code: '05', nameAr: 'باتنة', nameLatin: 'Batna', shortCode: 'LW05' },
  { code: '06', nameAr: 'بجاية', nameLatin: 'Béjaïa', shortCode: 'LW06' },
  { code: '07', nameAr: 'بسكرة', nameLatin: 'Biskra', shortCode: 'LW07' },
  { code: '08', nameAr: 'بشار', nameLatin: 'Béchar', shortCode: 'LW08' },
  { code: '09', nameAr: 'البليدة', nameLatin: 'Blida', shortCode: 'LW09' },
  { code: '10', nameAr: 'البويرة', nameLatin: 'Bouira', shortCode: 'LW10' },
  { code: '11', nameAr: 'تمنراست', nameLatin: 'Tamanrasset', shortCode: 'LW11' },
  { code: '12', nameAr: 'تبسة', nameLatin: 'Tébessa', shortCode: 'LW12' },
  { code: '13', nameAr: 'تلمسان', nameLatin: 'Tlemcen', shortCode: 'LW13' },
  { code: '14', nameAr: 'تيارت', nameLatin: 'Tiaret', shortCode: 'LW14' },
  { code: '15', nameAr: 'تيزي وزو', nameLatin: 'Tizi Ouzou', shortCode: 'LW15' },
  { code: '16', nameAr: 'الجزائر', nameLatin: 'Alger', shortCode: 'LW16' },
  { code: '17', nameAr: 'الجلفة', nameLatin: 'Djelfa', shortCode: 'LW17' },
  { code: '18', nameAr: 'جيجل', nameLatin: 'Jijel', shortCode: 'LW18' },
  { code: '19', nameAr: 'سطيف', nameLatin: 'Sétif', shortCode: 'LW19' },
  { code: '20', nameAr: 'سعيدة', nameLatin: 'Saïda', shortCode: 'LW20' },
  { code: '21', nameAr: 'سكيكدة', nameLatin: 'Skikda', shortCode: 'LW21' },
  { code: '22', nameAr: 'سيدي بلعباس', nameLatin: 'Sidi Bel Abbès', shortCode: 'LW22' },
  { code: '23', nameAr: 'عنابة', nameLatin: 'Annaba', shortCode: 'LW23' },
  { code: '24', nameAr: 'قالمة', nameLatin: 'Guelma', shortCode: 'LW24' },
  { code: '25', nameAr: 'قسنطينة', nameLatin: 'Constantine', shortCode: 'LW25' },
  { code: '26', nameAr: 'المدية', nameLatin: 'Médéa', shortCode: 'LW26' },
  { code: '27', nameAr: 'مستغانم', nameLatin: 'Mostaganem', shortCode: 'LW27' },
  { code: '28', nameAr: 'المسيلة', nameLatin: "M'Sila", shortCode: 'LW28' },
  { code: '29', nameAr: 'معسكر', nameLatin: 'Mascara', shortCode: 'LW29' },
  { code: '30', nameAr: 'ورقلة', nameLatin: 'Ouargla', shortCode: 'LW30' },
  { code: '31', nameAr: 'وهران', nameLatin: 'Oran', shortCode: 'LW31' },
  { code: '32', nameAr: 'البيض', nameLatin: 'El Bayadh', shortCode: 'LW32' },
  { code: '33', nameAr: 'إليزي', nameLatin: 'Illizi', shortCode: 'LW33' },
  { code: '34', nameAr: 'برج بوعريريج', nameLatin: 'Bordj Bou Arréridj', shortCode: 'LW34' },
  { code: '35', nameAr: 'بومرداس', nameLatin: 'Boumerdès', shortCode: 'LW35' },
  { code: '36', nameAr: 'الطارف', nameLatin: 'El Tarf', shortCode: 'LW36' },
  { code: '37', nameAr: 'تندوف', nameLatin: 'Tindouf', shortCode: 'LW37' },
  { code: '38', nameAr: 'تيسمسيلت', nameLatin: 'Tissemsilt', shortCode: 'LW38' },
  { code: '39', nameAr: 'الوادي', nameLatin: 'El Oued', shortCode: 'LW39' },
  { code: '40', nameAr: 'خنشلة', nameLatin: 'Khenchela', shortCode: 'LW40' },
  { code: '41', nameAr: 'سوق أهراس', nameLatin: 'Souk Ahras', shortCode: 'LW41' },
  { code: '42', nameAr: 'تيبازة', nameLatin: 'Tipaza', shortCode: 'LW42' },
  { code: '43', nameAr: 'ميلة', nameLatin: 'Mila', shortCode: 'LW43' },
  { code: '44', nameAr: 'عين الدفلى', nameLatin: 'Aïn Defla', shortCode: 'LW44' },
  { code: '45', nameAr: 'النعامة', nameLatin: 'Naâma', shortCode: 'LW45' },
  { code: '46', nameAr: 'عين تموشنت', nameLatin: 'Aïn Témouchent', shortCode: 'LW46' },
  { code: '47', nameAr: 'غرداية', nameLatin: 'Ghardaïa', shortCode: 'LW47' },
  { code: '48', nameAr: 'غليزان', nameLatin: 'Relizane', shortCode: 'LW48' },
];

export const ALGERIA_WILAYA_FOLDER_IDS = new Set(
  ALGERIA_WILAYAS_48.map((w) => `dz-wilaya-${w.code}`)
);

export const ALGERIA_WILAYA_LEAGUE_IDS = new Set(
  ALGERIA_WILAYAS_48.map((w) => `dz-wilaya-${w.code}-honneur`)
);

export function buildAlgeriaWilayaCategories(
  season: string = ALGERIA_WILAYAS_SEASON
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
      id: ALGERIA_WILAYAS_FOLDER_ID,
      parentId: 'fb-country-algeria',
      sportType: 'football',
      nameAr: 'الرابطات الولائية',
      nameLatin: 'Wilaya Regional Leagues',
      kind: 'folder',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      logoUrl: makeCompetitionLogoUrl('DZW', 'league'),
      order: 7,
      rulesConfig: footballRules,
    },
  ];

  ALGERIA_WILAYAS_48.forEach((w, idx) => {
    const folderId = `dz-wilaya-${w.code}`;
    nodes.push({
      id: folderId,
      parentId: ALGERIA_WILAYAS_FOLDER_ID,
      sportType: 'football',
      nameAr: `${w.code} - الرابطة الولائية ${w.nameAr}`,
      nameLatin: `${w.code} - Ligue de Wilaya ${w.nameLatin}`,
      kind: 'folder',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      logoUrl: makeCompetitionLogoUrl(w.shortCode, 'league'),
      order: idx + 1,
      rulesConfig: footballRules,
    });

    nodes.push({
      id: `${folderId}-honneur`,
      parentId: folderId,
      sportType: 'football',
      nameAr: `القسم الشرفي - ${w.nameAr}`,
      nameLatin: `Division Honneur - ${w.nameLatin}`,
      kind: 'league',
      competitionFormat: 'league',
      competitionScope: 'club',
      country: 'Algeria',
      federation: 'caf',
      gender: 'men',
      genderCategory: 'men',
      season,
      teamCount: 16,
      promotionCount: 1,
      relegationCount: 2,
      logoUrl: makeCompetitionLogoUrl(w.shortCode, 'league'),
      order: 1,
      rulesConfig: footballRules,
    });
  });

  return nodes;
}
