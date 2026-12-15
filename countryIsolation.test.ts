import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  areTeamCountriesCompatible,
  isNationalTeamEntity,
  isPureCountryEntityName,
  resolveCountryMeta,
  resolveTeamCountryMeta,
} from '../src/utils/countryFlags';
import {
  compactAndClassifyCatalog,
  compactOddsSyncConfigForStorage,
  repairCrossCountryTeamConflicts,
} from '../src/utils/catalogOptimizer';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { findFuzzyExistingTeam } from '../src/utils/aiCatalogApply';
import { getTeamClubAliasIds } from '../src/utils/standingsEngine';
import type { CategoryNode, MatchItem, Team } from '../src/types/dzsport';

const sampleCategories: CategoryNode[] = [
  {
    id: 'fd-pl',
    nameAr: 'الدوري الإنجليزي الممتاز',
    nameLatin: 'Premier League',
    kind: 'league',
    competitionFormat: 'league',
    sportType: 'football',
    season: '2026/2027',
    parentId: 'fb-country-england',
    order: 1,
    country: 'England',
    externalIds: { 'football-data-code': 'PL' },
  },
  {
    id: 'fd-cl',
    nameAr: 'دوري أبطال أوروبا',
    nameLatin: 'UEFA Champions League',
    kind: 'league',
    competitionFormat: 'league_knockout',
    sportType: 'football',
    season: '2026/2027',
    parentId: 'fb-continental-clubs',
    order: 2,
    externalIds: { 'football-data-code': 'CL' },
  },
  {
    id: 'fd-cli',
    nameAr: 'كوبا ليبرتادوريس',
    nameLatin: 'Copa Libertadores',
    kind: 'cup',
    competitionFormat: 'groups_knockout',
    sportType: 'football',
    season: '2026',
    parentId: 'fb-continental-clubs',
    order: 3,
    externalIds: { 'football-data-code': 'CLI' },
  },
];

describe('Country Isolation, Flag Resolution & Cross-Federation Repair', () => {
  it('rejects continental placeholders and resolves real countries accurately', () => {
    assert.equal(resolveCountryMeta('Europe'), null);
    assert.equal(resolveCountryMeta('South America'), null);
    assert.equal(resolveCountryMeta('World'), null);

    const eng = resolveCountryMeta('England');
    assert.equal(eng?.canonical, 'England');
    assert.equal(eng?.code, 'ENG');

    const ury = resolveCountryMeta('Uruguay');
    assert.equal(ury?.canonical, 'Uruguay');
    assert.equal(ury?.flag, '🇺🇾');

    const dz = resolveCountryMeta('الجزائر');
    assert.equal(dz?.canonical, 'Algeria');
    assert.equal(dz?.flag, '🇩🇿');
  });

  it('resolves Liverpool England vs Liverpool Uruguay distinctly by competition/federation', () => {
    const liverpoolEng: Team = {
      id: 'fd-t-64',
      nameAr: 'ليفربول',
      nameLatin: 'Liverpool FC',
      shortCode: 'LIV',
      colorHex: '#C8102E',
      sportType: 'football',
      nodeIds: ['fd-pl', 'fd-cl'],
    };

    const liverpoolUru: Team = {
      id: 'fd-t-9991',
      nameAr: 'ليفربول مونتيفيديو',
      nameLatin: 'Liverpool FC',
      shortCode: 'LIV',
      colorHex: '#0057B8',
      sportType: 'football',
      nodeIds: ['fd-cli'],
    };

    assert.equal(resolveTeamCountryMeta(liverpoolEng, sampleCategories)?.canonical, 'England');
    assert.equal(resolveTeamCountryMeta(liverpoolUru, sampleCategories)?.canonical, 'Uruguay');
    assert.equal(areTeamCountriesCompatible(liverpoolEng, liverpoolUru, sampleCategories), false);
  });

  it('keeps Liverpool England and Liverpool Uruguay separate when merging Football-Data sync payloads', () => {
    const res = mergeFootballDataIntoCatalog(
      { categories: sampleCategories, teams: [], matches: [] },
      {
        competitions: [
          {
            id: 2021,
            code: 'PL',
            nodeId: 'fd-pl',
            nameAr: 'الدوري الإنجليزي الممتاز',
            nameLatin: 'Premier League',
            kind: 'league',
            competitionFormat: 'league',
            competitionScope: 'club',
            country: 'England',
            season: '2026/2027',
          },
          {
            id: 2152,
            code: 'CLI',
            nodeId: 'fd-cli',
            nameAr: 'كوبا ليبرتادوريس',
            nameLatin: 'Copa Libertadores',
            kind: 'cup',
            competitionFormat: 'groups_knockout',
            competitionScope: 'club',
            country: 'South America',
            season: '2026',
          },
        ],
        teams: [
          {
            id: 64,
            nameAr: 'ليفربول',
            nameLatin: 'Liverpool FC',
            shortCode: 'LIV',
            colorHex: '#C8102E',
            nodeId: 'fd-pl',
            country: 'England',
          },
          {
            id: 77764,
            nameAr: 'ليفربول',
            nameLatin: 'Liverpool FC',
            shortCode: 'LIV',
            colorHex: '#1D4ED8',
            nodeId: 'fd-cli',
            country: 'Uruguay',
            stadiumLatin: 'Estadio Belvedere',
          },
          {
            id: 77765,
            nameAr: 'إنديبندينتي ميديلين',
            nameLatin: 'Independiente Medellin',
            shortCode: 'DIM',
            colorHex: '#DC2626',
            nodeId: 'fd-cli',
            country: 'Colombia',
          },
        ],
        matches: [
          {
            id: 9001,
            externalId: 'fd-m-9001',
            competitionCode: 'CLI',
            nodeId: 'fd-cli',
            season: '2026',
            round: 'الجولة 1',
            date: '2026-02-18',
            time: '23:00',
            status: 'finished',
            homeTeamId: 77764,
            homeNameAr: 'ليفربول',
            homeNameLatin: 'Liverpool FC',
            homeShortCode: 'LIV',
            homeCountry: 'Uruguay',
            awayTeamId: 77765,
            awayNameAr: 'إنديبندينتي ميديلين',
            awayNameLatin: 'Independiente Medellin',
            awayShortCode: 'DIM',
            awayCountry: 'Colombia',
            homeScore: 1,
            awayScore: 2,
            venueName: 'Estadio Belvedere',
          },
        ],
      }
    );

    const eng = res.teams.find((t) => t.id === 'fd-t-64');
    const uru = res.teams.find((t) => t.id === 'fd-t-77764');

    assert.ok(eng, 'England Liverpool team should exist');
    assert.ok(uru, 'Uruguay Liverpool team should exist separately');
    assert.equal(eng?.country, 'England');
    assert.equal(uru?.country, 'Uruguay');
    assert.deepEqual(eng?.nodeIds, ['fd-pl']);
    assert.deepEqual(uru?.nodeIds, ['fd-cli']);
    assert.equal(res.matches[0]?.homeTeamId, 'fd-t-77764');
  });

  it('repairs already-contaminated Liverpool FC spanning PL/CL and Copa Libertadores', () => {
    const contaminatedTeam: Team = {
      id: 'fd-t-64',
      nameAr: 'ليفربول',
      nameLatin: 'Liverpool FC',
      shortCode: 'LIV',
      colorHex: '#C8102E',
      sportType: 'football',
      nodeIds: ['fd-pl', 'fd-cl', 'fd-cli'],
      stadiumLatin: 'Estadio Belvedere',
      stadiumNameLatin: 'Estadio Belvedere',
      coachName: 'Jorge Fossati',
      externalIds: { 'football-data': '64' },
    };

    const opponentUru: Team = {
      id: 'fd-t-dim',
      nameAr: 'إنديبندينتي ميديلين',
      nameLatin: 'Independiente Medellin',
      shortCode: 'DIM',
      colorHex: '#DC2626',
      sportType: 'football',
      nodeIds: ['fd-cli'],
      country: 'Colombia',
    };

    const opponentEng: Team = {
      id: 'fd-t-ars',
      nameAr: 'أرسنال',
      nameLatin: 'Arsenal FC',
      shortCode: 'ARS',
      colorHex: '#EF0107',
      sportType: 'football',
      nodeIds: ['fd-pl'],
      country: 'England',
    };

    const matches: MatchItem[] = [
      {
        id: 'm-pl-1',
        nodeId: 'fd-pl',
        season: '2026/2027',
        round: 'الجولة 1',
        date: '2026-08-15',
        time: '16:30',
        homeTeamId: 'fd-t-64',
        awayTeamId: 'fd-t-ars',
        homeScore: 2,
        awayScore: 0,
        status: 'finished',
        venueName: 'Anfield',
      },
      {
        id: 'm-cli-1',
        nodeId: 'fd-cli',
        season: '2026',
        round: 'الجولة 1',
        date: '2026-02-18',
        time: '23:00',
        homeTeamId: 'fd-t-64',
        awayTeamId: 'fd-t-dim',
        homeScore: 1,
        awayScore: 2,
        status: 'finished',
        venueName: 'Estadio Belvedere',
      },
    ];

    const directRepair = repairCrossCountryTeamConflicts({
      categories: sampleCategories,
      teams: [contaminatedTeam, opponentUru, opponentEng],
      matches,
    });

    assert.equal(directRepair.splitCount, 1);

    const compacted = compactAndClassifyCatalog({
      categories: sampleCategories,
      teams: [contaminatedTeam, opponentUru, opponentEng],
      matches,
    });

    const eng = compacted.teams.find((t) => t.id === 'fd-t-64');
    const uru = compacted.teams.find((t) => t.id === 'fd-t-64-sep-uruguay');

    assert.ok(eng);
    assert.ok(uru);
    assert.equal(eng?.country, 'England');
    assert.deepEqual(eng?.nodeIds, ['fd-pl', 'fd-cl']);
    assert.equal(eng?.stadiumLatin, undefined);
    assert.equal(eng?.coachName, undefined);

    assert.equal(uru?.country, 'Uruguay');
    assert.deepEqual(uru?.nodeIds, ['fd-cli']);
    assert.equal(uru?.stadiumLatin, 'Estadio Belvedere');
    assert.equal(uru?.coachName, 'Jorge Fossati');

    const plMatch = compacted.matches.find((m) => m.id === 'm-pl-1');
    const cliMatch = compacted.matches.find((m) => m.id === 'm-cli-1');
    assert.equal(plMatch?.homeTeamId, 'fd-t-64');
    assert.equal(cliMatch?.homeTeamId, 'fd-t-64-sep-uruguay');
  });

  it('isolates fuzzy lookup and alias expansion across countries and federations', () => {
    const liverpoolEng: Team = {
      id: 'fd-t-64',
      nameAr: 'ليفربول',
      nameLatin: 'Liverpool FC',
      shortCode: 'LIV',
      colorHex: '#C8102E',
      sportType: 'football',
      nodeIds: ['fd-pl', 'fd-cl'],
      country: 'England',
    };

    const liverpoolUru: Team = {
      id: 'fd-t-64-sep-uruguay',
      nameAr: 'ليفربول',
      nameLatin: 'Liverpool FC',
      shortCode: 'LIV',
      colorHex: '#1D4ED8',
      sportType: 'football',
      nodeIds: ['fd-cli'],
      country: 'Uruguay',
    };

    const matched = findFuzzyExistingTeam(
      'ليفربول',
      'Liverpool FC',
      undefined,
      [liverpoolEng],
      'football',
      'fd-cli',
      { country: 'Uruguay', categories: sampleCategories }
    );
    assert.equal(matched, undefined);

    const engAliases = getTeamClubAliasIds(liverpoolEng, [liverpoolEng, liverpoolUru], sampleCategories);
    assert.equal(engAliases.has('fd-t-64'), true);
    assert.equal(engAliases.has('fd-t-64-sep-uruguay'), false);
  });

  it('keeps pure country teams like Ghana independent from Algeria and strips bloated odds sync fields', () => {
    assert.equal(isPureCountryEntityName('Ghana', 'غانا')?.canonical, 'Ghana');
    assert.equal(isPureCountryEntityName('MC Alger', 'مولودية الجزائر'), null);

    const ghanaMisassigned: Team = {
      id: 'ghana-team',
      nameAr: 'غانا',
      nameLatin: 'Ghana',
      shortCode: 'GHA',
      colorHex: '#006B3F',
      sportType: 'football',
      country: 'Algeria',
      nodeIds: ['dz-ligue-1'],
    };
    const clubTeam: Team = {
      id: 'mca-team',
      nameAr: 'مولودية الجزائر',
      nameLatin: 'MC Alger',
      shortCode: 'MCA',
      colorHex: '#006633',
      sportType: 'football',
      country: 'Algeria',
      nodeIds: ['dz-ligue-1'],
    };

    assert.equal(resolveTeamCountryMeta(ghanaMisassigned, sampleCategories)?.canonical, 'Ghana');
    assert.equal(isNationalTeamEntity(ghanaMisassigned, sampleCategories), true);
    assert.equal(isNationalTeamEntity(clubTeam, sampleCategories), false);

    const compactedSports = compactOddsSyncConfigForStorage([
      {
        key: 'soccer_epl',
        group: 'Soccer',
        title: 'EPL',
        description: 'Very long bloated description string that should not be persisted',
        active: true,
        hasOutrights: true,
        logoUrl: 'data:image/png;base64,AAAABBBBCCCCDDDD',
        sportType: 'football',
        inferredCountry: 'England',
        competitionScope: 'club',
        kind: 'league',
      },
    ]);

    assert.equal(compactedSports.length, 1);
    assert.equal(compactedSports[0]?.description, undefined);
    assert.equal(compactedSports[0]?.hasOutrights, undefined);
    assert.equal(compactedSports[0]?.logoUrl, undefined);
    assert.equal(compactedSports[0]?.key, 'soccer_epl');
  });
});
