import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_BHV_COMPETITIONS,
  applyCuratedCoverageToCatalog,
} from '../src/data/curatedCountryCatalog';
import {
  ALGERIA_INTER_REGIONS_BRANCH_IDS,
  ALGERIA_INTER_REGIONS_CLUBS,
  ALGERIA_INTER_REGIONS_GROUP_CONFIGS,
  ALGERIA_INTER_REGIONS_NODE_ID,
  ALGERIA_INTER_REGIONS_SEASON,
} from '../src/data/algeriaInterRegionsCatalog';
import {
  ALGERIA_LIGUE_2_BRANCH_IDS,
  ALGERIA_LIGUE_2_GROUP_CONFIGS,
  ALGERIA_LIGUE_2_NODE_ID,
  ALGERIA_LIGUE_2_SEASON,
  ALGERIA_WOMEN_LIGUE_1_NODE_ID,
  ALGERIA_WOMEN_LIGUE_1_SEASON,
} from '../src/data/algeriaDivisionsCatalog';
import {
  ALGERIA_WILAYA_FOLDER_IDS,
  ALGERIA_WILAYA_LEAGUE_IDS,
  ALGERIA_WILAYAS_48,
  ALGERIA_WILAYAS_FOLDER_ID,
} from '../src/data/algeriaWilayasCatalog';
import { CONTINENTAL_QUALIFIERS_COMPETITIONS } from '../src/data/continentalQualifiersCatalog';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';
import { findDuplicateTeamClusters } from '../src/utils/clubVaultHelpers';
import { calculateStandings } from '../src/utils/standingsEngine';
import type { StandingManualAdjustment } from '../src/types/dzsport';

describe('Phase 5 Curated Catalog & Algeria Inter-Régions 2026/2027', () => {
  it('achieves zero duplicate clusters, zero missing countries, and complete league rosters', () => {
    const res = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const clusters = findDuplicateTeamClusters(res.teams, res.categories);
    assert.equal(clusters.length, 0, `Expected 0 duplicate clusters, found ${clusters.length}`);

    const missingCountry = res.teams.filter((t) => !t.country || !t.country.trim());
    assert.equal(
      missingCountry.length,
      0,
      `Expected 0 teams missing country, found: ${missingCountry.map((t) => t.nameLatin).join(', ')}`
    );

    const dzLigue1Teams = res.teams.filter((t) => t.nodeIds.includes('dz-ligue-1'));
    assert.equal(dzLigue1Teams.length, 16, 'Ligue 1 Mobilis must remain strictly 16 clubs');

    const elcTeams = res.teams.filter((t) => t.nodeIds.includes('fd-elc'));
    assert.equal(elcTeams.length, 24, 'EFL Championship must have 24 clubs');

    const vballTunisia = res.teams.filter((t) => t.nodeIds.includes('vball-tunisia-league'));
    assert.equal(vballTunisia.length, 12, 'Tunisia Volleyball league must have all 12 clubs');

    for (const comp of CURATED_BHV_COMPETITIONS) {
      if (comp.kind !== 'league') continue;
      const count = res.teams.filter((t) => t.nodeIds.includes(comp.id)).length;
      assert.ok(count >= comp.teamCount, `Expected >= ${comp.teamCount} teams in ${comp.id}, got ${count}`);
    }
  });

  it('seeds Algeria Inter-Régions 2026/2027 as folder with 7 child branches, 96 clubs, stadiums, and complete W/D/L/GF/GA standings', () => {
    const res = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const irFolder = res.categories.find((c) => c.id === ALGERIA_INTER_REGIONS_NODE_ID);
    assert.ok(irFolder, 'dz-inter-regions parent folder must be created');
    assert.equal(irFolder?.parentId, 'fb-country-algeria');
    assert.equal(irFolder?.kind, 'folder');
    assert.equal(irFolder?.season, ALGERIA_INTER_REGIONS_SEASON);

    const irBranches = res.categories
      .filter((c) => c.parentId === ALGERIA_INTER_REGIONS_NODE_ID)
      .sort((a, b) => a.order - b.order);
    assert.equal(irBranches.length, 7);
    assert.deepEqual(
      irBranches.map((b) => b.id),
      ALGERIA_INTER_REGIONS_GROUP_CONFIGS.map((g) => g.branchId)
    );

    const irTeams = res.teams.filter((t) =>
      t.nodeIds.some((nid) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(nid))
    );
    assert.equal(irTeams.length, 96);
    assert.equal(ALGERIA_INTER_REGIONS_CLUBS.length, 96);

    for (const tm of irTeams) {
      assert.equal(tm.country, 'Algeria');
      assert.ok(tm.stadiumAr && tm.stadiumLatin, `Missing stadium on ${tm.nameLatin}`);
      assert.ok(tm.stadiumCity, `Missing city on ${tm.nameLatin}`);
      assert.ok(!tm.nodeIds.includes('dz-ligue-1'), `${tm.nameLatin} must not leak into Ligue 1`);
    }

    const irAdjs = res.adjustments.filter(
      (a) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(a.nodeId) && a.season === ALGERIA_INTER_REGIONS_SEASON
    );
    assert.equal(irAdjs.length, 96);
    for (const adj of irAdjs) {
      assert.equal(
        (adj.overrideWon || 0) + (adj.overrideDrawn || 0) + (adj.overrideLost || 0),
        adj.overridePlayed,
        `Complete W/D/L stats required on ${adj.teamId}`
      );
    }

    const expectedLeaders: Record<string, { first: string; pts: number; last: string; lastPts: number }> = {
      'dz-inter-regions-centre-west': { first: 'MS Cherchell', pts: 25, last: 'ORB OUED FODDA', lastPts: 4 },
      'dz-inter-regions-centre-east': { first: 'JS Boumerdes', pts: 23, last: 'HB Chelghoum Laïd', lastPts: 2 },
      'dz-inter-regions-east': { first: 'CRB Ferdjioua', pts: 23, last: "ASM Ain M'lila", lastPts: 1 },
      'dz-inter-regions-west': { first: 'USM Bel Abbès', pts: 23, last: 'JS Emir Abdelkader', lastPts: 0 },
      'dz-inter-regions-sud-east': { first: 'ASB Metlili Chaamba', pts: 22, last: 'W El Meghair', lastPts: -1 },
      'dz-inter-regions-sud-west-a': { first: 'NRC Hattaba Adrar', pts: 11, last: 'NRB Sbaa', lastPts: -1 },
      'dz-inter-regions-sud-west-b': { first: 'SC Mecheria', pts: 12, last: 'NRB Fenoughil', lastPts: 0 },
    };

    for (const cfg of ALGERIA_INTER_REGIONS_GROUP_CONFIGS) {
      const branchNode = irBranches.find((b) => b.id === cfg.branchId)!;
      assert.equal(branchNode.kind, 'league');
      assert.equal(branchNode.competitionFormat, 'league');
      const branchTeams = res.teams.filter((t) => t.nodeIds.includes(cfg.branchId));
      const branchAdjs = res.adjustments.filter(
        (a) => a.nodeId === cfg.branchId && a.season === ALGERIA_INTER_REGIONS_SEASON
      );
      const rows = calculateStandings('football', branchTeams, [], branchAdjs, branchNode.rulesConfig);
      assert.equal(rows.length, cfg.teamCount, `Branch ${cfg.branchId} size mismatch`);
      const exp = expectedLeaders[cfg.branchId];
      assert.equal(rows[0].team.nameLatin, exp.first);
      assert.equal(rows[0].points, exp.pts);
      assert.equal(rows[rows.length - 1].team.nameLatin, exp.last);
      assert.equal(rows[rows.length - 1].points, exp.lastPts);
    }
  });

  it('seeds Algeria Ligue 2 (folder with 2 branches, 32 clubs) and Algerian Women First Division (14 clubs) with strict gender isolation', () => {
    const res = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    // 1. Ligue 2 Mobilis Men (folder + 2 child branches)
    const l2Folder = res.categories.find((c) => c.id === ALGERIA_LIGUE_2_NODE_ID);
    assert.ok(l2Folder, 'dz-ligue-2 parent folder must exist');
    assert.equal(l2Folder?.parentId, 'fb-country-algeria');
    assert.equal(l2Folder?.kind, 'folder');
    assert.equal(l2Folder?.season, ALGERIA_LIGUE_2_SEASON);

    const l2Branches = res.categories
      .filter((c) => c.parentId === ALGERIA_LIGUE_2_NODE_ID)
      .sort((a, b) => a.order - b.order);
    assert.equal(l2Branches.length, 2);
    assert.deepEqual(
      l2Branches.map((b) => b.id),
      ALGERIA_LIGUE_2_GROUP_CONFIGS.map((g) => g.branchId)
    );

    const l2Teams = res.teams.filter((t) =>
      t.nodeIds.some((nid) => ALGERIA_LIGUE_2_BRANCH_IDS.has(nid))
    );
    assert.equal(l2Teams.length, 32, 'dz-ligue-2 branches must total 32 clubs');
    for (const tm of l2Teams) {
      assert.equal(tm.gender, 'men');
      assert.ok(tm.stadiumAr && tm.stadiumLatin, `Missing stadium on ${tm.nameLatin}`);
    }
    // Reused clubs from Ligue 1 must not duplicate
    for (const sharedName of ['Paradou AC', 'ES Mostaganem', 'MC El Bayadh']) {
      const matches = res.teams.filter((t) => t.gender !== 'women' && t.nameLatin === sharedName);
      assert.equal(matches.length, 1, `Expected single shared men entity for ${sharedName}`);
      assert.ok(matches[0].nodeIds.includes('dz-ligue-1'));
      assert.ok(matches[0].nodeIds.some((nid) => ALGERIA_LIGUE_2_BRANCH_IDS.has(nid)));
    }
    // Branch standings
    const l2EastTeams = res.teams.filter((t) => t.nodeIds.includes('dz-ligue-2-centre-east'));
    const l2EastAdjs = res.adjustments.filter(
      (a) => a.nodeId === 'dz-ligue-2-centre-east' && a.season === ALGERIA_LIGUE_2_SEASON
    );
    const l2EastRows = calculateStandings('football', l2EastTeams, [], l2EastAdjs, l2Branches[0].rulesConfig);
    assert.equal(l2EastRows.length, 16);
    assert.equal(l2EastRows[0].team.nameLatin, 'MO Bejaia');
    assert.equal(l2EastRows[0].points, 20);
    assert.equal(l2EastRows[15].team.nameLatin, 'CR Beni Thour');
    assert.equal(l2EastRows[15].points, 6);

    const l2WestTeams = res.teams.filter((t) => t.nodeIds.includes('dz-ligue-2-centre-west'));
    const l2WestAdjs = res.adjustments.filter(
      (a) => a.nodeId === 'dz-ligue-2-centre-west' && a.season === ALGERIA_LIGUE_2_SEASON
    );
    const l2WestRows = calculateStandings('football', l2WestTeams, [], l2WestAdjs, l2Branches[1].rulesConfig);
    assert.equal(l2WestRows.length, 16);
    assert.equal(l2WestRows[0].team.nameLatin, 'GC Mascara');
    assert.equal(l2WestRows[0].points, 27);
    assert.equal(l2WestRows[15].team.nameLatin, 'JRB Taghit');
    assert.equal(l2WestRows[15].points, 4);

    // 2. Algerian Women First Division
    const wNode = res.categories.find((c) => c.id === ALGERIA_WOMEN_LIGUE_1_NODE_ID);
    assert.ok(wNode, 'dz-women-ligue-1 node must exist');
    assert.equal(wNode?.parentId, 'fb-country-algeria');
    assert.equal(wNode?.gender, 'women');
    assert.equal(wNode?.season, ALGERIA_WOMEN_LIGUE_1_SEASON);
    assert.equal(wNode?.teamCount, 14);

    const wTeams = res.teams.filter((t) => t.nodeIds.includes(ALGERIA_WOMEN_LIGUE_1_NODE_ID));
    assert.equal(wTeams.length, 14, 'dz-women-ligue-1 must have strictly 14 clubs');
    for (const wt of wTeams) {
      assert.equal(wt.gender, 'women', `${wt.nameLatin} must have gender='women'`);
      assert.ok(!wt.nodeIds.includes('dz-ligue-1'), `${wt.nameLatin} must not be linked to men Ligue 1`);
    }
    for (const overlap of [
      'JS Kabylie',
      'MC Oran',
      'CR Belouizdad',
      'CS Constantine',
      'USM Alger',
      'MC Alger',
      'JS Saoura',
    ]) {
      const men = res.teams.filter((t) => t.sportType === 'football' && t.gender !== 'women' && t.nameLatin === overlap);
      const women = res.teams.filter((t) => t.sportType === 'football' && t.gender === 'women' && t.nameLatin === overlap);
      assert.equal(men.length, 1, `Expected 1 men record for ${overlap}`);
      assert.equal(women.length, 1, `Expected 1 women record for ${overlap}`);
      assert.notEqual(men[0].id, women[0].id);
    }

    const wAdjs = res.adjustments.filter(
      (a) => a.nodeId === ALGERIA_WOMEN_LIGUE_1_NODE_ID && a.season === ALGERIA_WOMEN_LIGUE_1_SEASON
    );
    const wRows = calculateStandings('football', wTeams, [], wAdjs, wNode!.rulesConfig);
    assert.equal(wRows.length, 14);
    assert.equal(wRows[0].team.nameLatin, 'CF Akbou');
    assert.equal(wRows[0].points, 27);
    assert.equal(wRows[1].team.nameLatin, 'JS Kabylie');
    assert.equal(wRows[1].points, 24);
    assert.equal(wRows[13].team.nameLatin, 'FC Bejaia');
    assert.equal(wRows[13].points, 1);

    // 3. Survival through compactAndClassifyCatalog + Idempotency on 2nd hydration
    const compacted = compactAndClassifyCatalog({
      categories: res.categories,
      teams: res.teams,
      matches: [],
      adjustments: res.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    assert.equal(compacted.stats.mergedTeams, 0, 'Must never merge men and women clubs');
    assert.equal(
      compacted.categories.find((c) => c.id === ALGERIA_INTER_REGIONS_NODE_ID)?.kind,
      'folder',
      'compactAndClassifyCatalog must preserve folder kind on dz-inter-regions'
    );
    assert.equal(
      compacted.categories.find((c) => c.id === ALGERIA_LIGUE_2_NODE_ID)?.kind,
      'folder',
      'compactAndClassifyCatalog must preserve folder kind on dz-ligue-2'
    );

    const idempotent = applyCuratedCoverageToCatalog({
      categories: compacted.categories,
      teams: compacted.teams,
      adjustments: compacted.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    assert.equal(idempotent.addedCategories, 0);
    assert.equal(idempotent.updatedCategories, 0);
    assert.equal(idempotent.addedTeams, 0);
    assert.equal(idempotent.updatedTeams, 0);
    assert.equal(idempotent.addedAdjustments, 0);
  });

  it('repairs legacy dz-inter-regions stuck as league/2025-2026 into folder + 7 branches and keeps admin manual edits', () => {
    const first = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    // Simulate legacy broken dz-inter-regions node in Firestore
    const brokenCats = first.categories.map((c) =>
      c.id === ALGERIA_INTER_REGIONS_NODE_ID
        ? { ...c, kind: 'league' as const, competitionFormat: 'league' as const, season: '2025/2026', teamGroupMap: {} }
        : c
    );
    const repaired = applyCuratedCoverageToCatalog({
      categories: brokenCats,
      teams: first.teams,
      adjustments: first.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    const fixedIr = repaired.categories.find((c) => c.id === ALGERIA_INTER_REGIONS_NODE_ID);
    assert.equal(fixedIr?.kind, 'folder');
    assert.equal(fixedIr?.season, ALGERIA_INTER_REGIONS_SEASON);
    const fixedBranches = repaired.categories.filter((c) => c.parentId === ALGERIA_INTER_REGIONS_NODE_ID);
    assert.equal(fixedBranches.length, 7);

    const firstAdj = first.adjustments.find((a) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(a.nodeId))!;
    const editedAdjs: StandingManualAdjustment[] = first.adjustments.map((a) =>
      a.id === firstAdj.id ? { ...a, overridePoints: 99, pointsDelta: 3 } : a
    );

    const second = applyCuratedCoverageToCatalog({
      categories: first.categories,
      teams: first.teams,
      adjustments: editedAdjs,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    assert.equal(second.addedAdjustments, 0);
    const preserved = second.adjustments.find((a) => a.id === firstAdj.id);
    assert.equal(preserved?.overridePoints, 99);
    assert.equal(preserved?.pointsDelta, 3);

    const suppressed = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: {
        blockedCountries: [],
        blockedCategoryIds: [ALGERIA_INTER_REGIONS_NODE_ID],
        blockedProviderKeys: [],
      },
    });
    assert.equal(
      suppressed.categories.some((c) => c.id === ALGERIA_INTER_REGIONS_NODE_ID),
      false
    );
  });

  it('seeds all 48 Algerian Wilaya Football Associations and M/W Continental Qualifiers across all team sports', () => {
    const res = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const wilayasRoot = res.categories.find((c) => c.id === ALGERIA_WILAYAS_FOLDER_ID);
    assert.ok(wilayasRoot, 'dz-wilayas-folder must exist');
    assert.equal(wilayasRoot?.parentId, 'fb-country-algeria');
    assert.equal(wilayasRoot?.kind, 'folder');

    const wilayaFolders = res.categories.filter((c) => ALGERIA_WILAYA_FOLDER_IDS.has(c.id));
    assert.equal(wilayaFolders.length, ALGERIA_WILAYAS_48.length);
    const wilayaLeagues = res.categories.filter((c) => ALGERIA_WILAYA_LEAGUE_IDS.has(c.id));
    assert.equal(wilayaLeagues.length, 48);

    for (const q of CONTINENTAL_QUALIFIERS_COMPETITIONS) {
      const node = res.categories.find((c) => c.id === q.id);
      assert.ok(node, `Missing continental/qualifier competition: ${q.id}`);
      const linked = res.teams.filter((t) => t.nodeIds.includes(q.id));
      assert.ok(linked.length >= 2, `Expected participating clubs/teams on ${q.id}, got ${linked.length}`);
      for (const tm of linked) {
        if (q.gender === 'women') {
          assert.equal(tm.gender, 'women', `${tm.nameLatin} in ${q.id} must be women`);
        } else {
          assert.notEqual(tm.gender, 'women', `${tm.nameLatin} in ${q.id} must not be women`);
        }
      }
    }
  });
});
