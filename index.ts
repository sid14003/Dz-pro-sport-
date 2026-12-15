import {
  MULTI_PROVIDER_BY_ID,
  MULTI_PROVIDER_CATALOG,
  type ExtractedPostResult,
  type MultiProviderSourceId,
  type MultiProviderSyncResponse,
  type NormalizedProviderClub,
  type NormalizedProviderMatch,
  type NormalizedProviderStandingRow,
  type ProviderBrowseResponse,
  type ProviderBulletinsDto,
  type ProviderDiagnosticWarning,
} from './types.ts';
import {
  browseDzLaravelDivision,
  browseLnfaDivision,
  pruneDzLaravelCaches,
} from './dzLaravelNetwork.ts';
import {
  browseElHeddafDivision,
  browseFabbPosts,
  browseLnffDivision,
  browseLrfAnnabaDivision,
  browseLrfBlidaDivision,
  browseLrfOranDivision,
  computeStandingsFromMatches,
  pruneDzHtmlAndFeedCaches,
} from './dzHtmlAndFeeds.ts';
import { extractSportsPostWithOptionalAi } from './multiSportAndPosts.ts';

export { MULTI_PROVIDER_CATALOG, MULTI_PROVIDER_BY_ID };
export type {
  MultiProviderSourceId,
  ProviderBrowseResponse,
  MultiProviderSyncResponse,
  ExtractedPostResult,
};

export function pruneMultiProviderCaches(): void {
  pruneDzLaravelCaches();
  pruneDzHtmlAndFeedCaches();
}

export function getProviderCatalogPublic() {
  return MULTI_PROVIDER_CATALOG.map((s) => ({
    sourceId: s.sourceId,
    nameAr: s.nameAr,
    nameLatin: s.nameLatin,
    sportType: s.sportType,
    websiteUrl: s.websiteUrl,
    adapterKind: s.adapterKind,
    ...(s.helperNoteAr ? { helperNoteAr: s.helperNoteAr } : {}),
    divisions: s.divisions,
  }));
}

export async function browseMultiProvider(params: {
  sourceId: MultiProviderSourceId;
  divisionKey?: string;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  const source = MULTI_PROVIDER_BY_ID.get(params.sourceId);
  if (!source) {
    throw new Error('معرّف المزود غير مدرج في القائمة المسموحة.');
  }

  const division = params.divisionKey
    ? source.divisions.find((d) => d.divisionKey === params.divisionKey)
    : source.divisions[0];
  if (!division) {
    throw new Error('معرّف القسم غير مدرج تحت هذا المزود.');
  }

  if (source.adapterKind === 'manual_post_extractor') {
    return {
      sourceId: source.sourceId,
      sourceNameAr: source.nameAr,
      division,
      rounds: [{ roundNumber: 1, labelAr: 'يتطلب إدخالاً يدوياً', isCurrent: true }],
      selectedRound: 1,
      matches: [],
      standings: [],
      clubs: [],
      warnings: [
        {
          sourceId: source.sourceId,
          code: 'login_wall',
          messageAr:
            source.helperNoteAr ||
            'استخدم مستخرج المنشورات المدمج للصق النتائج وجدول الترتيب مباشرة.',
        },
      ],
      fetchedAt: new Date().toISOString(),
    };
  }

  let res: ProviderBrowseResponse;
  switch (source.adapterKind) {
    case 'laravel_network':
      res = await browseDzLaravelDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'lnfa_html':
      res = await browseLnfaDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'lnff_json':
      res = await browseLnffDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'elheddaf_json':
      res = await browseElHeddafDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'blida_html':
      res = await browseLrfBlidaDivision({
        source,
        division,
      });
      break;
    case 'oran_html':
      res = await browseLrfOranDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'annaba_html':
      res = await browseLrfAnnabaDivision({
        source,
        division,
        roundNumber: params.roundNumber,
      });
      break;
    case 'fabb_wp':
      res = await browseFabbPosts({
        source,
        division,
      });
      break;
  }

  const hasOfficialRows = res.standings.some((row) => row.played > 0);
  const hasFinishedMatches = res.matches.some(
    (m) => m.status === 'finished' && m.homeScore !== null && m.awayScore !== null
  );
  if (!hasOfficialRows && hasFinishedMatches) {
    res = {
      ...res,
      standings: computeStandingsFromMatches({
        matches: res.matches,
        clubs: res.clubs,
        targetNodeId: division.targetNodeId,
        sportType: division.sportType,
        gender: division.gender,
        season: division.season,
      }),
    };
  }

  return res;
}

export async function syncMultiProviderSources(params: {
  sourceIds?: MultiProviderSourceId[];
  divisionKeysBySource?: Partial<Record<MultiProviderSourceId, string[]>>;
}): Promise<MultiProviderSyncResponse> {
  const defaultActiveIds: MultiProviderSourceId[] = [
    'lnff',
    'elheddaf',
    'lrf_ouargla',
    'lrf_alger',
    'lrf_blida',
    'lrf_batna',
    'lrf_annaba',
    'lrf_oran',
    'lrf_saida',
    'fabb',
  ];

  const requestedIds = (params.sourceIds && params.sourceIds.length > 0
    ? params.sourceIds
    : defaultActiveIds
  ).filter((id) => MULTI_PROVIDER_BY_ID.has(id));

  const clubs: NormalizedProviderClub[] = [];
  const matches: NormalizedProviderMatch[] = [];
  const standings: NormalizedProviderStandingRow[] = [];
  const bulletins: ProviderBulletinsDto[] = [];
  const warnings: ProviderDiagnosticWarning[] = [];

  for (const sid of requestedIds) {
    const source = MULTI_PROVIDER_BY_ID.get(sid);
    if (!source) continue;

    if (source.adapterKind === 'manual_post_extractor') {
      warnings.push({
        sourceId: sid,
        code: 'login_wall',
        messageAr: source.helperNoteAr || `${source.nameAr}: يستخدم مستخرج المنشورات المدمج.`,
      });
      continue;
    }

    const filterKeys = params.divisionKeysBySource?.[sid];
    const targetDivisions =
      Array.isArray(filterKeys) && filterKeys.length > 0
        ? source.divisions.filter((d) => filterKeys.includes(d.divisionKey))
        : source.sourceId === 'fabb'
        ? source.divisions.slice(0, 1) // FABB WP feed is global across divisions
        : source.divisions;

    // Fetch up to 2 divisions concurrently per source
    const divs = [...targetDivisions];
    while (divs.length > 0) {
      const batch = divs.splice(0, 2);
      const results = await Promise.all(
        batch.map((div) =>
          browseMultiProvider({ sourceId: sid, divisionKey: div.divisionKey }).catch((err) => {
            warnings.push({
              sourceId: sid,
              code: 'upstream_timeout',
              messageAr: `${source.nameAr} (${div.labelAr}): ${
                err instanceof Error ? err.message : 'تعذر الاتصال بالمصدر'
              }`,
            });
            return null;
          })
        )
      );

      for (const res of results) {
        if (!res) continue;
        clubs.push(...res.clubs);
        matches.push(...res.matches);
        standings.push(...res.standings);
        if (res.bulletins) bulletins.push(...res.bulletins);
        warnings.push(...res.warnings);
      }
    }
  }

  // Ensure every division with finished matches has standings rows if feed omitted an official table
  const activeStandingsKeySet = new Set<string>();
  for (const row of standings) {
    if (row.played > 0) {
      activeStandingsKeySet.add(`${row.targetNodeId}::${row.season}`);
    }
  }
  const matchesByBucket = new Map<string, NormalizedProviderMatch[]>();
  for (const m of matches) {
    if (m.status !== 'finished' || m.homeScore === null || m.awayScore === null) continue;
    const key = `${m.targetNodeId}::${m.season}`;
    if (activeStandingsKeySet.has(key)) continue;
    const arr = matchesByBucket.get(key) || [];
    arr.push(m);
    matchesByBucket.set(key, arr);
  }
  if (matchesByBucket.size > 0) {
    const clubsByBucket = new Map<string, NormalizedProviderClub[]>();
    for (const c of clubs) {
      for (const key of matchesByBucket.keys()) {
        if (key.startsWith(`${c.targetNodeId}::`)) {
          const arr = clubsByBucket.get(key) || [];
          arr.push(c);
          clubsByBucket.set(key, arr);
        }
      }
    }
    for (const [bucketKey, bucketMatches] of matchesByBucket.entries()) {
      const sample = bucketMatches[0];
      if (!sample) continue;
      const computed = computeStandingsFromMatches({
        matches: bucketMatches,
        clubs: clubsByBucket.get(bucketKey) || [],
        targetNodeId: sample.targetNodeId,
        sportType: sample.sportType,
        gender: sample.gender,
        season: sample.season,
      });
      if (computed.length > 0) {
        standings.push(...computed);
      }
    }
  }

  return {
    syncedSources: requestedIds,
    clubs,
    matches,
    standings,
    bulletins,
    warnings,
    fetchedAt: new Date().toISOString(),
  };
}

export { extractSportsPostWithOptionalAi };
