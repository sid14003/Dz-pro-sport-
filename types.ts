import type { SportType } from '../../src/types/dzsport.ts';

export type MultiProviderSourceId =
  | 'lnfa'
  | 'elheddaf'
  | 'lnff'
  | 'lrf_ouargla'
  | 'lrf_alger'
  | 'lrf_blida'
  | 'lrf_batna'
  | 'lrf_annaba'
  | 'lrf_oran'
  | 'lrf_saida'
  | 'fabb'
  | 'volleyball_post';

export interface ProviderDivisionSpec {
  divisionKey: string;
  targetNodeId: string;
  labelAr: string;
  labelLatin: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
}

export interface MultiProviderSourceSpec {
  sourceId: MultiProviderSourceId;
  nameAr: string;
  nameLatin: string;
  sportType: SportType;
  origin: string;
  websiteUrl: string;
  adapterKind:
    | 'laravel_network'
    | 'lnfa_html'
    | 'elheddaf_json'
    | 'lnff_json'
    | 'blida_html'
    | 'oran_html'
    | 'annaba_html'
    | 'fabb_wp'
    | 'manual_post_extractor';
  helperNoteAr?: string;
  divisions: readonly ProviderDivisionSpec[];
}

export interface NormalizedProviderClub {
  externalId: string;
  externalNamespace: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  stadiumName?: string;
  pointsAdjustment?: number;
}

export interface NormalizedProviderMatch {
  externalId: string;
  externalNamespace: string;
  sourceId: MultiProviderSourceId;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
  roundNumber: number;
  roundLabelAr: string;
  date: string;
  time: string;
  status: 'scheduled' | 'live' | 'finished' | 'postponed';
  homeExternalId?: string;
  awayExternalId?: string;
  homeNameAr: string;
  homeNameLatin: string;
  homeShortCode: string;
  homeLogoUrl?: string;
  awayNameAr: string;
  awayNameLatin: string;
  awayShortCode: string;
  awayLogoUrl?: string;
  homeScore: number | null;
  awayScore: number | null;
  venueName?: string;
  noteAr?: string;
}

export interface NormalizedProviderStandingRow {
  externalId?: string;
  externalNamespace?: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
  rank: number;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  pointsDelta: number;
  noteAr?: string;
}

export interface ProviderBulletinsDto {
  id: string;
  titleAr: string;
  url: string;
  publishedAt: string;
  pdfLinks: string[];
  excerpt?: string;
}

export interface ProviderDiagnosticWarning {
  sourceId: MultiProviderSourceId;
  code: 'login_wall' | 'upstream_timeout' | 'partial_data' | 'empty_feed';
  messageAr: string;
}

export interface ProviderBrowseResponse {
  sourceId: MultiProviderSourceId;
  sourceNameAr: string;
  division: ProviderDivisionSpec;
  rounds: { roundNumber: number; labelAr: string; isCurrent: boolean }[];
  selectedRound: number;
  matches: NormalizedProviderMatch[];
  standings: NormalizedProviderStandingRow[];
  clubs: NormalizedProviderClub[];
  bulletins?: ProviderBulletinsDto[];
  warnings: ProviderDiagnosticWarning[];
  fetchedAt: string;
}

export interface MultiProviderSyncResponse {
  syncedSources: MultiProviderSourceId[];
  clubs: NormalizedProviderClub[];
  matches: NormalizedProviderMatch[];
  standings: NormalizedProviderStandingRow[];
  bulletins: ProviderBulletinsDto[];
  warnings: ProviderDiagnosticWarning[];
  fetchedAt: string;
}

export interface ExtractedPostResult {
  matches: NormalizedProviderMatch[];
  standings: NormalizedProviderStandingRow[];
  clubs: NormalizedProviderClub[];
  warnings: string[];
  aiUsed?: string;
}

export const MULTI_PROVIDER_CATALOG: readonly MultiProviderSourceSpec[] = [
  {
    sourceId: 'elheddaf',
    nameAr: 'الهداف (القسم الأول والثاني)',
    nameLatin: 'El Heddaf Live API',
    sportType: 'football',
    origin: 'https://lv.elheddaftv.com',
    websiteUrl: 'https://elheddaftv.com/match-to-day/',
    adapterKind: 'elheddaf_json',
    divisions: [
      { divisionKey: '186', targetNodeId: 'dz-ligue-1', labelAr: 'القسم الأول موبيليس', labelLatin: 'Ligue 1 Mobilis', sportType: 'football', gender: 'men', season: '2025/2026' },
      { divisionKey: '18701', targetNodeId: 'dz-ligue-2-centre-east', labelAr: 'القسم الثاني - وسط شرق', labelLatin: 'Ligue 2 Centre East', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '187', targetNodeId: 'dz-ligue-2-centre-west', labelAr: 'القسم الثاني - وسط غرب', labelLatin: 'Ligue 2 Centre West', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '514', targetNodeId: 'dz-cup', labelAr: 'كأس الجزائر', labelLatin: 'Algerian Cup', sportType: 'football', gender: 'men', season: '2025/2026' },
    ],
  },
  {
    sourceId: 'lnfa',
    nameAr: 'الرابطة الوطنية للهواة (القسم الثاني)',
    nameLatin: 'LNFA Ligue 2',
    sportType: 'football',
    origin: 'https://lnfa.dz',
    websiteUrl: 'https://lnfa.dz/ar/calendar',
    adapterKind: 'lnfa_html',
    divisions: [
      { divisionKey: 'centre-east', targetNodeId: 'dz-ligue-2-centre-east', labelAr: 'القسم الثاني - وسط شرق', labelLatin: 'Ligue 2 Centre East', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: 'centre-west', targetNodeId: 'dz-ligue-2-centre-west', labelAr: 'القسم الثاني - وسط غرب', labelLatin: 'Ligue 2 Centre West', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lnff',
    nameAr: 'الرابطة الوطنية لكرة القدم النسوية (LNFF)',
    nameLatin: 'LNFF Women Live',
    sportType: 'football',
    origin: 'https://live.lnff.dz',
    websiteUrl: 'https://live.lnff.dz/live.php',
    adapterKind: 'lnff_json',
    divisions: [
      { divisionKey: 'D1', targetNodeId: 'dz-women-ligue-1', labelAr: 'القسم الأول الجزائري نساء', labelLatin: "Women's Ligue 1", sportType: 'football', gender: 'women', season: '2026/2027' },
      { divisionKey: 'D2_EAST', targetNodeId: 'dz-women-ligue-2-east', labelAr: 'القسم الثاني نساء - الشرق', labelLatin: "Women's Ligue 2 East", sportType: 'football', gender: 'women', season: '2026/2027' },
      { divisionKey: 'D2_CENTER', targetNodeId: 'dz-women-ligue-2-center', labelAr: 'القسم الثاني نساء - الوسط', labelLatin: "Women's Ligue 2 Center", sportType: 'football', gender: 'women', season: '2026/2027' },
      { divisionKey: 'D2_WEST', targetNodeId: 'dz-women-ligue-2-west', labelAr: 'القسم الثاني نساء - الغرب', labelLatin: "Women's Ligue 2 West", sportType: 'football', gender: 'women', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_ouargla',
    nameAr: 'الرابطة الجهوية ورقلة',
    nameLatin: 'LRF Ouargla',
    sportType: 'football',
    origin: 'https://www.lrfouargla.com',
    websiteUrl: 'https://www.lrfouargla.com/ar/calendar',
    adapterKind: 'laravel_network',
    divisions: [
      { divisionKey: '4376', targetNodeId: 'dz-lrf-ouargla-r1-a', labelAr: 'الجهوي الأول - المجموعة أ', labelLatin: 'Régional 1 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4377', targetNodeId: 'dz-lrf-ouargla-r1-b', labelAr: 'الجهوي الأول - المجموعة ب', labelLatin: 'Régional 1 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4378', targetNodeId: 'dz-lrf-ouargla-r2-1', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4379', targetNodeId: 'dz-lrf-ouargla-r2-2', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4381', targetNodeId: 'dz-lrf-ouargla-r2-3', labelAr: 'الجهوي الثاني - المجموعة ج', labelLatin: 'Régional 2 Groupe C', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4382', targetNodeId: 'dz-lrf-ouargla-r2-4', labelAr: 'الجهوي الثاني - المجموعة د أ', labelLatin: 'Régional 2 Groupe D-A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4383', targetNodeId: 'dz-lrf-ouargla-r2-5', labelAr: 'الجهوي الثاني - المجموعة د 2', labelLatin: 'Régional 2 Groupe D-2', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4384', targetNodeId: 'dz-lrf-ouargla-r2-6', labelAr: 'الجهوي الثاني - المجموعة د 3', labelLatin: 'Régional 2 Groupe D-3', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4385', targetNodeId: 'dz-lrf-ouargla-r2-7', labelAr: 'الجهوي الثاني - المجموعة د 4', labelLatin: 'Régional 2 Groupe D-4', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_alger',
    nameAr: 'الرابطة الجهوية الجزائر',
    nameLatin: 'LRF Alger',
    sportType: 'football',
    origin: 'https://www.lrfalger.dz',
    websiteUrl: 'https://www.lrfalger.dz/ar/calendar',
    adapterKind: 'laravel_network',
    divisions: [
      { divisionKey: '4298', targetNodeId: 'dz-lrf-alger-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4299', targetNodeId: 'dz-lrf-alger-r2-a', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4300', targetNodeId: 'dz-lrf-alger-r2-b', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4301', targetNodeId: 'dz-lrf-alger-r2-c', labelAr: 'الجهوي الثاني - المجموعة ج', labelLatin: 'Régional 2 Groupe C', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_blida',
    nameAr: 'الرابطة الجهوية البليدة',
    nameLatin: 'LRF Blida',
    sportType: 'football',
    origin: 'https://www.lrf-blida.dz',
    websiteUrl: 'https://www.lrf-blida.dz/calendar',
    adapterKind: 'blida_html',
    divisions: [
      { divisionKey: 'r1', targetNodeId: 'dz-lrf-blida-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: 'r2a', targetNodeId: 'dz-lrf-blida-r2-a', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: 'r2b', targetNodeId: 'dz-lrf-blida-r2-b', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_batna',
    nameAr: 'الرابطة الجهوية باتنة',
    nameLatin: 'LRF Batna',
    sportType: 'football',
    origin: 'https://www.lrf-batna.org',
    websiteUrl: 'https://www.lrf-batna.org/fr/calendar',
    adapterKind: 'laravel_network',
    divisions: [
      { divisionKey: '4260', targetNodeId: 'dz-lrf-batna-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4261', targetNodeId: 'dz-lrf-batna-r2-1', labelAr: 'الجهوي الثاني - المجموعة 1', labelLatin: 'Régional 2 Groupe 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '4262', targetNodeId: 'dz-lrf-batna-r2-2', labelAr: 'الجهوي الثاني - المجموعة 2', labelLatin: 'Régional 2 Groupe 2', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_annaba',
    nameAr: 'الرابطة الجهوية عنابة',
    nameLatin: 'LRF Annaba',
    sportType: 'football',
    origin: 'https://www.lrf-annaba.org',
    websiteUrl: 'https://www.lrf-annaba.org/',
    adapterKind: 'annaba_html',
    divisions: [
      { divisionKey: 'regionale-1', targetNodeId: 'dz-lrf-annaba-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: 'regionale-2-a', targetNodeId: 'dz-lrf-annaba-r2-a', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: 'regionale-2-b', targetNodeId: 'dz-lrf-annaba-r2-b', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_oran',
    nameAr: 'الرابطة الجهوية وهران',
    nameLatin: 'LRF Oran',
    sportType: 'football',
    origin: 'https://www.lrf-oran.com',
    websiteUrl: 'https://www.lrf-oran.com/championnat/calendrier.php?d=3',
    adapterKind: 'oran_html',
    divisions: [
      { divisionKey: '1', targetNodeId: 'dz-lrf-oran-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '2', targetNodeId: 'dz-lrf-oran-r2-a', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '3', targetNodeId: 'dz-lrf-oran-r2-b', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'lrf_saida',
    nameAr: 'الرابطة الجهوية سعيدة',
    nameLatin: 'LRF Saïda',
    sportType: 'football',
    origin: 'https://www.lrf-saida.dz',
    websiteUrl: 'https://www.lrf-saida.dz/ar/calendar',
    adapterKind: 'laravel_network',
    divisions: [
      { divisionKey: '1681', targetNodeId: 'dz-lrf-saida-r1', labelAr: 'القسم الجهوي الأول', labelLatin: 'Régional 1', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '1770', targetNodeId: 'dz-lrf-saida-r2-a', labelAr: 'الجهوي الثاني - المجموعة أ', labelLatin: 'Régional 2 Groupe A', sportType: 'football', gender: 'men', season: '2026/2027' },
      { divisionKey: '1771', targetNodeId: 'dz-lrf-saida-r2-b', labelAr: 'الجهوي الثاني - المجموعة ب', labelLatin: 'Régional 2 Groupe B', sportType: 'football', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'fabb',
    nameAr: 'الاتحادية الجزائرية لكرة السلة (FABB)',
    nameLatin: 'FABB Basketball Algeria',
    sportType: 'basketball',
    origin: 'https://fabb.dz',
    websiteUrl: 'https://fabb.dz/',
    adapterKind: 'fabb_wp',
    divisions: [
      { divisionKey: 'super-division', targetNodeId: 'bball-algeria-league', labelAr: 'البطولة الوطنية الممتازة لكرة السلة (رجال)', labelLatin: 'Super Division Messieurs', sportType: 'basketball', gender: 'men', season: '2026/2027' },
      { divisionKey: 'dn1-dames', targetNodeId: 'bball-dz-dn1-women', labelAr: 'القسم الوطني الأول (سيدات)', labelLatin: 'DN1 Dames', sportType: 'basketball', gender: 'women', season: '2026/2027' },
      { divisionKey: 'dn1-men-a', targetNodeId: 'bball-dz-dn1-men-a', labelAr: 'القسم الوطني الأول رجال - المجموعة أ', labelLatin: 'DN1 Messieurs Gr A', sportType: 'basketball', gender: 'men', season: '2026/2027' },
      { divisionKey: 'dn1-men-b', targetNodeId: 'bball-dz-dn1-men-b', labelAr: 'القسم الوطني الأول رجال - المجموعة ب', labelLatin: 'DN1 Messieurs Gr B', sportType: 'basketball', gender: 'men', season: '2026/2027' },
    ],
  },
  {
    sourceId: 'volleyball_post',
    nameAr: 'مستخرج منشورات الطائرة / فيسبوك والمنصات',
    nameLatin: 'Volleyball & Multi-Sport Post Extractor',
    sportType: 'volleyball',
    origin: 'https://www.facebook.com',
    websiteUrl: 'https://www.facebook.com/share/1ERaULeUA6/',
    adapterKind: 'manual_post_extractor',
    helperNoteAr: 'الصق نص المنشور أو جدول النتائج في المستخرج المدمج لاستيراد المباريات والترتيب فوراً.',
    divisions: [
      { divisionKey: 'vball-algeria-league', targetNodeId: 'vball-algeria-league', labelAr: 'البطولة الوطنية للكرة الطائرة', labelLatin: 'Algerian Volleyball Championship', sportType: 'volleyball', gender: 'men', season: '2025/2026' },
      { divisionKey: 'hball-algeria-league', targetNodeId: 'hball-algeria-league', labelAr: 'البطولة الوطنية لكرة اليد', labelLatin: 'Algerian Handball Championship', sportType: 'handball', gender: 'men', season: '2025/2026' },
      { divisionKey: 'bball-algeria-league', targetNodeId: 'bball-algeria-league', labelAr: 'البطولة الممتازة لكرة السلة', labelLatin: 'Algerian Basketball Super Division', sportType: 'basketball', gender: 'men', season: '2026/2027' },
    ],
  },
];

export const MULTI_PROVIDER_BY_ID = new Map<MultiProviderSourceId, MultiProviderSourceSpec>(
  MULTI_PROVIDER_CATALOG.map((s) => [s.sourceId, s])
);
