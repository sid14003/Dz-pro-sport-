import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import zlib from 'node:zlib';
import express from 'express';
import {
  getAdaptiveImportTimeoutMs,
  isChunkTimeoutError,
  isDynamicImportError,
  isStaleChunkFetchError,
  withImportTimeout,
} from '../src/utils/lazyWithRetry.ts';
import {
  createResponseCompressionMiddleware,
  isCompressibleContentType,
} from '../server/httpCompression.ts';
import {
  collectSnapshotIdsToDelete,
  pruneSnapshotsKeepLatest,
} from '../src/utils/snapshotRetention.ts';

test('withImportTimeout resolves fast module promise and cleans up timer', async () => {
  const result = await withImportTimeout(Promise.resolve({ ok: true }), 500, 'AdminPanel');
  assert.deepEqual(result, { ok: true });
});

test('withImportTimeout rejects slow stalled promise with dynamic import error message', async () => {
  const stalled = new Promise<string>(() => {});
  await assert.rejects(
    withImportTimeout(stalled, 40, 'AdminPanel'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /Timed out loading module \(AdminPanel\)/);
      assert.equal(isDynamicImportError(err), true);
      return true;
    }
  );
});

test('isCompressibleContentType identifies text, JS, JSON, and skips binaries or SSE', () => {
  assert.equal(isCompressibleContentType('application/javascript; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('application/json; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('text/html; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('image/svg+xml'), true);
  assert.equal(isCompressibleContentType('image/png'), false);
  assert.equal(isCompressibleContentType('text/event-stream'), false);
  assert.equal(isCompressibleContentType(undefined), false);
});

test('httpCompression middleware gzips JSON >= 1KB and leaves small or PNG responses uncompressed', async () => {
  const app = express();
  app.use(createResponseCompressionMiddleware());

  const bigJson = JSON.stringify({ items: Array.from({ length: 120 }, (_, i) => `team-${i}-dzprosport`) });
  app.get('/big.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', String(Buffer.byteLength(bigJson)));
    res.end(bigJson);
  });

  app.get('/small.json', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/image.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.end(Buffer.alloc(2048, 0x89));
  });

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const fetchRaw = (urlPath: string) =>
      new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
        const req = http.request(
          `${baseUrl}${urlPath}`,
          { headers: { 'Accept-Encoding': 'gzip, deflate' } },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c) => chunks.push(Buffer.from(c)));
            res.on('end', () => {
              resolve({
                status: res.statusCode || 0,
                headers: res.headers,
                body: Buffer.concat(chunks),
              });
            });
          }
        );
        req.on('error', reject);
        req.end();
      });

    const bigRes = await fetchRaw('/big.json');
    assert.equal(bigRes.status, 200);
    assert.equal(bigRes.headers['content-encoding'], 'gzip');
    assert.match(String(bigRes.headers['vary'] || ''), /Accept-Encoding/i);
    assert.ok(bigRes.body.length < Buffer.byteLength(bigJson));
    const unzipped = zlib.gunzipSync(bigRes.body).toString('utf8');
    assert.equal(unzipped, bigJson);

    const smallRes = await fetchRaw('/small.json');
    assert.equal(smallRes.status, 200);
    assert.equal(smallRes.headers['content-encoding'], undefined);
    assert.deepEqual(JSON.parse(smallRes.body.toString('utf8')), { ok: true });

    const pngRes = await fetchRaw('/image.png');
    assert.equal(pngRes.status, 200);
    assert.equal(pngRes.headers['content-encoding'], undefined);
    assert.equal(pngRes.body.length, 2048);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('pruneSnapshotsKeepLatest retains strictly the single newest snapshot and returns older IDs', () => {
  const mkSnap = (id: string, createdAt: string) => ({
    id,
    labelAr: id,
    createdBy: 'admin',
    createdAt,
    counts: { categories: 1, teams: 2, matches: 3, topScorers: 0, athletes: 0 },
  });

  const res = pruneSnapshotsKeepLatest([
    mkSnap('snap-old-1', '2026-12-10T10:00:00.000Z'),
    mkSnap('snap-latest', '2026-12-14T08:00:00.000Z'),
    mkSnap('snap-old-2', '2026-12-12T12:00:00.000Z'),
  ]);

  assert.equal(res.kept.length, 1);
  assert.equal(res.kept[0].id, 'snap-latest');
  assert.deepEqual(res.removedIds.sort(), ['snap-old-1', 'snap-old-2']);
});

test('collectSnapshotIdsToDelete preserves explicit keepId or newest entry and deduplicates older IDs', () => {
  assert.deepEqual(
    collectSnapshotIdsToDelete(['snap-3', 'snap-2', 'snap-1', 'snap-2']),
    ['snap-2', 'snap-1']
  );
  assert.deepEqual(
    collectSnapshotIdsToDelete(['snap-3', 'snap-4', 'snap-1'], 'snap-4'),
    ['snap-3', 'snap-1']
  );
  assert.deepEqual(collectSnapshotIdsToDelete(['snap-only']), []);
});

test('isChunkTimeoutError and isStaleChunkFetchError classify timeouts vs stale chunks cleanly', () => {
  const timeoutErr = new Error('Timed out loading module (AdminPanel) after 75000ms');
  const staleErr = new Error('Failed to fetch dynamically imported module: https://example.com/assets/AdminPanel-123.js');

  assert.equal(isChunkTimeoutError(timeoutErr), true);
  assert.equal(isStaleChunkFetchError(timeoutErr), false);

  assert.equal(isChunkTimeoutError(staleErr), false);
  assert.equal(isStaleChunkFetchError(staleErr), true);
  assert.equal(getAdaptiveImportTimeoutMs(50_000), 50_000);
  assert.ok(getAdaptiveImportTimeoutMs() >= 42_000);
});

