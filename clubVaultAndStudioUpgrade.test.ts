import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findDuplicateTeamClusters,
  mergeDuplicateClubCluster,
  assignTeamsToCompetition,
  createCompetitionWithTeams,
  updateTeamManually,
  deleteTeamManually,
} from '../src/utils/clubVaultHelpers';
import {
  classifySeasonStatus,
  formatSeasonOptionLabel,
} from '../src/components/SeasonSelector';
import { dataUrlToBlob } from '../src/utils/shareImageGenerator';
import type { CategoryNode, MatchItem, Team } from '../src/types/dzsport';

function makeTeam(overrides: Partial<Team> & { id: string; nameAr: string }): Team {
  return {
    id: overrides.id,
    sportType: overrides.sportType || 'football',
    nodeIds: overrides.nodeIds || ['dz-l1'],
    nameAr: overrides.nameAr,
    nameLatin: overrides.nameLatin || overrides.nameAr,
    shortCode: overrides.shortCode || 'CLB',
    colorHex: overrides.colorHex || '#066839',
    logoUrl: overrides.logoUrl,
    country: overrides.country,
    countryName: overrides.countryName,
    apiTeamId: overrides.apiTeamId,
    stadiumAr: overrides.stadiumAr,
    coachName: overrides.coachName,
  };
}

describe('Saved Clubs Vault & Deduplication', () => {
  it('detects duplicate clubs across Arabic spelling, Latin club suffixes, and API IDs', () => {
    const teams: Team[] = [
      makeTeam({
        id: 't-mca-1',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        logoUrl: 'https://example.com/mca.png',
        country: 'DZ',
        nodeIds: ['dz-l1'],
      }),
      makeTeam({
        id: 't-mca-2',
        nameAr: 'مولوديه الجزائر', // normalized Arabic match
        nameLatin: 'MC Alger FC',
        nodeIds: ['caf-cl'],
      }),
      makeTeam({
        id: 't-crb-1',
        nameAr: 'شباب بلوزداد',
        nameLatin: 'CR Belouizdad',
        apiTeamId: 9012,
        nodeIds: ['dz-l1'],
      }),
      makeTeam({
        id: 't-crb-2',
        nameAr: 'بلوزداد',
        nameLatin: 'Belouizdad Club',
        apiTeamId: 9012, // API ID match
        nodeIds: ['dz-cup'],
      }),
      makeTeam({
        id: 't-basket-mca',
        sportType: 'basketball',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        nodeIds: ['dz-basket'],
      }),
    ];

    const clusters = findDuplicateTeamClusters(teams);
    assert.equal(clusters.length, 2);

    const mcaCluster = clusters.find((c) => c.teams.some((t) => t.id === 't-mca-1'));
    assert.ok(mcaCluster);
    assert.equal(mcaCluster.suggestedPrimaryId, 't-mca-1');
    assert.deepEqual(
      mcaCluster.teams.map((t) => t.id).sort(),
      ['t-mca-1', 't-mca-2']
    );

    const crbCluster = clusters.find((c) => c.teams.some((t) => t.id === 't-crb-1'));
    assert.ok(crbCluster);
    assert.equal(crbCluster.teams.length, 2);
  });

  it('merges duplicate clubs, preserves nodeIds union, best logo, and remaps matches', () => {
    const teams: Team[] = [
      makeTeam({
        id: 't-low',
        nameAr: 'اتحاد العاصمة',
        nameLatin: 'USM Alger',
        logoUrl: 'data:image/svg+xml,<svg></svg>',
        nodeIds: ['dz-l1'],
      }),
      makeTeam({
        id: 't-rich',
        nameAr: 'اتحاد الجزائر',
        nameLatin: 'USM Alger',
        logoUrl: 'data:image/png;base64,iVBORw0KGgo=',
        country: 'Algeria',
        stadiumAr: 'ملعب 5 جويلية',
        nodeIds: ['caf-confed'],
      }),
    ];

    const matches: MatchItem[] = [
      {
        id: 'm1',
        nodeId: 'dz-l1',
        season: '2025/2026',
        round: '1',
        date: '2026-11-20',
        time: '18:00',
        homeTeamId: 't-low',
        awayTeamId: 't-other',
        homeScore: 2,
        awayScore: 1,
        status: 'finished',
      },
      {
        id: 'm2',
        nodeId: 'dz-l1',
        season: '2025/2026',
        round: '2',
        date: '2026-11-27',
        time: '20:00',
        homeTeamId: 't-other',
        awayTeamId: 't-low',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
    ];

    const merged = mergeDuplicateClubCluster(teams, matches, ['t-low', 't-rich']);
    assert.equal(merged.primaryTeamId, 't-rich');
    assert.equal(merged.removedCount, 1);
    assert.equal(merged.remappedMatchCount, 2);
    assert.equal(merged.teams.length, 1);
    assert.deepEqual(merged.teams[0].nodeIds.sort(), ['caf-confed', 'dz-l1']);
    assert.equal(merged.teams[0].stadiumAr, 'ملعب 5 جويلية');
    assert.equal(merged.matches[0].homeTeamId, 't-rich');
    assert.equal(merged.matches[1].awayTeamId, 't-rich');
  });

  it('assigns clubs to existing competition without duplicating nodeIds and creates competition with selected clubs', () => {
    const categories: CategoryNode[] = [
      {
        id: 'folder-dz',
        parentId: null,
        sportType: 'football',
        nameAr: 'الجزائر',
        nameLatin: 'Algeria',
        kind: 'folder',
        season: '2025/2026',
        order: 1,
      },
    ];
    const teams: Team[] = [
      makeTeam({ id: 't1', nameAr: 'أولمبي الشلف', nodeIds: ['dz-l1'] }),
      makeTeam({ id: 't2', nameAr: 'وفاق سطيف', nodeIds: ['dz-l1', 'existing-cup'] }),
    ];

    const assigned = assignTeamsToCompetition(teams, ['t1', 't2'], 'existing-cup');
    assert.equal(assigned.addedCount, 1);
    assert.ok(assigned.teams[0].nodeIds.includes('existing-cup'));
    assert.equal(
      assigned.teams[1].nodeIds.filter((n) => n === 'existing-cup').length,
      1
    );

    const created = createCompetitionWithTeams(categories, assigned.teams, {
      sportType: 'football',
      parentId: 'folder-dz',
      nameAr: 'كأس الرابطة الممتازة',
      nameLatin: 'Super League Cup',
      kind: 'cup',
      season: '2025/2026',
      country: 'DZ',
      selectedTeamIds: ['t1', 't2'],
    });

    assert.equal(created.categories.length, 2);
    assert.equal(created.createdNode.nameAr, 'كأس الرابطة الممتازة');
    assert.equal(created.addedCount, 2);
    assert.ok(created.teams.every((t) => t.nodeIds.includes(created.createdNode.id)));
  });

  it('manually corrects club name, logo, and country flag metadata and deletes duplicates cleanly with optional match transfer', () => {
    const teams: Team[] = [
      makeTeam({
        id: 'dup-1',
        nameAr: 'اتحاد العاصمة',
        nameLatin: 'USM Alger',
        shortCode: 'USM',
        country: 'Algeria',
        countryName: 'الجزائر',
        nodeIds: ['dz-l1'],
      }),
      makeTeam({
        id: 'dup-2',
        nameAr: 'اتحاد الجزائر خطأ',
        nameLatin: 'USMA Copy',
        shortCode: 'USC',
        country: 'France',
        nodeIds: ['caf-confed'],
      }),
      makeTeam({
        id: 'opp-1',
        nameAr: 'شباب قسنطينة',
        nameLatin: 'CS Constantine',
        country: 'DZ',
        nodeIds: ['dz-l1'],
      }),
    ];

    // 1. Admin manually fixes name, logo, and country
    const updated = updateTeamManually(teams, 'dup-2', {
      nameAr: 'اتحاد العاصمة المصحح',
      nameLatin: 'USM Alger Fixed',
      shortCode: 'USMA',
      logoUrl: 'https://example.com/fixed-usma.png',
      country: 'DZ',
      apiTeamId: 4412,
    });
    assert.ok(updated.updatedTeam);
    assert.equal(updated.updatedTeam.nameAr, 'اتحاد العاصمة المصحح');
    assert.equal(updated.updatedTeam.country, 'Algeria');
    assert.equal(updated.updatedTeam.countryName, 'الجزائر');
    assert.equal(updated.updatedTeam.continent, 'Africa');
    assert.equal(updated.updatedTeam.logoUrl, 'https://example.com/fixed-usma.png');
    assert.equal(updated.updatedTeam.apiTeamId, 4412);
    assert.equal(updated.updatedTeam.is_custom_edited, true);

    const matches: MatchItem[] = [
      {
        id: 'm-1',
        nodeId: 'caf-confed',
        season: '2025/2026',
        round: '1',
        date: '2026-12-01',
        time: '19:00',
        homeTeamId: 'dup-2',
        awayTeamId: 'opp-1',
        homeScore: 1,
        awayScore: 0,
        status: 'finished',
      },
      {
        id: 'm-2',
        nodeId: 'dz-l1',
        season: '2025/2026',
        round: '2',
        date: '2026-12-08',
        time: '17:00',
        homeTeamId: 'dup-1',
        awayTeamId: 'opp-1',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
    ];

    // 2. Admin deletes dup-2 manually while reassigning its match to dup-1
    const reassignedDelete = deleteTeamManually(updated.teams, matches, 'dup-2', 'dup-1');
    assert.equal(reassignedDelete.deleted, true);
    assert.equal(reassignedDelete.teams.length, 2);
    assert.equal(reassignedDelete.reassignedMatchCount, 1);
    assert.equal(reassignedDelete.removedMatchCount, 0);
    assert.equal(reassignedDelete.matches[0].homeTeamId, 'dup-1');

    // 3. Hard manual delete removes orphan matches referencing opp-1
    const hardDelete = deleteTeamManually(reassignedDelete.teams, reassignedDelete.matches, 'opp-1');
    assert.equal(hardDelete.deleted, true);
    assert.equal(hardDelete.teams.length, 1);
    assert.equal(hardDelete.removedMatchCount, 2);
    assert.equal(hardDelete.matches.length, 0);
  });
});

describe('Season Selector & Image Share Blob Utilities', () => {
  it('classifies and formats active, archived, and upcoming seasons accurately', () => {
    assert.equal(
      classifySeasonStatus('2025/2026', '2025/2026', ['2024/2025'], ['2026/2027']),
      'active'
    );
    assert.equal(
      classifySeasonStatus('2024/2025', '2025/2026', ['2024/2025'], ['2026/2027']),
      'archived'
    );
    assert.equal(
      classifySeasonStatus('2026/2027', '2025/2026', ['2024/2025'], ['2026/2027']),
      'upcoming'
    );
    assert.equal(formatSeasonOptionLabel('2025/2026', 'active', 'ar'), '2025/2026 · نشط');
    assert.equal(formatSeasonOptionLabel('2024/2025', 'archived', 'ar'), '2024/2025 · أرشيف');
    assert.equal(formatSeasonOptionLabel('2026/2027', 'upcoming', 'ar'), '2026/2027 · قادم');
  });

  it('converts base64 PNG data URLs to a valid Blob cleanly', () => {
    const sample1x1Png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const blob = dataUrlToBlob(sample1x1Png);
    assert.ok(blob instanceof Blob);
    assert.equal(blob.type, 'image/png');
    assert.ok(blob.size > 0);
  });
});
