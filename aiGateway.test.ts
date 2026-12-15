import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertSafePublicUrl,
  extractJsonFromAiText,
  generateWithConfiguredAi,
  getAiProvidersPublicStatus,
  getAiUsageMetrics,
  isPrivateIpAddress,
  isPrivateOrLocalHost,
  looksLikeApiKeyOrSecret,
  resolveGrokRuntimeConfig,
  sanitizeModelEnv,
  updateServerAiPolicy,
} from '../server/aiProviders';

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

afterEach(() => {
  globalThis.fetch = originalFetch;
  process.env = { ...originalEnv };
  updateServerAiPolicy({
    disabledProviders: [],
    fallbackOrder: ['gemini', 'grok'],
    perUserDailyLimit: 250,
  });
});

describe('SSRF & DNS Rebinding Guard', () => {
  it('blocks private IPv4, IPv6, IPv4-mapped IPv6, CGNAT, and obfuscated numeric/hex hosts', () => {
    assert.equal(isPrivateIpAddress('127.0.0.1'), true);
    assert.equal(isPrivateIpAddress('169.254.169.254'), true);
    assert.equal(isPrivateIpAddress('100.64.12.1'), true);
    assert.equal(isPrivateIpAddress('192.168.1.10'), true);
    assert.equal(isPrivateIpAddress('::1'), true);
    assert.equal(isPrivateIpAddress('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateIpAddress('::ffff:7f00:1'), true);
    assert.equal(isPrivateIpAddress('8.8.8.8'), false);

    assert.equal(isPrivateOrLocalHost('localhost'), true);
    assert.equal(isPrivateOrLocalHost('metadata.google.internal'), true);
    assert.equal(isPrivateOrLocalHost('2130706433'), true);
    assert.equal(isPrivateOrLocalHost('0x7f000001'), true);
    assert.equal(isPrivateOrLocalHost('lfp.dz'), false);
  });

  it('rejects DNS resolution pointing to private IP addresses and allows public DNS records', async () => {
    await assert.rejects(
      assertSafePublicUrl('https://rebind.example.com/feed', {
        lookupFn: async () => [{ address: '127.0.0.1', family: 4 }],
      }),
      /private\/internal/i
    );

    const parsed = await assertSafePublicUrl('https://www.lfp.dz/results', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    assert.equal(parsed.hostname, 'www.lfp.dz');
  });
});

describe('Unified Multi-AI Gateway & Failover', () => {
  it('parses JSON cleanly out of markdown fences', () => {
    const parsed = extractJsonFromAiText<{ ok: boolean; count: number }>(
      'Here is the output:\n```json\n{"ok":true,"count":4}\n```\n'
    );
    assert.deepEqual(parsed, { ok: true, count: 4 });
  });

  it('rejects API keys and URLs from model names and rescues swapped Groq/Grok env vars', () => {
    assert.equal(looksLikeApiKeyOrSecret('gsk_1234567890abcdef'), true);
    assert.equal(looksLikeApiKeyOrSecret('xai-1234567890abcdef'), true);
    assert.equal(looksLikeApiKeyOrSecret('https://api.x.ai/v1'), true);
    assert.equal(looksLikeApiKeyOrSecret('grok-3-mini'), false);

    assert.equal(sanitizeModelEnv('gsk_secret_token_here', 'grok-3-mini'), 'grok-3-mini');
    assert.equal(sanitizeModelEnv('llama-3.3-70b-versatile', 'grok-3-mini'), 'llama-3.3-70b-versatile');

    delete process.env.GROK_API_KEY;
    delete process.env.XAI_API_KEY;
    delete process.env.XAI_BASE_URL;
    process.env.GROK_MODEL = 'gsk_swapped_secret_key_value';

    const cfg = resolveGrokRuntimeConfig();
    assert.equal(cfg.isGroqBackend, true);
    assert.equal(cfg.baseUrl, 'https://api.groq.com/openai/v1');
    assert.equal(cfg.model, 'llama-3.3-70b-versatile');
    assert.equal(cfg.apiKey, 'gsk_swapped_secret_key_value');

    const status = getAiProvidersPublicStatus();
    const grokStatus = status.providers.find((p) => p.id === 'grok');
    assert.ok(grokStatus);
    assert.equal(grokStatus.configured, true);
    assert.equal(grokStatus.defaultModel, 'llama-3.3-70b-versatile');
    assert.ok(!grokStatus.defaultModel.includes('gsk_'));
  });

  it('switches xAI grok-3-mini to vision model when images are attached and Groq text model to llama-4-scout', () => {
    process.env.GROK_API_KEY = 'xai-real-xai-key-value';
    process.env.GROK_MODEL = 'grok-3-mini';
    delete process.env.XAI_BASE_URL;

    const xaiImgCfg = resolveGrokRuntimeConfig({ hasImages: true });
    assert.equal(xaiImgCfg.isGroqBackend, false);
    assert.equal(xaiImgCfg.baseUrl, 'https://api.x.ai/v1');
    assert.equal(xaiImgCfg.model, 'grok-2-vision-1212');

    process.env.GROK_API_KEY = 'gsk_real_groq_key_value';
    delete process.env.GROK_MODEL;
    const groqImgCfg = resolveGrokRuntimeConfig({ hasImages: true });
    assert.equal(groqImgCfg.isGroqBackend, true);
    assert.equal(groqImgCfg.model, 'meta-llama/llama-4-scout-17b-16e-instruct');
  });

  it('supports Grok (xAI) generation and records usage metrics', async () => {
    process.env.GROK_API_KEY = 'xai-test-grok-key';
    delete process.env.GEMINI_API_KEY;

    let callCount = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      callCount++;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('api.x.ai')) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"summaryAr":"تم بنجاح"}' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL ${url}`);
    }) as typeof fetch;

    const result = await generateWithConfiguredAi({
      preferredProvider: 'grok',
      actorUid: 'test-actor-1',
      operation: 'unit-test',
      promptText: 'Return JSON summary',
      expectJson: true,
    });

    assert.equal(callCount, 1);
    assert.equal(result.providerUsed, 'grok');
    assert.equal(result.attempts.length, 1);
    assert.equal(result.attempts[0].ok, true);

    const metrics = getAiUsageMetrics();
    assert.ok(metrics.totals.requests >= 1);
    assert.ok(metrics.totals.successCount >= 1);
  });
});
