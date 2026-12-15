import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTeamRecentForm,
  shouldShowTeamCountryFlag,
} from '../src/utils/standingsEngine';
import {
  SHARE_COLOR_PRESETS,
  getContrastTextForBg,
  isColorLightHex,
} from '../src/utils/shareImageGenerator';
import type { CategoryNode, MatchItem } from '../src/types/dzsport';

describe('World-Class Standings Flags, Form & Studio Image Contrast', () => {
  it('suppresses redundant country flags in domestic leagues and shows them only in continental/international competitions', () => {
    const dzCountry: CategoryNode = {
      id: 'cat-dz',
      parentId: null,
      sportType: 'football',
      kind: 'folder',
      nameAr: 'الجزائر',
      nameLatin: 'Algeria',
      season: '2026/2027',
      country: 'DZ',
      order: 1,
    };
    const dzLeague: CategoryNode = {
      id: 'node-dz-l1',
      parentId: 'cat-dz',
      sportType: 'football',
      kind: 'league',
      nameAr: 'الرابطة المحترفة الأولى',
      nameLatin: 'Ligue 1 Mobilis',
      season: '2026/2027',
      country: 'DZ',
      order: 2,
    };
    const engLeague: CategoryNode = {
      id: 'node-eng-pl',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'الدوري الإنجليزي الممتاز',
      nameLatin: 'Premier League',
      season: '2026/2027',
      country: 'England',
      order: 3,
    };
    const uclNode: CategoryNode = {
      id: 'node-ucl',
      parentId: null,
      sportType: 'football',
      kind: 'cup',
      nameAr: 'دوري أبطال أوروبا',
      nameLatin: 'UEFA Champions League',
      season: '2026/2027',
      competitionScope: 'club',
      order: 4,
    };
    const worldCupNode: CategoryNode = {
      id: 'node-wc',
      parentId: null,
      sportType: 'football',
      kind: 'cup',
      nameAr: 'كأس العالم',
      nameLatin: 'FIFA World Cup',
      season: '2026/2027',
      competitionScope: 'national',
      order: 5,
    };

    const allCats = [dzCountry, dzLeague, engLeague, uclNode, worldCupNode];

    assert.equal(shouldShowTeamCountryFlag(dzLeague, allCats), false);
    assert.equal(shouldShowTeamCountryFlag(engLeague, allCats), false);
    assert.equal(shouldShowTeamCountryFlag(uclNode, allCats), true);
    assert.equal(shouldShowTeamCountryFlag(worldCupNode, allCats), true);
    assert.equal(shouldShowTeamCountryFlag(null, allCats), false);
  });

  it('computes team recent form chronologically (oldest -> newest) across scoped finished matches', () => {
    const base: Omit<MatchItem, 'id' | 'date' | 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'status'> = {
      nodeId: 'league-1',
      season: '2026/2027',
      round: 'R1',
      time: '18:00',
    };

    const matches: MatchItem[] = [
      { ...base, id: 'm1', date: '2026-10-01', homeTeamId: 'mca', awayTeamId: 'usma', homeScore: 2, awayScore: 0, status: 'finished' },
      { ...base, id: 'm2', date: '2026-10-08', homeTeamId: 'crb', awayTeamId: 'mca', homeScore: 1, awayScore: 1, status: 'finished' },
      { ...base, id: 'm3', date: '2026-10-15', homeTeamId: 'mca', awayTeamId: 'jsk', homeScore: 0, awayScore: 1, status: 'finished' },
      { ...base, id: 'm4', date: '2026-10-22', homeTeamId: 'ess', awayTeamId: 'mca', homeScore: 1, awayScore: 3, status: 'finished' },
      { ...base, id: 'm5', date: '2026-10-29', homeTeamId: 'mca', awayTeamId: 'csc', homeScore: 2, awayScore: 2, status: 'finished' },
      { ...base, id: 'm6', date: '2026-11-05', homeTeamId: 'mca', awayTeamId: 'pac', homeScore: null, awayScore: null, status: 'scheduled' },
      { ...base, nodeId: 'other-cup', id: 'm7', date: '2026-10-25', homeTeamId: 'mca', awayTeamId: 'usmk', homeScore: 4, awayScore: 0, status: 'finished' },
    ];

    const leagueForm = computeTeamRecentForm('mca', matches, 5, 'league-1', '2026/2027');
    assert.deepEqual(leagueForm, ['W', 'D', 'L', 'W', 'D']);

    const lastThreeAllComps = computeTeamRecentForm('mca', matches, 3);
    assert.deepEqual(lastThreeAllComps, ['W', 'W', 'D']);
  });

  it('maintains readable WCAG text contrast across light and dark studio presets', () => {
    assert.ok(SHARE_COLOR_PRESETS.length >= 6);

    assert.equal(getContrastTextForBg('#F8FAFC'), '#0F172A');
    assert.equal(getContrastTextForBg('#072B1C'), '#FFFFFF');
    assert.equal(isColorLightHex('#FFFFFF'), true);
    assert.equal(isColorLightHex('#0F172A'), false);

    for (const preset of SHARE_COLOR_PRESETS) {
      const expectedText = getContrastTextForBg(preset.bgPrimaryHex);
      assert.equal(
        getContrastTextForBg(preset.textHex) === expectedText,
        false,
        `Preset ${preset.id} textHex should contrast against bgPrimaryHex`
      );
      const expectedScoreText = getContrastTextForBg(preset.scoreBgHex);
      assert.equal(
        getContrastTextForBg(preset.scoreTextHex) === expectedScoreText,
        false,
        `Preset ${preset.id} scoreTextHex should contrast against scoreBgHex`
      );
    }
  });
});
