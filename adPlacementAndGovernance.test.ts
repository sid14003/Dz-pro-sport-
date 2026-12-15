import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import {
  ALL_AD_PLACEMENT_KEYS,
  buildAllAdBannerPagesMap,
  isFixedAdVisibleForTarget,
} from '../src/utils/adPlacement';
import { INITIAL_SETTINGS } from '../src/data/seedCatalog';
import type { AppSettings } from '../src/types/dzsport';

describe('Fixed Ad Placement (Chat & Tabs) + Super Admin Cache Purge', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    process.env.NODE_ENV = 'test';
    const app = createDzSportApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('defaults fixed ad banner visible across all 7 targets including general, public, and private chat', () => {
    assert.equal(ALL_AD_PLACEMENT_KEYS.length, 7);
    for (const target of ALL_AD_PLACEMENT_KEYS) {
      assert.equal(
        isFixedAdVisibleForTarget(INITIAL_SETTINGS, target, true),
        true,
        `${target} should default to visible`
      );
    }
  });

  it('respects global adBannerVisible=false, per-target overrides, and room access lock', () => {
    const globalOff: AppSettings = {
      ...INITIAL_SETTINGS,
      adBannerVisible: false,
    };
    for (const target of ALL_AD_PLACEMENT_KEYS) {
      assert.equal(isFixedAdVisibleForTarget(globalOff, target, true), false);
    }

    const selective: AppSettings = {
      ...INITIAL_SETTINGS,
      adBannerVisible: true,
      adBannerPages: {
        ...buildAllAdBannerPagesMap(true),
        chatGeneral: false,
        chatPrivateGroups: true,
      },
    };
    assert.equal(isFixedAdVisibleForTarget(selective, 'chatGeneral', true), false);
    assert.equal(isFixedAdVisibleForTarget(selective, 'chatPublicGroups', true), true);
    assert.equal(isFixedAdVisibleForTarget(selective, 'chatPrivateGroups', true), true);
    // Locked private group (user has not joined / not unlocked) must hide ad strip
    assert.equal(isFixedAdVisibleForTarget(selective, 'chatPrivateGroups', false), false);
  });

  it('rejects unauthenticated requests to Super Admin POST /api/admin/cache/clear', async () => {
    const res = await fetch(`${baseUrl}/api/admin/cache/clear`, {
      method: 'POST',
    });
    assert.equal(res.status, 401);
  });
});
