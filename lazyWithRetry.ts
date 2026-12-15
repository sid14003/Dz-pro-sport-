import React, { ComponentType, createElement, lazy } from 'react';

const RELOAD_GUARD_PREFIX = 'dz_chunk_reload_';
const RELOAD_COOLDOWN_MS = 25_000;
const DEFAULT_IMPORT_TIMEOUT_MS = 42_000;
const SLOW_IMPORT_TIMEOUT_MS = 75_000;
const POST_RELOAD_GRACE_MS = 2_200;

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

function getNetworkConnection(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
}

export function shouldSpeculativelyPreload(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (navigator.onLine === false) return false;
  const conn = getNetworkConnection();
  if (!conn) return true;
  if (conn.saveData) return false;
  const eff = (conn.effectiveType || '').toLowerCase();
  if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return false;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.5) return false;
  return true;
}

export function getAdaptiveImportTimeoutMs(explicitMs?: number): number {
  if (typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > 0) {
    return explicitMs;
  }
  const conn = getNetworkConnection();
  if (conn) {
    const eff = (conn.effectiveType || '').toLowerCase();
    if (
      conn.saveData ||
      eff === 'slow-2g' ||
      eff === '2g' ||
      eff === '3g' ||
      (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.2)
    ) {
      return SLOW_IMPORT_TIMEOUT_MS;
    }
  }
  return DEFAULT_IMPORT_TIMEOUT_MS;
}

export function isChunkTimeoutError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
      ? error
      : String(error || '');
  return msg.toLowerCase().includes('timed out loading module');
}

export function isDynamicImportError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
      ? error
      : String(error || '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('unable to preload css') ||
    lower.includes('timed out loading module')
  );
}

export function isStaleChunkFetchError(error: unknown): boolean {
  if (!isDynamicImportError(error) || isChunkTimeoutError(error)) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  return true;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function withImportTimeout<R>(
  promise: Promise<R>,
  timeoutMs: number,
  chunkKey: string
): Promise<R> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }
  return new Promise<R>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out loading module (${chunkKey}) after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function tryGuardedChunkReload(chunkKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storageKey = `${RELOAD_GUARD_PREFIX}${chunkKey}`;
    const lastAttempt = Number(window.sessionStorage.getItem(storageKey) || '0');
    const now = Date.now();
    if (!Number.isFinite(lastAttempt) || now - lastAttempt > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(storageKey, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return false;
}

export interface LazyWithRetryOptions {
  timeoutMs?: number;
  delays?: number[];
  skipReload?: boolean;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  chunkKey: string,
  options: LazyWithRetryOptions = {}
): ComponentType<React.ComponentProps<T>> {
  const delays = options.delays ?? [0, 700];

  const createInnerLazy = () =>
    lazy(async () => {
      let lastError: unknown;
      const timeoutMs = getAdaptiveImportTimeoutMs(options.timeoutMs);

      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await waitMs(delays[attempt]);
        }
        try {
          const mod = await withImportTimeout(factory(), timeoutMs, chunkKey);
          try {
            if (typeof window !== 'undefined') {
              window.sessionStorage.removeItem(`${RELOAD_GUARD_PREFIX}${chunkKey}`);
            }
          } catch {
            // Ignore storage cleanup errors
          }
          return mod;
        } catch (err) {
          lastError = err;
          if (!isDynamicImportError(err)) {
            currentLazy = createInnerLazy();
            throw err;
          }
        }
      }

      // Reset React.lazy instance so in-place Retry or re-opening never stays permanently poisoned
      currentLazy = createInnerLazy();

      if (!options.skipReload && isStaleChunkFetchError(lastError) && tryGuardedChunkReload(chunkKey)) {
        await waitMs(POST_RELOAD_GRACE_MS);
      }

      throw lastError instanceof Error
        ? lastError
        : new Error(`Failed to load module: ${chunkKey}`);
    });

  let currentLazy = createInnerLazy();

  const RetryableLazy: React.FC<React.ComponentProps<T>> = (props) =>
    createElement(currentLazy, props);
  RetryableLazy.displayName = `Lazy(${chunkKey})`;

  return RetryableLazy as ComponentType<React.ComponentProps<T>>;
}

export function preloadLazyModule(factory: () => Promise<unknown>, force = false): void {
  if (!force && !shouldSpeculativelyPreload()) return;
  try {
    void factory().catch(() => {});
  } catch {
    // Ignore synchronous preload errors
  }
}
