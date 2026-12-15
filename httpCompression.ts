import zlib from 'node:zlib';
import type express from 'express';

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(?:text\/|application\/(?:javascript|x-javascript|ecmascript|json|xml|manifest\+json|wasm)|image\/svg\+xml)/i;

const COMPRESSION_MIN_BYTES = 1024;

function appendVaryHeader(res: express.Response, value: string): void {
  const existing = res.getHeader('Vary');
  if (!existing) {
    res.setHeader('Vary', value);
    return;
  }
  const current = Array.isArray(existing) ? existing.join(', ') : String(existing);
  const parts = current
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.some((p) => p.toLowerCase() === value.toLowerCase())) {
    parts.push(value);
    res.setHeader('Vary', parts.join(', '));
  }
}

export function isCompressibleContentType(
  contentTypeHeader: string | string[] | number | undefined
): boolean {
  if (!contentTypeHeader) return false;
  const raw = Array.isArray(contentTypeHeader) ? contentTypeHeader[0] : String(contentTypeHeader);
  const mime = raw.split(';')[0].trim().toLowerCase();
  if (!mime || mime === 'text/event-stream') return false;
  return COMPRESSIBLE_CONTENT_TYPE_RE.test(mime);
}

export function createResponseCompressionMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    if (req.method === 'HEAD') {
      return next();
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
    if (!/\bgzip\b/.test(acceptEncoding)) {
      return next();
    }

    appendVaryHeader(res, 'Accept-Encoding');

    let decided = false;
    let compressing = false;
    let ended = false;
    let gzipStream: zlib.Gzip | null = null;
    let savedWriteHead: { statusCode: number; reasonPhrase?: string } | null = null;
    const pendingChunks: Buffer[] = [];
    let pendingBytes = 0;

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origWriteHead = res.writeHead.bind(res);

    const normalizeBuffer = (chunk: unknown, encoding?: BufferEncoding): Buffer | null => {
      if (chunk === undefined || chunk === null) return null;
      if (Buffer.isBuffer(chunk)) return chunk;
      if (chunk instanceof Uint8Array) return Buffer.from(chunk);
      if (typeof chunk === 'string') return Buffer.from(chunk, encoding || 'utf8');
      return Buffer.from(String(chunk), encoding || 'utf8');
    };

    const shouldCompress = (): boolean => {
      if (res.statusCode === 204 || res.statusCode === 304) return false;
      if (res.getHeader('Content-Encoding')) return false;
      const cacheControl = String(res.getHeader('Cache-Control') || '');
      if (/\bno-transform\b/i.test(cacheControl)) return false;
      return isCompressibleContentType(res.getHeader('Content-Type'));
    };

    const flushSavedWriteHead = () => {
      if (!savedWriteHead || res.headersSent) return;
      const { statusCode, reasonPhrase } = savedWriteHead;
      savedWriteHead = null;
      if (reasonPhrase) {
        origWriteHead(statusCode, reasonPhrase);
      } else {
        origWriteHead(statusCode);
      }
    };

    const startGzip = () => {
      decided = true;
      compressing = true;
      if (!res.headersSent) {
        res.removeHeader('Content-Length');
        res.setHeader('Content-Encoding', 'gzip');
        const etag = res.getHeader('ETag');
        if (typeof etag === 'string' && !etag.startsWith('W/')) {
          res.setHeader('ETag', `W/${etag}`);
        }
      }
      flushSavedWriteHead();
      gzipStream = zlib.createGzip({ level: 6 });
      gzipStream.on('data', (compressed: Buffer) => {
        if (!res.writableEnded) {
          origWrite(compressed);
        }
      });
      gzipStream.on('end', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      gzipStream.on('error', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      for (const buffered of pendingChunks) {
        gzipStream.write(buffered);
      }
      pendingChunks.length = 0;
      pendingBytes = 0;
    };

    const flushPlain = () => {
      decided = true;
      compressing = false;
      flushSavedWriteHead();
      for (const buffered of pendingChunks) {
        if (!res.writableEnded) {
          origWrite(buffered);
        }
      }
      pendingChunks.length = 0;
      pendingBytes = 0;
    };

    res.on('close', () => {
      if (gzipStream && !gzipStream.destroyed) {
        gzipStream.destroy();
      }
    });

    res.writeHead = function patchedWriteHead(
      statusCode: number,
      reasonOrHeaders?: unknown,
      maybeHeaders?: unknown
    ): express.Response {
      const headersObj =
        typeof reasonOrHeaders === 'object' && reasonOrHeaders !== null
          ? (reasonOrHeaders as Record<string, string | string[]>)
          : typeof maybeHeaders === 'object' && maybeHeaders !== null
          ? (maybeHeaders as Record<string, string | string[]>)
          : null;

      if (headersObj && !res.headersSent) {
        for (const [k, v] of Object.entries(headersObj)) {
          res.setHeader(k, v);
        }
      }
      res.statusCode = statusCode;

      if (decided) {
        if (!res.headersSent) {
          origWriteHead(statusCode, typeof reasonOrHeaders === 'string' ? reasonOrHeaders : undefined);
        }
        return res;
      }

      savedWriteHead = {
        statusCode,
        reasonPhrase: typeof reasonOrHeaders === 'string' ? reasonOrHeaders : undefined,
      };
      return res;
    } as typeof res.writeHead;

    res.write = function patchedWrite(
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ): boolean {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;

      if (ended) {
        callback?.(null);
        return false;
      }

      const buf = normalizeBuffer(chunk, encoding);
      if (!buf || buf.length === 0) {
        callback?.(null);
        return true;
      }

      if (!decided) {
        if (!shouldCompress()) {
          flushPlain();
          return origWrite(buf, callback as never);
        }
        pendingChunks.push(buf);
        pendingBytes += buf.length;
        if (pendingBytes >= COMPRESSION_MIN_BYTES) {
          startGzip();
        }
        callback?.(null);
        return true;
      }

      if (compressing && gzipStream) {
        return gzipStream.write(buf, callback as never);
      }
      return origWrite(buf, callback as never);
    } as typeof res.write;

    res.end = function patchedEnd(
      chunk?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ): express.Response {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;

      if (ended) {
        callback?.();
        return res;
      }
      ended = true;

      const buf = normalizeBuffer(chunk, encoding);
      if (buf && buf.length > 0 && !decided) {
        pendingChunks.push(buf);
        pendingBytes += buf.length;
      }

      if (!decided) {
        if (pendingBytes >= COMPRESSION_MIN_BYTES && shouldCompress()) {
          startGzip();
          if (callback) {
            res.once('finish', callback);
          }
          gzipStream!.end();
          return res;
        }
        flushPlain();
        return origEnd(callback as never);
      }

      if (compressing && gzipStream) {
        if (callback) {
          res.once('finish', callback);
        }
        if (buf && buf.length > 0) {
          gzipStream.end(buf);
        } else {
          gzipStream.end();
        }
        return res;
      }

      return origEnd(buf as never, callback as never);
    } as typeof res.end;

    return next();
  };
}
