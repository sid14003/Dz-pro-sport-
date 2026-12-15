import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  inferContinentKeyFromNode,
  isRawOddsSlug,
  localizeOddsCompetitionMeta,
} from '../src/utils/countryFlags';
import {
  formatBanRemaining,
  inferNodeFederation,
  isUserCurrentlyBanned,
} from '../src/utils/standingsEngine';
import {
  CURATED_BHV_COMPETITIONS,
  CURATED_FOOTBALL_CLUBS_BY_COUNTRY,
  CURATED_FOOTBALL_COMPETITIONS,
  CURATED_CONTINENTAL_AND_WORLD_COMPETITIONS,
  applyCuratedCoverageToCatalog,
} from '../src/data/curatedCountryCatalog';
import {
  findDuplicateTeamClusters,
  mergeDuplicateClubCluster,
} from '../src/utils/clubVaultHelpers';
import {
  approveCatalogItems,
  canDeleteCatalogItem,
  isCatalogItemVisibleToUser,
  reconcileActorCatalogWrite,
  rejectCatalogItems,
} from '../src/utils/reviewQueueHelpers';
import type { CategoryNode, MatchItem, Team } from '../src/types/dzsport';

describe('Phase 3 Integrity: Routing, Slugs, Curated Leagues, Vault Dedup, Scorekeeper RBAC & Live Bans', () => {
  it('routes CONCACAF vs CAF competitions accurately without cross-continent contamination', () => {
    const concacafGold: CategoryNode = {
      id: 'odds-soccer_concacaf_gold_cup',
      parentId: null,
      sportType: 'football',
      kind: 'cup',
      nameAr: 'CONCACAF Gold Cup',
      nameLatin: 'CONCACAF Gold Cup',
      tournamentSection: 'national_teams',
      season: '2025',
      order: 1,
    };
    const leaguesCup: CategoryNode = {
      id: 'odds-soccer_concacaf_leagues_cup',
      parentId: null,
      sportType: 'football',
      kind: 'cup',
      nameAr: 'Leagues Cup',
      nameLatin: 'Leagues Cup',
      tournamentSection: 'continental_cups',
      season: '2025',
      order: 2,
    };
    const concacafChamps: CategoryNode = {
      id: 'odds-soccer_concacaf_champions_cup',
      parentId: null,
      sportType: 'football',
      kind: 'cup',
      nameAr: 'CONCACAF Champions Cup',
      nameLatin: 'CONCACAF Champions Cup',
      tournamentSection: 'continental_cups',
      season: '2025',
      order: 3,
    };
    const cafChamps: CategoryNode = {
      id: 'odds-soccer_caf_champions_league',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'دوري أبطال أفريقيا',
      nameLatin: 'CAF Champions League',
      tournamentSection: 'continental_cups',
      season: '2025/2026',
      order: 4,
    };

    assert.equal(inferNodeFederation(concacafGold), 'concacaf');
    assert.equal(inferNodeFederation(leaguesCup), 'concacaf');
    assert.equal(inferNodeFederation(concacafChamps), 'concacaf');
    assert.equal(inferNodeFederation(cafChamps), 'caf');

    assert.equal(inferContinentKeyFromNode(concacafGold), 'north_america');
    assert.equal(inferContinentKeyFromNode(leaguesCup), 'north_america');
    assert.equal(inferContinentKeyFromNode(concacafChamps), 'north_america');
    assert.equal(inferContinentKeyFromNode(cafChamps), 'africa');
  });

  it('localizes raw Odds API slugs to Arabic/Latin display titles', () => {
    assert.equal(isRawOddsSlug('soccer_caf_champions_league'), true);
    assert.equal(isRawOddsSlug('soccer_concacaf_champions_cup'), true);
    assert.equal(isRawOddsSlug('دوري أبطال أفريقيا'), false);

    const goldMeta = localizeOddsCompetitionMeta('soccer_concacaf_gold_cup');
    const cafMeta = localizeOddsCompetitionMeta('soccer_caf_champions_league');
    const concacafMeta = localizeOddsCompetitionMeta('soccer_concacaf_champions_cup');
    const leaguesCupMeta = localizeOddsCompetitionMeta('soccer_concacaf_leagues_cup');

    assert.ok(goldMeta && /[\u0600-\u06FF]/.test(goldMeta.nameAr));
    assert.ok(cafMeta && /[\u0600-\u06FF]/.test(cafMeta.nameAr));
    assert.ok(concacafMeta && /[\u0600-\u06FF]/.test(concacafMeta.nameAr));
    assert.ok(leaguesCupMeta && /[\u0600-\u06FF]/.test(leaguesCupMeta.nameAr));
    assert.equal(isRawOddsSlug(cafMeta?.nameAr), false);
    assert.equal(isRawOddsSlug(concacafMeta?.nameAr), false);
  });

  it('enforces curated league counts (Brazil 20, Argentina 30 Zona A/B, MLS 30, DZ 16, TUN 16, EGY 18) and BHV coverage', () => {
    const brazil = CURATED_FOOTBALL_COMPETITIONS.find((c) => c.id === 'fd-bsa');
    const argentina = CURATED_FOOTBALL_COMPETITIONS.find(
      (c) => c.id === 'odds-soccer_argentina_primera_division'
    );
    const mls = CURATED_FOOTBALL_COMPETITIONS.find((c) => c.id === 'odds-soccer_usa_mls');
    const algeria = CURATED_FOOTBALL_COMPETITIONS.find((c) => c.id === 'dz-ligue-1');
    const tunisia = CURATED_FOOTBALL_COMPETITIONS.find((c) => c.id === 'tun-ligue-1');
    const egypt = CURATED_FOOTBALL_COMPETITIONS.find((c) => c.id === 'egy-premier-league');

    assert.equal(brazil?.teamCount, 20);
    assert.equal(argentina?.kind, 'folder');
    assert.equal(mls?.kind, 'folder');
    assert.equal(algeria?.teamCount, 16);
    assert.equal(tunisia?.teamCount, 16);
    assert.equal(egypt?.teamCount, 18);

    assert.equal(CURATED_FOOTBALL_CLUBS_BY_COUNTRY.Argentina.length, 30);
    assert.equal(CURATED_FOOTBALL_CLUBS_BY_COUNTRY['United States'].length, 30);
    assert.equal(CURATED_FOOTBALL_CLUBS_BY_COUNTRY.Brazil.length, 20);
    assert.equal(CURATED_FOOTBALL_CLUBS_BY_COUNTRY.Tunisia.length, 16);
    assert.equal(CURATED_FOOTBALL_CLUBS_BY_COUNTRY.Egypt.length, 18);

    const sportsCovered = new Set(CURATED_BHV_COMPETITIONS.map((c) => c.sportType));
    assert.ok(sportsCovered.has('basketball'));
    assert.ok(sportsCovered.has('handball'));
    assert.ok(sportsCovered.has('volleyball'));
    assert.ok(CURATED_CONTINENTAL_AND_WORLD_COMPETITIONS.length >= 10);

    const hydrated = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
    });
    const argFolderNode = hydrated.categories.find(
      (c) => c.id === 'odds-soccer_argentina_primera_division'
    );
    assert.equal(argFolderNode?.kind, 'folder');
    const argBranches = hydrated.categories.filter(
      (c) => c.parentId === 'odds-soccer_argentina_primera_division'
    );
    assert.equal(argBranches.length, 2);
    assert.equal(argBranches[0].teamCount, 15);
    assert.equal(argBranches[1].teamCount, 15);
    const argBranchIds = new Set(argBranches.map((b) => b.id));
    const argTeams = hydrated.teams.filter((t) =>
      t.nodeIds.some((nid) => argBranchIds.has(nid))
    );
    assert.equal(argTeams.length, 30);

    const mlsBranches = hydrated.categories.filter(
      (c) => c.parentId === 'odds-soccer_usa_mls'
    );
    assert.equal(mlsBranches.length, 2);
    const mlsBranchIds = new Set(mlsBranches.map((b) => b.id));
    const mlsTeams = hydrated.teams.filter((t) =>
      t.nodeIds.some((nid) => mlsBranchIds.has(nid))
    );
    assert.equal(mlsTeams.length, 30);
  });

  it('deduplicates compatible duplicate clubs and merges matches without merging distinct countries', () => {
    const teamA: Team = {
      id: 't-mca-1',
      sportType: 'football',
      nameAr: 'مولودية الجزائر',
      nameLatin: 'MC Alger',
      shortCode: 'MCA',
      colorHex: '#15803D',
      country: 'Algeria',
      nodeIds: ['dz-ligue-1'],
      apiTeamId: 4001,
    };
    const teamADup: Team = {
      id: 't-mca-2',
      sportType: 'football',
      nameAr: 'نادي مولودية الجزائر',
      nameLatin: 'Mouloudia Club Alger',
      shortCode: 'MCA',
      colorHex: '#15803D',
      country: 'Algeria',
      nodeIds: ['dz-cup'],
      apiTeamId: 4001,
    };
    const teamForeignSameName: Team = {
      id: 't-ittihad-sa',
      sportType: 'football',
      nameAr: 'نادي الاتحاد',
      nameLatin: 'Al Ittihad',
      shortCode: 'ITT',
      colorHex: '#CA8A04',
      country: 'Saudi Arabia',
      nodeIds: ['odds-soccer_saudi_pro_league'],
    };
    const teamForeignOtherCountry: Team = {
      id: 't-ittihad-ly',
      sportType: 'football',
      nameAr: 'نادي الاتحاد',
      nameLatin: 'Al Ittihad',
      shortCode: 'ITL',
      colorHex: '#DC2626',
      country: 'Libya',
      nodeIds: ['lby-league'],
    };

    const clusters = findDuplicateTeamClusters([
      teamA,
      teamADup,
      teamForeignSameName,
      teamForeignOtherCountry,
    ]);

    assert.equal(clusters.length, 1);
    assert.deepEqual(
      new Set(clusters[0].teams.map((t) => t.id)),
      new Set(['t-mca-1', 't-mca-2'])
    );

    const match: MatchItem = {
      id: 'm-cup-1',
      nodeId: 'dz-cup',
      season: '2026/2027',
      round: 'الدور 16',
      date: '2026-12-10',
      time: '19:00',
      homeTeamId: 't-mca-2',
      awayTeamId: 't-ittihad-sa',
      homeScore: 2,
      awayScore: 1,
      status: 'finished',
    };

    const merged = mergeDuplicateClubCluster(
      [teamA, teamADup, teamForeignSameName],
      [match],
      ['t-mca-1', 't-mca-2'],
      't-mca-1'
    );
    assert.equal(merged.removedCount, 1);
    assert.equal(merged.remappedMatchCount, 1);
    const primary = merged.teams.find((t) => t.id === 't-mca-1');
    assert.ok(primary);
    assert.ok(primary?.nodeIds.includes('dz-ligue-1') && primary?.nodeIds.includes('dz-cup'));
    assert.equal(merged.matches[0].homeTeamId, 't-mca-1');
  });

  it('enforces scorekeeper review-queue visibility, add-without-delete, and admin approve/reject workflow', () => {
    const existingApproved: CategoryNode = {
      id: 'cat-approved',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'بطولة معتمدة',
      nameLatin: 'Approved League',
      season: '2026/2027',
      order: 1,
      reviewStatus: 'approved',
      createdByUid: 'admin-1',
    };
    const skOwnPending: CategoryNode = {
      id: 'cat-sk-1',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'إضافة مدوّن 1',
      nameLatin: 'SK1 Addition',
      season: '2026/2027',
      order: 2,
      reviewStatus: 'pending_review',
      createdByUid: 'sk-1',
    };
    const skOtherPending: CategoryNode = {
      id: 'cat-sk-2',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'إضافة مدوّن 2',
      nameLatin: 'SK2 Addition',
      season: '2026/2027',
      order: 3,
      reviewStatus: 'pending_review',
      createdByUid: 'sk-2',
    };
    const rejectedItem: CategoryNode = {
      id: 'cat-rej',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'مرفوض',
      nameLatin: 'Rejected',
      season: '2026/2027',
      order: 4,
      reviewStatus: 'rejected',
      createdByUid: 'sk-1',
    };

    // Public viewer visibility
    assert.equal(isCatalogItemVisibleToUser(existingApproved, { isAdmin: false }), true);
    assert.equal(isCatalogItemVisibleToUser(skOwnPending, { isAdmin: false }), false);
    assert.equal(isCatalogItemVisibleToUser(rejectedItem, { isAdmin: false }), false);

    // Scorekeeper 1 visibility
    assert.equal(isCatalogItemVisibleToUser(skOwnPending, { isAdmin: false, uid: 'sk-1' }), true);
    assert.equal(isCatalogItemVisibleToUser(skOtherPending, { isAdmin: false, uid: 'sk-1' }), false);

    // Admin sees everything
    assert.equal(isCatalogItemVisibleToUser(skOtherPending, { isAdmin: true, uid: 'admin-1' }), true);
    assert.equal(isCatalogItemVisibleToUser(rejectedItem, { isAdmin: true, uid: 'admin-1' }), true);

    // Delete permissions
    assert.equal(canDeleteCatalogItem(existingApproved, { isAdmin: false, uid: 'sk-1' }), false);
    assert.equal(canDeleteCatalogItem(skOwnPending, { isAdmin: false, uid: 'sk-1' }), true);
    assert.equal(canDeleteCatalogItem(existingApproved, { isAdmin: true, uid: 'admin-1' }), true);

    // Scorekeeper tries to delete existingApproved, self-approve skOwnPending, and add a new item
    const brandNew: CategoryNode = {
      id: 'cat-new-sk',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'دوري جديد',
      nameLatin: 'New League',
      season: '2026/2027',
      order: 5,
    };
    const reconciled = reconcileActorCatalogWrite(
      [existingApproved, skOwnPending],
      [{ ...skOwnPending, reviewStatus: 'approved' }, brandNew],
      { isAdmin: false, uid: 'sk-1', name: 'Scorekeeper One' }
    );

    assert.equal(reconciled.blockedDeletesCount, 1);
    assert.equal(reconciled.stampedPendingCount, 1);
    assert.ok(reconciled.items.some((c) => c.id === 'cat-approved'));
    const restoredPending = reconciled.items.find((c) => c.id === 'cat-sk-1');
    assert.equal(restoredPending?.reviewStatus, 'pending_review');
    const stampedNew = reconciled.items.find((c) => c.id === 'cat-new-sk');
    assert.equal(stampedNew?.reviewStatus, 'pending_review');
    assert.equal(stampedNew?.createdByUid, 'sk-1');

    // Super Admin approves brandNew and rejects skOwnPending
    const approved = approveCatalogItems(reconciled.items, new Set(['cat-new-sk']), 'admin-1');
    assert.equal(approved.find((c) => c.id === 'cat-new-sk')?.reviewStatus, 'approved');
    assert.equal(approved.find((c) => c.id === 'cat-new-sk')?.reviewedByUid, 'admin-1');

    const rejected = rejectCatalogItems(approved, new Set(['cat-sk-1']), 'reject', 'admin-1');
    assert.equal(rejected.find((c) => c.id === 'cat-sk-1')?.reviewStatus, 'rejected');

    const deleted = rejectCatalogItems(rejected, new Set(['cat-sk-1']), 'delete', 'admin-1');
    assert.equal(deleted.some((c) => c.id === 'cat-sk-1'), false);
  });

  it('evaluates timed and permanent user bans accurately', () => {
    const futureIso = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();

    assert.equal(isUserCurrentlyBanned({ isBanned: true }), true);
    assert.equal(isUserCurrentlyBanned({ isBanned: true, bannedUntil: futureIso }), true);
    assert.equal(isUserCurrentlyBanned({ isBanned: true, bannedUntil: pastIso }), false);
    assert.equal(isUserCurrentlyBanned({ isBanned: false, bannedUntil: futureIso }), false);
    assert.equal(isUserCurrentlyBanned(null), false);

    assert.equal(formatBanRemaining(undefined, true), 'حظر دائم');
    assert.match(formatBanRemaining(futureIso, true), /ساعة|دقيقة|يوم/);
    assert.equal(formatBanRemaining(pastIso, true), 'انتهت مدة الحظر');
  });
});
