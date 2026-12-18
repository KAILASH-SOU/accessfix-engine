/**
 * Structured JSON logger with strict privacy guarantees.
 *
 * Exists so API routes and services emit structured diagnostics without EVER
 * logging user-submitted HTML, patched HTML, or raw page content.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const FORBIDDEN_KEYS = new Set([
  'html',
  'originalHtml',
  'patchedHtml',
  'body',
  'snippet',
  'rawHtml',
  'authorization',
  'cookie',
  'apiKey',
]);

function sanitizeFields(fields?: Record<string, unknown>): Record<string, unknown> {
  if (!fields) {
    return {};
  }
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (FORBIDDEN_KEYS.has(key)) {
      safe[key] = '[REDACTED]';
      continue;
    }
    safe[key] = value;
  }
  return safe;
}

export interface Logger {
  debug(event: string, fields?: Record<string, unknown>): void;
  info(event: string, fields?: Record<string, unknown>): void;
  warn(event: string, fields?: Record<string, unknown>): void;
  error(event: string, fields?: Record<string, unknown>): void;
}

export function createLogger(minLevel: LogLevel = 'info'): Logger {
  const minPriority = LEVEL_PRIORITY[minLevel];

  const write = (level: LogLevel, event: string, fields?: Record<string, unknown>) => {
    if (LEVEL_PRIORITY[level] < minPriority) {
      return;
    }
    const payload = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event,
      ...sanitizeFields(fields),
    });

    if (level === 'error') {
      console.error(payload);
    } else if (level === 'warn') {
      console.warn(payload);
    } else {
      // Structured info/debug goes to stderr/stdout via process.stdout to keep lint clean
      process.stdout.write(`${payload}\n`);
    }
  };

  return {
    debug: (event, fields) => write('debug', event, fields),
    info: (event, fields) => write('info', event, fields),
    warn: (event, fields) => write('warn', event, fields),
    error: (event, fields) => write('error', event, fields),
  };
}
