export type AppLanguage = 'ar' | 'en' | 'fr' | 'es' | 'auto';
export type ResolvedLanguage = 'ar' | 'en' | 'fr' | 'es';

export type SportType =
  | 'football'
  | 'basketball'
  | 'handball'
  | 'volleyball'
  | 'futsal'
  | 'individual'
  | string;

export type MainTab = 'home' | 'matches' | 'standings' | 'favorites';

export type CategoryKind =
  | 'folder'
  | 'league'
  | 'cup'
  | 'olympics'
  | 'individual';

export type AgeGroup = 'A' | 'local' | 'u21' | 'u19' | 'u17' | 'u15';

export type CatalogReviewStatus = 'approved' | 'pending_review' | 'rejected';

export type TournamentCategorySection =
  | 'men'
  | 'women'
  | 'youth'
  | 'juniors'
  | 'national'
  | 'continental'
  | 'world'
  | 'olympic'
  | 'friendly'
  | string;

export type TournamentStageType =
  | 'prelim_1'
  | 'prelim_2'
  | 'prelim_3'
  | 'qualifying_ko'
  | 'group_stage'
  | 'single_round_league'
  | 'double_round_league'
  | 'round_32'
  | 'round_16'
  | 'quarter_final'
  | 'semi_final'
  | 'third_place'
  | 'final'
  | 'playoff'
  | 'relegation_playoff'
  | 'final_multi_group'
  | string;

export type ContinentalZonePreset =
  | 'none'
  | 'caf_cl'
  | 'caf_cc'
  | 'caf'
  | 'uefa_cl'
  | 'uefa_el'
  | 'uefa_ecl'
  | 'afc_cl'
  | 'conmebol_lib'
  | 'concacaf_cc'
  | 'custom';

export interface SeasonZoneConfig {
  id?: string;
  nameAr?: string;
  nameLatin?: string;
  fromRank?: number;
  toRank?: number;
  color?: string;
  badge?: string;
  teamCount?: number;
  africanCompCount?: number;
  continentalZonePreset?: ContinentalZonePreset;
  continentalLabelAr?: string;
  continentalLabelLatin?: string;
  secondaryContinentalCount?: number;
  secondaryContinentalPreset?: ContinentalZonePreset;
  secondaryContinentalLabelAr?: string;
  secondaryContinentalLabelLatin?: string;
  promotionCount?: number;
  relegationCount?: number;
}

export type TiebreakerCriterion =
  | 'head_to_head'
  | 'goal_diff'
  | 'goals_for'
  | 'away_goals'
  | 'wins'
  | 'wins_count'
  | 'sets_ratio'
  | 'points'
  | 'fair_play'
  | 'penalty_shootout'
  | 'playoff_match';

export interface TournamentRulesConfig {
  pointsWin?: number;
  pointsDraw?: number;
  pointsLoss?: number;
  pointsLossOt?: number;
  winPoints?: number;
  drawPoints?: number;
  lossPoints?: number;
  allowDraws?: boolean;
  legsPerKnockoutRound?: 1 | 2;
  bestOfSeries?: number;
  bestOfSeriesLength?: number;
  allowExtraTime?: boolean;
  allowPenalties?: boolean;
  awayGoalsRule?: boolean;
  sportFormat?: string;
  preset?: 'football_3_1_0' | 'basketball_2_1_no_draw' | 'handball_2_1_0' | 'volleyball_sets' | 'custom';
  allowHomeAwayLegs?: boolean;
  extraTimeRule?: string | boolean;
  penaltiesRule?: string | boolean;
  tiebreakers?: TiebreakerCriterion[];
  customNotesAr?: string;
}

export interface TournamentStageConfig {
  id: string;
  nameAr: string;
  nameLatin: string;
  type: TournamentStageType;
  order: number;
  legs: 1 | 2;
  bestOfSeries?: number;
  groupCount?: number;
  groupsCount?: number;
  advancePerGroup?: number;
  qualifiersPerGroup?: number;
  hasThirdPlace?: boolean;
  awayGoalsRule?: boolean;
  extraTimeAllowed?: boolean;
  penaltiesAllowed?: boolean;
  rulesOverride?: Partial<TournamentRulesConfig>;
  completed?: boolean;
}

export interface QualificationPathwayOverride {
  slotIndex: number;
  teamId: string;
  reasonAr: string;
  editedBy: string;
  editedAt: string;
}

export interface QualificationPathwayRule {
  id: string;
  sourceNodeId?: string;
  sourceCompetitionId?: string;
  sourceSeason: string;
  targetNodeId?: string;
  targetCompetitionId?: string;
  targetSeason: string;
  seatsCount: number;
  via: 'rank' | 'champion' | 'runner_up' | 'cup_winner' | 'playoff';
  rankFrom?: number;
  rankTo?: number;
  entryStageId?: string;
  duplicateFallback?: 'next_ranked_team' | 'losing_finalist' | 'playoff';
  duplicateFallbackPolicy?: string;
  handleWithdrawal: 'promote_next' | 'vacant_bye';
  withdrawnTeamIds?: string[];
  manualOverrideTeamIds?: string[];
  qualificationType?: string;
  overrideReasonAr?: string;
  priorityOrder: number;
  officialRegulationRef?: string;
  manualOverrides?: QualificationPathwayOverride[];
}

export interface TournamentEditLog {
  id: string;
  nodeId?: string;
  actorName?: string;
  actor?: string;
  summaryAr: string;
  createdAt?: string;
  at?: string;
}

export interface CategoryNode {
  id: string;
  parentId: string | null;
  sportType: SportType;
  nameAr: string;
  nameLatin: string;
  kind: CategoryKind;
  taxonomy?: {
    section?: TournamentCategorySection;
    continent?: string;
    ageCategory?: string;
    [key: string]: unknown;
  };
  ageGroup?: AgeGroup;
  season: string;
  archivedSeasons?: string[];
  upcomingSeasons?: string[];
  scheduleLockedSeasons?: string[];
  logoUrl?: string;
  order: number;
  isHidden?: boolean;
  teamCount?: number;
  promotionCount?: number;
  promotionPlayoffStart?: number;
  promotionPlayoffEnd?: number;
  promotionLabelAr?: string;
  promotionLabelLatin?: string;
  relegationCount?: number;
  africanCompCount?: number;
  continentalZonePreset?: ContinentalZonePreset;
  continentalLabelAr?: string;
  continentalLabelLatin?: string;
  secondaryContinentalCount?: number;
  secondaryContinentalPreset?: ContinentalZonePreset;
  secondaryContinentalLabelAr?: string;
  secondaryContinentalLabelLatin?: string;
  seasonZones?: Record<string, SeasonZoneConfig>;
  competitionFormat?: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
  teamGroupMap?: Record<string, string>;
  seasonTeamGroupMap?: Record<string, Record<string, string>>;
  gender?: 'men' | 'women' | 'open';
  genderCategory?: 'men' | 'women';
  competitionScope?: 'club' | 'national';
  tournamentSection?: TournamentCategorySection;
  ageCategory?: string;
  country?: string;
  continent?: string;
  federation?: string;
  tierLevel?: number;
  stages?: TournamentStageConfig[];
  rulesConfig?: TournamentRulesConfig;
  qualificationPathways?: QualificationPathwayRule[];
  tournamentNotesAr?: string;
  tournamentAuditLogs?: TournamentEditLog[];
  unifiedEntityId?: string;
  externalIds?: Record<string, string>;
  hideTopScorers?: boolean;
  entity_mode?: 'team_based' | 'individual' | 'combat_mma' | 'motorsport_f1' | string;
  external_api_id?: string;
  is_custom_edited?: boolean;
  is_protected_manual_source?: boolean;
  apiSource?: string;
  apiSport?: SportType;
  apiLeagueId?: number;
  apiCountry?: string;
  apiSeasonYear?: number;
  reviewStatus?: CatalogReviewStatus;
  createdByUid?: string;
  createdByName?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
}

export interface TeamStadiumRecord {
  nameAr: string;
  nameLatin: string;
  city?: string;
  country?: string;
  capacity?: number;
  surface?: string;
  openedYear?: number;
  geoCoords?: string;
  yearsUsed?: string;
  imageUrl?: string;
  isAlternate?: boolean;
}

export interface TeamHonorItem {
  titleAr: string;
  titleLatin: string;
  count: number;
  years: string[];
  scope?: 'national' | 'continental' | 'world' | 'friendly';
}

export interface TeamEditHistoryItem {
  id: string;
  actor: string;
  changeAr: string;
  at: string;
}

export interface Team {
  id: string;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  colorHex: string;
  sportType: SportType;
  nodeIds: string[];
  calendarNumbers?: Record<string, string>;
  gender?: 'men' | 'women' | 'open';
  is_custom_edited?: boolean;
  is_protected_manual_source?: boolean;
  apiSource?: string;
  apiTeamId?: number;
  apiExternalId?: number;
  apiSport?: SportType;
  countryName?: string;
  country?: string;
  city?: string;
  continent?: string;
  foundedYear?: number;
  foundersAr?: string;
  officialWebsite?: string;
  socialLinks?: SocialLinksConfig;
  alternativeNames?: string[];
  stadiumAr?: string;
  stadiumLatin?: string;
  stadiumNameAr?: string;
  stadiumNameLatin?: string;
  stadiumCity?: string;
  stadiumCapacity?: number;
  stadiumSurface?: string;
  stadiumOpenedYear?: number;
  stadiumGeoCoords?: string;
  stadiumYearsUsed?: string;
  stadiumImageUrl?: string;
  alternateStadiums?: TeamStadiumRecord[];
  coachName?: string;
  pastCoaches?: string[];
  notablePlayers?: string[];
  historySummaryAr?: string;
  titlesCount?: number;
  honors?: TeamHonorItem[];
  continentalParticipations?: string[];
  editHistory?: TeamEditHistoryItem[];
  unifiedTeamId?: string;
  externalIds?: Record<string, string>;
  reviewStatus?: CatalogReviewStatus;
  createdByUid?: string;
  createdByName?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
}

export type MatchStatus =
  | 'scheduled'
  | 'starting_soon'
  | 'first_half'
  | 'halftime'
  | 'second_half'
  | 'extra_time'
  | 'penalties'
  | 'paused'
  | 'live'
  | 'postponed'
  | 'cancelled'
  | 'finished'
  | 'finished_aet'
  | 'finished_pen';

export interface MatchEvent {
  minute: string;
  addedTime?: number;
  type:
    | 'goal'
    | 'own_goal'
    | 'penalty_goal'
    | 'penalty_missed'
    | 'disallowed_goal'
    | 'yellow'
    | 'red'
    | 'sub'
    | 'injury'
    | 'point'
    | 'penalty_shootout'
    | 'et_goal';
  playerAr: string;
  playerLatin: string;
  playerNumber?: number;
  assistAr?: string;
  assistLatin?: string;
  playerOutAr?: string;
  playerOutLatin?: string;
  period?:
    | '1H'
    | '2H'
    | 'ET1'
    | 'ET2'
    | 'PEN'
    | 'Q1'
    | 'Q2'
    | 'Q3'
    | 'Q4'
    | 'OT'
    | 'P1'
    | 'P2'
    | 'P3'
    | 'S1'
    | 'S2'
    | 'S3'
    | 'S4'
    | 'S5'
    | string;
  side: 'home' | 'away';
}

export interface MatchLineupPlayer {
  nameAr: string;
  nameLatin?: string;
  number?: number;
  position?: string;
  isCaptain?: boolean;
  substitutedMinute?: string;
}

export interface MatchStats {
  possessionHome?: number;
  shotsHome?: number;
  shotsAway?: number;
  shotsOnTargetHome?: number;
  shotsOnTargetAway?: number;
  cornersHome?: number;
  cornersAway?: number;
  foulsHome?: number;
  foulsAway?: number;
  yellowCardsHome?: number;
  yellowCardsAway?: number;
  redCardsHome?: number;
  redCardsAway?: number;
}

export interface MatchItem {
  id: string;
  nodeId: string;
  season: string;
  stageId?: string;
  round: string;
  date: string;
  time: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  regularHomeScore?: number | null;
  regularAwayScore?: number | null;
  extraTimeHomeScore?: number | null;
  extraTimeAwayScore?: number | null;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  status: MatchStatus;
  currentMinute?: number;
  addedTime?: number;
  livePeriod?: string;
  clockDisplay?: string;
  clockSyncedAt?: string;
  dataSourceName?: string;
  dataPriorityPolicy?: 'admin_override' | 'api_primary' | 'merge_safe';
  isResultApproved?: boolean;
  approvedBy?: string;
  postponedReasonAr?: string;
  postponedReasonLatin?: string;
  events?: MatchEvent[];
  stats?: MatchStats;
  lineupStatus?: 'unavailable' | 'expected' | 'official' | 'modified';
  lineupHome?: string[];
  lineupAway?: string[];
  lineupHomeDetails?: MatchLineupPlayer[];
  lineupAwayDetails?: MatchLineupPlayer[];
  subsHome?: MatchLineupPlayer[];
  subsAway?: MatchLineupPlayer[];
  coachHome?: string;
  coachAway?: string;
  formationHome?: string;
  formationAway?: string;
  isCupMatch?: boolean;
  cupStageIndex?: number;
  cupMatchIndex?: number;
  groupLabel?: string;
  venueName?: string;
  venueCity?: string;
  referee?: string;
  apiFixtureId?: number;
  apiSport?: SportType;
  unifiedMatchId?: string;
  isManual?: boolean;
  externalIds?: Record<string, string>;
  is_custom_edited?: boolean;
  reviewStatus?: CatalogReviewStatus;
  createdByUid?: string;
  createdByName?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
}

export interface StandingManualAdjustment {
  id: string;
  nodeId: string;
  season: string;
  teamId: string;
  pointsDelta: number;
  manualOrder?: number;
  overridePlayed?: number;
  overrideWon?: number;
  overrideDrawn?: number;
  overrideLost?: number;
  overrideScored?: number;
  overrideConceded?: number;
  overridePoints?: number;
  overrideDiff?: number;
  source?: 'manual' | 'api_import' | string;
  is_custom_edited?: boolean;
}

export interface CalculatedStandingRow {
  rank: number;
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  pointsDelta: number;
  postponedCount?: number;
  unplayedCount?: number;
}

export interface AthleteItem {
  id: string;
  sportType: SportType;
  nodeId?: string;
  gender: 'men' | 'women';
  fullNameAr: string;
  fullNameLatin: string;
  age: number;
  specialtyAr: string;
  specialtyLatin: string;
  countryCode: string;
  photoUrl: string;
  gold: number;
  silver: number;
  bronze: number;
  rankPoints: number;
  order: number;
  season?: string;
  wins?: number;
  losses?: number;
  titles?: number;
  clubOrTeamAr?: string;
  clubOrTeamLatin?: string;
  updatedAt?: string;
}

export interface NewsArticle {
  id: string;
  titleAr: string;
  titleLatin: string;
  bodyAr: string;
  bodyLatin: string;
  imageUrl?: string;
  isAdPost?: boolean;
  adLink?: string;
  authorName: string;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  createdAt: string;
  updatedAt?: string;
  isPinned?: boolean;
  pinnedAt?: string;
  commentsLocked?: boolean;
}

export interface NewsComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorBadge?: string;
  authorFavoriteLogo?: string;
  isAdminAuthor?: boolean;
  parentId?: string;
  text: string;
  likesCount?: number;
  dislikesCount?: number;
  likedByIds?: string[];
  dislikedByIds?: string[];
  likedByAuthor?: boolean;
  createdAt: string;
}

export interface AdBannerItem {
  id: string;
  imageUrl: string;
  linkUrl: string;
  altText: string;
  active: boolean;
  cropX?: number;
  cropY?: number;
  cropZoom?: number;
  fitMode?: 'cover' | 'contain';
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

export interface AppNotification {
  id: string;
  targetType: 'all' | 'team';
  teamId?: string;
  titleAr: string;
  titleLatin: string;
  messageAr: string;
  messageLatin: string;
  createdAt: string;
}

export type EditorPermission =
  | 'news'
  | 'results'
  | 'standings'
  | 'competitions'
  | 'moderation'
  | 'sponsors'
  | 'import'
  | 'export'
  | 'ai_use'
  | 'settings'
  | 'backups'
  | 'both'
  | 'all';

export interface EditorAccess {
  id: string;
  name: string;
  email?: string;
  accessCode: string;
  permission: 'news' | 'results' | 'both' | EditorPermission;
  permissions?: EditorPermission[];
  customRoleId?: string;
  allowedAiProviders?: AiProviderId[];
  dailyAiLimit?: number;
  active: boolean;
  createdAt: string;
}

export interface CustomRoleTemplate {
  id: string;
  nameAr: string;
  nameLatin: string;
  descriptionAr?: string;
  permissions: EditorPermission[];
  allowedAiProviders?: AiProviderId[];
  dailyAiLimit?: number;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  role: 'admin' | 'editor' | 'system';
  action: string;
  targetType?: string;
  targetId?: string;
  detailsAr: string;
  createdAt: string;
}

export interface CatalogBackupSnapshot {
  id: string;
  labelAr: string;
  createdBy: string;
  createdAt: string;
  counts: {
    categories: number;
    teams: number;
    matches: number;
    topScorers: number;
    athletes: number;
  };
  categories?: CategoryNode[];
  teams?: Team[];
  matches?: MatchItem[];
  topScorers?: TopScorerItem[];
  athletes?: AthleteItem[];
  categoriesJson?: string;
  teamsJson?: string;
  matchesJson?: string;
  topScorersJson?: string;
}

export interface ImportHistoryRecord {
  id: string;
  fileName: string;
  format: string;
  importedMatches: number;
  importedTeams: number;
  skippedDuplicates: number;
  errorsCount: number;
  createdBy: string;
  createdAt: string;
}

export interface PublicUserProfile {
  uid: string;
  registrationNumber?: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  favoriteTeamId?: string;
  favoriteTeamIds: string[];
  favoriteNodeIds?: string[];
  favoriteAthleteIds?: string[];
  badge?: string;
  isBanned: boolean;
  bannedUntil?: string;
  banReasonAr?: string;
  country?: string;
  wilaya?: string;
  scorePoints?: number;
  authProvider?: 'firebase' | 'telegram' | 'supabase';
  updatedAt?: string;
}

export interface PrivateUserProfile {
  uid: string;
  fullName: string;
  email: string;
  birthYear?: number;
  country?: string;
  wilaya?: string;
  pinHint?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialLinksConfig {
  facebook?: string;
  instagram?: string;
  youtube?: string;
  tiktok?: string;
  telegram?: string;
  x?: string;
  website?: string;
}

export type AiProviderId = 'gemini' | 'grok';

export interface SponsorItem {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl?: string;
  roleLabelAr?: string;
  roleLabelLatin?: string;
  active: boolean;
  order: number;
}

export interface ShareTemplateConfig {
  id: string;
  nameAr: string;
  nameLatin: string;
  layoutStyle: 'emerald_gold' | 'royal_dark' | 'clean_light' | 'crimson_pro';
  bgPrimaryHex: string;
  bgSecondaryHex: string;
  accentHex: string;
  textHex: string;
  subtitleHex?: string;
  scoreBgHex?: string;
  scoreTextHex?: string;
  dividerHex?: string;
  cardSurfaceHex?: string;
  showDzLogo: boolean;
  showCompetitionLogo: boolean;
  showSponsors: boolean;
  customFooterAr?: string;
  customFooterLatin?: string;
  fontFamily?: 'Cairo' | 'IBM Plex Sans Arabic' | 'Readex Pro' | 'Cinzel' | 'sans-serif';
  fontSizeScale?: number;
  fontWeightMode?: 'normal' | 'bold' | 'heavy';
  textShadowStrength?: number;
  overlayPattern?: 'none' | 'pitch_lines' | 'diagonal_stripes' | 'spotlight';
  headerTextAlign?: 'center' | 'right' | 'left';
  dzLogoSize?: number;
  dzLogoPos?: 'start' | 'center' | 'end';
  compLogoSize?: number;
  compLogoPos?: 'end' | 'start' | 'center';
  teamLogoSize?: number;
  matchCardOpacity?: number;
  sponsorSize?: number;
  aspectPreset?: 'auto' | 'portrait_4_5' | 'story_9_16' | 'landscape_16_9';
  showFrameBorder?: boolean;
}

export interface AppSettings {
  adminCode: string;
  adminCommentName: string;
  contactTextAr: string;
  contactTextLatin: string;
  aboutTextAr: string;
  aboutTextLatin: string;
  privacyPolicyAr: string;
  privacyPolicyLatin: string;
  disclaimerAr: string;
  disclaimerLatin: string;
  socialLinks?: SocialLinksConfig;
  customSeasons?: string[];
  adBannerVisible?: boolean;
  adBannerPages?: {
    home?: boolean;
    matches?: boolean;
    standings?: boolean;
    favorites?: boolean;
    chatGeneral?: boolean;
    chatPublicGroups?: boolean;
    chatPrivateGroups?: boolean;
  };
  maintenanceMode?: boolean;
  maintenanceMessageAr?: string;
  maintenanceLinkUrl?: string;
  featuredMatchId?: string;
  globalChatFrozen?: boolean;
  hideAllTopScorers?: boolean;
  hiddenSportIds?: SportType[];
  sponsors?: SponsorItem[];
  shareTemplates?: ShareTemplateConfig[];
  selectedShareTemplateId?: string;
  activeAiProvider?: AiProviderId;
  aiModelOverrides?: Partial<Record<AiProviderId, string>>;
  chatBackend?: 'firestore' | 'supabase';
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  customDomainUrl?: string;
  tournamentSections?: Array<{
    id: TournamentCategorySection;
    nameAr: string;
    nameLatin: string;
    enabled: boolean;
    order: number;
  }>;
  chatModerationPolicy?: ModerationPolicyConfig;
  chatScheduledAds?: ChatScheduledAd[];
  teamInviteCooldownDays?: number;
  footballDataSync?: {
    enabled?: boolean;
    intervalMinutes?: number;
    lastSyncedAt?: string;
    lastSyncStatus?: 'ok' | 'error';
    lastSyncSummary?: string;
    syncStandingsOnAuto?: boolean;
  };
  oddsApiSync?: OddsApiSyncSettings;
  lirfSync?: {
    enabled?: boolean;
    intervalMinutes?: number;
    lastSyncedAt?: string;
    lastSyncStatus?: 'ok' | 'error';
    lastSyncSummary?: string;
    selectedBranchId?: string;
  };
  multiProviderSync?: {
    enabled?: boolean;
    intervalMinutes?: number;
    enabledSourceIds?: string[];
    lastSyncedAt?: string;
    lastSyncStatus?: 'ok' | 'error';
    lastSyncSummary?: string;
  };
  cloudDistributionMode?: 'cloud_first' | 'hybrid';
  blockedCategoryIds?: string[];
  blockedCountries?: string[];
  blockedProviderKeys?: string[];
  worldNationOverrides?: Record<string, WorldNationOverride>;
}

export type WorldNationSportId = 'football' | 'basketball' | 'handball' | 'volleyball' | 'futsal';

export interface WorldNationTrophyEntry {
  competitionKey: string;
  titleAr: string;
  titleLatin: string;
  scope: 'world' | 'continental' | 'olympic' | 'regional';
  continent?: 'africa' | 'europe' | 'asia' | 'south_america' | 'north_america' | 'oceania' | 'world';
  count: number;
  years?: string[];
}

export interface WorldNationStadiumEntry {
  nameAr: string;
  nameLatin: string;
  cityAr?: string;
  capacity?: number;
  isPrimary?: boolean;
}

export interface WorldNationSportProfile {
  recognized?: boolean;
  federationNameAr?: string;
  stadiums: WorldNationStadiumEntry[];
  trophies: WorldNationTrophyEntry[];
}

export interface WorldNationOverride {
  countryCanonical: string;
  nameAr?: string;
  nameLatin?: string;
  customFlagUrl?: string;
  bySport?: Partial<Record<WorldNationSportId, WorldNationSportProfile>>;
}

export interface OddsApiDiscoveredSport {
  key: string;
  group: string;
  title: string;
  description?: string;
  active: boolean;
  hasOutrights?: boolean;
  sportType: 'football' | 'basketball' | 'handball' | 'volleyball' | 'futsal' | 'individual';
  suggestedFdCode?: string;
  inferredCountry?: string;
  competitionScope?: 'club' | 'national';
  kind?: 'league' | 'cup' | 'individual';
  logoUrl?: string;
}

export interface OddsApiSyncSettings {
  quotaMonthlyLimit?: number;
  quotaUsed?: number;
  quotaRemaining?: number;
  quotaLastCost?: number;
  quotaMonthKey?: string;
  syncMode?: 'eco_single_credit' | 'selected_scores';
  daysFrom?: number;
  selectedSportKeys?: string[];
  visibleSportKeys?: string[];
  mappedNodeBySportKey?: Record<string, string>;
  discoveredSports?: OddsApiDiscoveredSport[];
  sportsImportedAt?: string;
  lastSyncedAt?: string;
  lastSyncStatus?: 'ok' | 'error';
  lastSyncSummary?: string;
  scheduleEnabled?: boolean;
  scheduleStartAt?: string;
  scheduleIntervalMinutes?: number;
  scheduleMaxRuns?: number;
  scheduleRunsDone?: number;
}

export interface AnalyticsStats {
  totalGuestVisits: number;
  totalSessionSeconds: number;
  byCountry: Record<string, number>;
  byWilaya: Record<string, number>;
  byHour: number[];
  todayVisits?: number;
  todayGuestVisits?: number;
  todayRegisteredVisits?: number;
  activeLastHour?: number;
  activeNow?: number;
  totalRecordedVisits?: number;
  phoneInstallsCount?: number;
  phoneInstallsAndroid?: number;
  phoneInstallsIos?: number;
  phoneInstallsOther?: number;
  phoneInstallsGuest?: number;
  phoneInstallsRegistered?: number;
  lastRefreshedAt?: string;
}

export interface CustomSportConfig {
  id: SportType;
  nameAr: string;
  nameLatin: string;
  emoji: string;
  mode: 'team' | 'individual' | 'olympics';
  logoUrl?: string;
  scoringPreset?: 'football_3_1_0' | 'basketball_2_1_no_draw' | 'handball_2_1_0' | 'volleyball_sets' | 'custom';
  defaultRules?: TournamentRulesConfig;
}

export type PredictionOutcome = 'home' | 'draw' | 'away';
export type PredictionOverGoals = 1 | 2 | 3 | 4;

export interface MatchPrediction {
  id: string;
  userId: string;
  matchId: string;
  outcome?: PredictionOutcome;
  overGoals?: PredictionOverGoals;
  homeOverGoals?: PredictionOverGoals;
  awayOverGoals?: PredictionOverGoals;
  awardedPoints?: number;
  settled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PredictionLeaderboardEntry {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  favoriteTeamId?: string;
  badge?: string;
  totalPoints: number;
  winsCount: number;
  lossesCount: number;
  correctOutcomes: number;
  correctOvers: number;
  totalPredictions: number;
  settledPredictions?: number;
  accuracyPct?: number;
  currentStreak?: number;
  bestStreak?: number;
}

export type ChatGroupStatus = 'active' | 'suspended' | 'locked';

export type ChatGroupType = 'team' | 'national' | 'tournament' | 'admin_official';

export type ChatPrivacyLevel = 'open' | 'private';

export interface ChatRetentionPolicy {
  maxMessages: number;
  mode: 'delete' | 'archive';
  retentionDays: number;
  exemptPinned: boolean;
  exemptActiveAds: boolean;
}

export interface ChatInviteCodeConfig {
  code: string;
  maxUses: number;
  usesCount: number;
  expiresAt?: string;
  autoRotate?: boolean;
  failedAttempts?: number;
  lockedUntil?: string;
  revoked?: boolean;
}

export interface ChatGroup {
  id: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  sportType?: SportType;
  teamId: string;
  allowedTeamIds?: string[];
  groupType?: ChatGroupType;
  privacyLevel?: ChatPrivacyLevel;
  joinRules?: string;
  memberPermissions?: {
    canInvite?: boolean;
    slowModeSeconds?: number;
    allowTrustedLinks?: boolean;
  };
  notificationSettings?: {
    notifyOnJoinRequest?: boolean;
    muteNonMentions?: boolean;
  };
  moderationConfig?: {
    strictness: 'low' | 'medium' | 'high';
    blockLinks: boolean;
    allowTrustedLinks: boolean;
    autoMuteMinutes: number;
  };
  maxMembers?: number;
  retentionPolicy?: ChatRetentionPolicy;
  inviteCodeConfig?: ChatInviteCodeConfig;
  createdByAdmin?: boolean;
  founderId: string;
  founderName: string;
  founderLastActiveAt: string;
  status: ChatGroupStatus;
  memberCount: number;
  messageCount: number;
  inviteCode: string;
  lastMessageAt: string;
  lastTeamInviteAt?: string;
  pinnedAnnouncementTitle?: string;
  pinnedAnnouncementText?: string;
  pinnedAnnouncementActive?: boolean;
  pendingTransferToUid?: string;
  pendingTransferToName?: string;
  pendingTransferCandidateIndex?: number;
  pendingTransferDeclinedUids?: string[];
  pendingTransferOfferedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatGroupMember {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  favoriteTeamId?: string;
  badge?: string;
  role: 'founder' | 'moderator' | 'member';
  status: 'active' | 'muted' | 'kicked' | 'banned';
  mutedUntil?: string;
  banReason?: string;
  joinedAt: string;
  lastActiveAt?: string;
}

export interface ChatMessage {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorTeamLogo?: string;
  authorBadge?: string;
  isAdminAuthor?: boolean;
  isModeratorAuthor?: boolean;
  isPinned?: boolean;
  isAd?: boolean;
  adId?: string;
  adImageUrl?: string;
  adLinkUrl?: string;
  moderationState?: 'approved' | 'held' | 'deleted';
  type: 'text' | 'gif' | 'ad' | 'system';
  text?: string;
  gifId?: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToText?: string;
  createdAt: string;
}

export interface ChatJoinRequest {
  id: string;
  groupId: string;
  groupName: string;
  uid: string;
  username: string;
  displayName: string;
  favoriteTeamId?: string;
  sportType?: SportType;
  inviteCodeUsed?: string;
  viaLink?: boolean;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ChatGroupInvitation {
  id: string;
  groupId: string;
  groupName: string;
  teamId: string;
  invitedByUid: string;
  invitedByName: string;
  targetType: 'team' | 'user';
  targetUserId?: string;
  weekKey?: string;
  monthKey?: string;
  createdAt: string;
}

export interface ChatInviteResponse {
  id: string;
  uid: string;
  groupId: string;
  decision: 'accepted' | 'declined' | 'blocked_all';
  updatedAt: string;
}

export interface ChatUserAlert {
  id: string;
  uid: string;
  type:
    | 'group_deleted_inactivity'
    | 'founder_transfer_offer'
    | 'kicked'
    | 'join_approved'
    | 'join_rejected'
    | 'moderation_warning'
    | 'cleanup_notice';
  groupId: string;
  groupName: string;
  teamId?: string;
  messageAr: string;
  messageLatin: string;
  read: boolean;
  createdAt: string;
}

export interface ChatAnnouncementDoc {
  id: string;
  title?: string;
  text: string;
  active: boolean;
  updatedAt: string;
}

export interface ModerationPolicyConfig {
  strictness: 'low' | 'medium' | 'high';
  blockedWordsAr: string[];
  blockedWordsFr: string[];
  blockedWordsEn: string[];
  allowedDomains: string[];
  blockedDomains: string[];
  exemptGroupIds: string[];
  spamWindowSeconds: number;
  spamMaxMessages: number;
  blockPiiPatterns: boolean;
}

export type ModerationActionLevel =
  | 'allowed'
  | 'warned'
  | 'held'
  | 'deleted'
  | 'muted'
  | 'suspended'
  | 'escalated_mod'
  | 'escalated_admin';

export interface ModerationIncident {
  id: string;
  groupId: string;
  messageId?: string;
  authorId: string;
  authorName: string;
  content: string;
  category:
    | 'profanity'
    | 'harassment'
    | 'threat'
    | 'hate'
    | 'spam'
    | 'duplicate'
    | 'phishing_link'
    | 'unapproved_ad'
    | 'pii'
    | 'rule_violation';
  severity: 'low' | 'medium' | 'high' | 'critical';
  actionTaken: ModerationActionLevel;
  reasonAr: string;
  status: 'pending' | 'republished' | 'confirmed_deleted' | 'resolved';
  reviewedBy?: string;
  createdAt: string;
}

export interface ChatScheduledAd {
  id: string;
  title: string;
  text: string;
  imageUrl?: string;
  linkUrl?: string;
  targetScope: 'all' | 'specific' | 'competition' | 'team';
  targetGroupIds?: string[];
  competitionId?: string;
  teamId?: string;
  startAt: string;
  endAt: string;
  scheduledAt?: string;
  maxImpressions: number;
  minIntervalMinutes: number;
  impressionsCount: number;
  clicksCount: number;
  active: boolean;
  approvedByAdmin: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ChatArchiveBatch {
  id: string;
  groupId: string;
  archivedAt: string;
  count: number;
  reason: string;
  messages: ChatMessage[];
}

export interface ChatAdminNote {
  id: string;
  groupId: string;
  authorUid: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface PlayerSquadMember {
  id: string;
  apiPlayerId?: number;
  nameAr: string;
  nameLatin: string;
  age?: number;
  number?: number;
  position: string;
  nationality?: string;
  photoUrl?: string;
  season?: string;
  fromDate?: string;
  toDate?: string;
  previousTeams?: string[];
}

export interface TeamSquadRecord {
  teamId: string;
  apiTeamId?: number;
  sportType: SportType;
  coachName?: string;
  stadiumAr?: string;
  stadiumLatin?: string;
  stadiumCity?: string;
  stadiumCapacity?: number;
  stadiumImageUrl?: string;
  players: PlayerSquadMember[];
  updatedAt: string;
}

export interface TopScorerItem {
  id: string;
  nodeId: string;
  season: string;
  rank: number;
  apiPlayerId?: number;
  apiTeamId?: number;
  playerNameAr: string;
  playerNameLatin: string;
  playerPhotoUrl?: string;
  nationality?: string;
  teamId?: string;
  teamName?: string;
  teamNameAr: string;
  teamNameLatin: string;
  teamLogoUrl?: string;
  goals: number;
  assists?: number;
  penalties?: number;
  appearances?: number;
  sportType?: SportType;
  isManual?: boolean;
  isHidden?: boolean;
}
