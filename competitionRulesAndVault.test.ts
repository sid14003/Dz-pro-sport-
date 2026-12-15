import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  inferAccurateGender,
  resolveCompetitionIntelligence,
} from '../src/utils/competitionIntelligence';
import { deduplicateTeamsList } from '../src/utils/catalogOptimizer';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { mergeOddsApiMatchesIntoCatalog } from '../src/utils/oddsApiMerge';
import { applyAiResultToCatalog } from '../src/utils/aiCatalogApply';
import {
  formatHonorsText,
  parseHonorsText,
  updateTeamManually,
} from '../src/utils/clubVaultHelpers';
import type { CategoryNode, Team } from '../src/types/dzsport';

describe('Competition Intelligence, Deduplication, Scorers & Team Bank', () => {
  it('classifies major football, franchise, women, cup, and individual competitions accurately', () => {
    const arg = resolveCompetitionIntelligence({
      sportType: 'football',
      nameLatin: 'Liga Profesional Argentina',
      nameAr: 'الدوري الأرجنتيني الممتاز',
      country: 'Argentina',
    });
    assert.equal(arg.competitionFormat, 'groups_knockout');
    assert.equal(arg.teamCount, 15);

    const bra = resolveCompetitionIntelligence({
      sportType: 'football',
      externalIds: { 'football-data-code': 'BSA' },
      nameLatin: 'Campeonato Brasileiro Serie A',
      country: 'Brazil',
    });
    assert.equal(bra.competitionFormat, 'league');
    assert.equal(bra.teamCount, 20);
    assert.equal(bra.relegationCount, 4);

    const ksa = resolveCompetitionIntelligence({
      sportType: 'football',
      nameLatin: 'Saudi Pro League',
      country: 'Saudi Arabia',
    });
    assert.equal(ksa.competitionFormat, 'league');
    assert.equal(ksa.teamCount, 18);
    assert.equal(ksa.relegationCount, 3);

    const ucl = resolveCompetitionIntelligence({
      sportType: 'football',
      externalIds: { 'football-data-code': 'CL' },
      nameLatin: 'UEFA Champions League',
    });
    assert.equal(ucl.competitionFormat, 'league_knockout');
    assert.equal(ucl.teamCount, 36);
    assert.equal(ucl.africanCompCount, 8);
    assert.equal(ucl.secondaryContinentalCount, 16);
    assert.equal(ucl.relegationCount, 12);

    const nba = resolveCompetitionIntelligence({
      sportType: 'basketball',
      nameLatin: 'NBA',
      country: 'United States',
    });
    assert.equal(nba.relegationCount, 0);
    assert.equal(nba.promotionCount, 0);
    assert.equal(nba.gender, 'men');

    const wnba = resolveCompetitionIntelligence({
      sportType: 'basketball',
      nameLatin: 'WNBA',
      country: 'United States',
    });
    assert.equal(wnba.gender, 'women');
    assert.equal(wnba.relegationCount, 0);

    const wsl = resolveCompetitionIntelligence({
      sportType: 'football',
      externalIds: { 'football-data-code': 'WSL' },
      nameLatin: "Women's Super League",
      country: 'England',
    });
    assert.equal(wsl.gender, 'women');
    assert.equal(wsl.teamCount, 12);

    const cup = resolveCompetitionIntelligence({
      sportType: 'football',
      nameLatin: 'Coupe d Algerie',
      nameAr: 'كأس الجزائر',
      country: 'Algeria',
    });
    assert.equal(cup.kind, 'cup');
    assert.equal(cup.competitionFormat, 'cup');
    assert.equal(cup.promotionCount, 0);
    assert.equal(cup.relegationCount, 0);

    const tennis = resolveCompetitionIntelligence({
      sportType: 'individual',
      nameLatin: 'ATP Masters 1000',
      nameAr: 'تنس - بطولات الماسترز',
    });
    assert.equal(tennis.kind, 'individual');
    assert.equal(tennis.promotionCount, 0);
    assert.equal(tennis.relegationCount, 0);

    assert.equal(
      inferAccurateGender({ nameLatin: 'UEFA Women Champions League' }),
      'women'
    );
    assert.equal(inferAccurateGender({ nameAr: 'كأس العالم للسيدات' }), 'women');
  });

  it('deduplicates Brazilian team alias pairs such as Athletico-PR and Clube do Remo', () => {
    const brazilCat: CategoryNode = {
      id: 'cat-bsa',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'الدوري البرازيلي',
      nameLatin: 'Brasileirao Serie A',
      country: 'Brazil',
      season: '2026',
      order: 1,
    };

    const dupTeams: Team[] = [
      {
        id: 't-cap-1',
        nameAr: 'أتلتيكو باراناينسي',
        nameLatin: 'Atletico Paranaense',
        shortCode: 'CAP',
        colorHex: '#cc0000',
        sportType: 'football',
        nodeIds: ['cat-bsa'],
        country: 'Brazil',
      },
      {
        id: 't-cap-2',
        nameAr: 'أتلتيكو باراناينسي',
        nameLatin: 'Athletico-PR',
        shortCode: 'CAP',
        colorHex: '#cc0000',
        logoUrl: 'https://example.com/cap.png',
        sportType: 'football',
        nodeIds: ['cat-bsa'],
      },
      {
        id: 't-remo-1',
        nameAr: 'ريميو',
        nameLatin: 'Remo',
        shortCode: 'REM',
        colorHex: '#002244',
        sportType: 'football',
        nodeIds: ['cat-bsa'],
      },
      {
        id: 't-remo-2',
        nameAr: 'كلوب دو ريمو',
        nameLatin: 'Clube do Remo',
        shortCode: 'REM',
        colorHex: '#002244',
        logoUrl: 'https://example.com/remo.png',
        sportType: 'football',
        nodeIds: ['cat-bsa'],
        country: 'Brazil',
      },
    ];

    const { teams: deduped, mergedCount } = deduplicateTeamsList(
      dupTeams,
      undefined,
      [brazilCat]
    );
    assert.equal(deduped.length, 2);
    assert.equal(mergedCount, 2);
    assert.ok(deduped.every((t) => Boolean(t.logoUrl && t.country === 'Brazil')));
  });

  it('merges Football-Data scorers, foundedYear, and seasonWinner club honors', () => {
    const merged = mergeFootballDataIntoCatalog(
      { categories: [], teams: [], matches: [], topScorers: [] },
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
            season: '2025/2026',
            teamCount: 20,
            seasonWinner: {
              id: 64,
              name: 'Liverpool FC',
              shortName: 'Liverpool',
              tla: 'LIV',
            },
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
            stadiumLatin: 'Anfield',
            coachName: 'Arne Slot',
            foundedYear: 1892,
          },
        ],
        scorers: [
          {
            playerId: 101,
            playerName: 'Mohamed Salah',
            nationality: 'Egypt',
            teamId: 64,
            teamName: 'Liverpool FC',
            goals: 29,
            assists: 18,
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2025/2026',
          },
        ],
      }
    );

    const liverpool = merged.teams.find((t) => t.nameLatin === 'Liverpool FC');
    assert.ok(liverpool);
    assert.equal(liverpool.foundedYear, 1892);
    assert.ok((liverpool.titlesCount || 0) >= 1);
    assert.ok(
      (liverpool.honors || []).some(
        (h) =>
          (h.titleAr === 'الدوري الإنجليزي الممتاز' || h.titleLatin === 'Premier League') &&
          h.years.includes('2025/2026')
      )
    );
    assert.equal(merged.topScorers.length, 1);
    assert.equal(merged.topScorers[0].goals, 29);
    assert.equal(merged.topScorers[0].rank, 1);
    assert.equal(merged.topScorers[0].teamId, liverpool.id);
  });

  it('merges Odds/ESPN women competitions and top scorers cleanly', () => {
    const res = mergeOddsApiMatchesIntoCatalog(
      { categories: [], teams: [], matches: [], topScorers: [] },
      {
        discoveredSports: [
          {
            key: 'soccer_eng_wsl',
            group: 'Soccer',
            title: "England Women's Super League",
            description: "FA Women's Super League",
            active: true,
            hasOutrights: false,
            sportType: 'football',
          },
        ],
        teams: [
          {
            sportKey: 'soccer_eng_wsl',
            sportType: 'football',
            nameLatin: 'Chelsea Women',
            shortCode: 'CHE',
            country: 'England',
          },
        ],
        scorers: [
          {
            sportKey: 'soccer_eng_wsl',
            sportType: 'football',
            season: '2025/2026',
            playerNameLatin: 'Lauren James',
            teamNameLatin: 'Chelsea Women',
            goals: 14,
            assists: 6,
          },
        ],
      }
    );

    const wslNode = res.categories.find(
      (c) => c.kind !== 'folder' && /women/i.test(c.nameLatin || '')
    );
    assert.ok(wslNode);
    assert.equal(wslNode.gender, 'women');
    assert.equal(res.topScorers.length, 1);
    assert.equal(res.topScorers[0].playerNameLatin, 'Lauren James');
    assert.equal(res.topScorers[0].goals, 14);
    assert.equal(res.topScorers[0].rank, 1);
  });

  it('applies AI catalog import with categories, enriched club metadata, and top scorers', () => {
    const out = applyAiResultToCatalog({
      result: {
        categoriesToCreate: [
          {
            tempId: 'tmp-ligue1',
            sportType: 'football',
            nameAr: 'الدوري الجزائري للسيدات',
            nameLatin: 'Algeria Women Championship',
            gender: 'women',
            competitionFormat: 'league',
          },
        ],
        teamsToCreate: [
          {
            targetNodeId: 'tmp-ligue1',
            nameAr: 'شباب بلوزداد للسيدات',
            nameLatin: 'CR Belouizdad Women',
            shortCode: 'CRB',
            country: 'Algeria',
            gender: 'women',
            coachName: 'Coach Test',
            foundedYear: 1962,
            stadiumAr: 'ملعب 20 أوت',
            titlesCount: 4,
            honors: ['الدوري الجزائري'],
          },
        ],
        topScorers: [
          {
            playerNameAr: 'لاعبة الهداف',
            playerNameLatin: 'Top Striker',
            teamNameAr: 'شباب بلوزداد للسيدات',
            goals: 19,
            assists: 5,
          },
        ],
      },
      categories: [],
      teams: [],
      matches: [],
      athletes: [],
      adjustments: [],
      topScorers: [],
      fallbackNodeId: '',
    });

    const createdCat = out.nextCategories.find((c) => c.nameLatin === 'Algeria Women Championship');
    assert.ok(createdCat);
    assert.equal(createdCat.gender, 'women');

    const createdTeam = out.nextTeams.find((t) => t.nameLatin === 'CR Belouizdad Women');
    assert.ok(createdTeam);
    assert.equal(createdTeam.gender, 'women');
    assert.equal(createdTeam.coachName, 'Coach Test');
    assert.equal(createdTeam.foundedYear, 1962);
    assert.equal(createdTeam.titlesCount, 4);
    assert.ok((createdTeam.honors || []).length >= 1);

    assert.equal(out.nextTopScorers.length, 1);
    assert.equal(out.nextTopScorers[0].goals, 19);
    assert.equal(out.nextTopScorers[0].rank, 1);
    assert.equal(out.nextTopScorers[0].teamId, createdTeam.id);
  });

  it('supports full manual editing in Team Bank including sport, gender, coach, foundedYear, honors, and links', () => {
    const initialTeam: Team = {
      id: 'tm-1',
      nameAr: 'نادي تجريبي',
      nameLatin: 'Test Club',
      shortCode: 'TST',
      colorHex: '#066839',
      sportType: 'football',
      nodeIds: ['node-a'],
      country: 'Algeria',
    };

    const parsedHonors = parseHonorsText('البطولة الوطنية | 3 | 2021, 2023, 2025\nكأس الجمهورية | 2');
    assert.equal(parsedHonors.length, 2);
    assert.equal(parsedHonors[0].count, 3);
    assert.deepEqual(parsedHonors[0].years, ['2021', '2023', '2025']);
    assert.ok(formatHonorsText(parsedHonors).includes('البطولة الوطنية | 3 | 2021, 2023, 2025'));

    const { updatedTeam } = updateTeamManually([initialTeam], 'tm-1', {
      sportType: 'basketball',
      gender: 'women',
      coachName: 'Coach Alpha',
      foundedYear: 1975,
      honors: parsedHonors,
      titlesCount: 5,
      nodeIds: ['node-a', 'node-b'],
      country: 'France',
      stadiumAr: 'قاعة حرشة حسان',
    });

    assert.ok(updatedTeam);
    assert.equal(updatedTeam.sportType, 'basketball');
    assert.equal(updatedTeam.gender, 'women');
    assert.equal(updatedTeam.coachName, 'Coach Alpha');
    assert.equal(updatedTeam.foundedYear, 1975);
    assert.equal(updatedTeam.titlesCount, 5);
    assert.equal(updatedTeam.country, 'France');
    assert.deepEqual(updatedTeam.nodeIds, ['node-a', 'node-b']);
  });
});
