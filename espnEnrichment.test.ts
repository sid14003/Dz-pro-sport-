import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapEspnEventToEnrichedData,
  normalizeSoccerTeamName,
  resolveEspnSlugForCompetition,
} from '../server/espnEnrichment';
import { getMatchCardCounts, inferCompetitionCodeForNode } from '../src/utils/standingsEngine';
import type { MatchItem } from '../src/types/dzsport';

describe('ESPN Enrichment Mapping & Card Counts', () => {
  it('normalizes soccer team aliases and resolves football-data competition codes to ESPN slugs', () => {
    assert.equal(normalizeSoccerTeamName("Nott'm Forest"), 'nottingham forest');
    assert.equal(normalizeSoccerTeamName('Atlético Madrid'), 'atletico madrid');
    assert.equal(resolveEspnSlugForCompetition('PL'), 'eng.1');
    assert.equal(resolveEspnSlugForCompetition('PD'), 'esp.1');
    assert.equal(resolveEspnSlugForCompetition('CL'), 'uefa.champions');
  });

  it('extracts venue, goalscorers, yellow/red card counts, live clock, and lineups from ESPN event + summary', () => {
    const mapped = mapEspnEventToEnrichedData(
      {
        id: '704123',
        status: {
          clock: 4080,
          displayClock: "68'",
          type: { state: 'in', completed: false },
        },
        competitions: [
          {
            venue: { fullName: 'Estadio La Cartuja', address: { city: 'Seville' } },
            competitors: [
              {
                homeAway: 'home',
                team: { id: '244', displayName: 'Real Betis', shortDisplayName: 'Betis' },
                statistics: [
                  { name: 'possessionPct', displayValue: '58' },
                  { name: 'totalShots', displayValue: '11' },
                ],
              },
              {
                homeAway: 'away',
                team: { id: '101', displayName: 'Rayo Vallecano', shortDisplayName: 'Rayo' },
                statistics: [{ name: 'totalShots', displayValue: '7' }],
              },
            ],
            details: [
              {
                clock: { value: 1320, displayValue: "22'" },
                team: { id: '244' },
                scoringPlay: true,
                athletesInvolved: [{ displayName: 'Isco' }, { displayName: 'Lo Celso' }],
              },
              {
                clock: { value: 2100, displayValue: "35'" },
                team: { id: '101' },
                yellowCard: true,
                athletesInvolved: [{ displayName: 'Isi Palazon' }],
              },
              {
                clock: { value: 2700, displayValue: "45'" },
                team: { id: '244' },
                yellowCard: true,
                athletesInvolved: [{ displayName: 'Marc Bartra' }],
              },
              {
                clock: { value: 3600, displayValue: "60'" },
                team: { id: '101' },
                redCard: true,
                athletesInvolved: [{ displayName: 'Pathé Ciss' }],
              },
            ],
          },
        ],
      },
      'esp.1',
      {
        rosters: [
          {
            homeAway: 'home',
            formation: '4-2-3-1',
            roster: [
              {
                starter: true,
                jersey: '22',
                athlete: { displayName: 'Isco' },
                position: { abbreviation: 'AM' },
              },
              {
                starter: false,
                jersey: '9',
                athlete: { displayName: 'Vitor Roque' },
                position: { abbreviation: 'F' },
              },
            ],
          },
          {
            homeAway: 'away',
            formation: '4-4-2',
            roster: [
              {
                starter: true,
                jersey: '7',
                athlete: { displayName: 'Isi Palazon' },
                position: { abbreviation: 'RW' },
              },
            ],
          },
        ],
      }
    );

    assert.ok(mapped);
    assert.equal(mapped.venueName, 'Estadio La Cartuja');
    assert.equal(mapped.currentMinute, 68);
    assert.equal(mapped.stats?.yellowCardsHome, 1);
    assert.equal(mapped.stats?.yellowCardsAway, 1);
    assert.equal(mapped.stats?.redCardsHome, 0);
    assert.equal(mapped.stats?.redCardsAway, 1);
    assert.equal(mapped.stats?.possessionHome, 58);
    assert.equal(mapped.formationHome, '4-2-3-1');
    assert.deepEqual(mapped.lineupHome, ['Isco']);
    assert.equal(mapped.subsHome?.[0]?.nameLatin, 'Vitor Roque');
    assert.equal(mapped.events?.length, 4);
    assert.equal(mapped.events?.[0]?.type, 'goal');
    assert.equal(mapped.events?.[0]?.playerLatin, 'Isco');
  });

  it('computes combined yellow/red card counts and infers competition codes for schedule nodes', () => {
    const sampleMatch = {
      id: 'fd-m-1',
      nodeId: 'fd-pd',
      season: '2026/2027',
      round: 'J14',
      date: '2026-11-28',
      time: '21:00',
      homeTeamId: 'h1',
      awayTeamId: 'a1',
      homeScore: 1,
      awayScore: 1,
      status: 'finished',
      stats: { yellowCardsHome: 2, yellowCardsAway: 3, redCardsHome: 0, redCardsAway: 1 },
      events: [
        { minute: '12', type: 'yellow', playerAr: 'P1', playerLatin: 'P1', side: 'home' },
      ],
    } as MatchItem;

    const counts = getMatchCardCounts(sampleMatch);
    assert.equal(counts.hasCardData, true);
    assert.equal(counts.yellowTotal, 5);
    assert.equal(counts.redTotal, 1);
    assert.equal(inferCompetitionCodeForNode(null, 'fd-pd'), 'PD');
    assert.equal(inferCompetitionCodeForNode(null, 'eng-pl'), 'PL');
  });
});
