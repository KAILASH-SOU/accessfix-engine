/**
 * Environment configuration loader and validator.
 *
 * Centralizes all runtime constants (limits, timeouts, feature flags) so no
 * module reads process.env directly or embeds magic numbers.
 */

import { z } from 'zod';

const BooleanFlagSchema = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((val) => val === 'true' || val === '1');

const EnvSchema = z.object({
  DEMO_MODE: BooleanFlagSchema.default('true'),
  MAX_HTML_BYTES: z.coerce.number().int().min(1024).max(2_000_000).default(204_800),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(1000).default(30),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  URL_FETCH_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(5_000),
  URL_FETCH_MAX_BYTES: z.coerce.number().int().min(1024).max(2_000_000).default(204_800),
  URL_FETCH_MAX_REDIRECTS: z.coerce.number().int().min(0).max(10).default(3),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type AppConfig = z.infer<typeof EnvSchema>;

let cachedConfig: AppConfig | null = null;

export function getConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env && cachedConfig) {
    return cachedConfig;
  }

  const parsed = EnvSchema.safeParse({
    DEMO_MODE: env.DEMO_MODE ?? 'true',
    MAX_HTML_BYTES: env.MAX_HTML_BYTES,
    RATE_LIMIT_MAX_REQUESTS: env.RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_MS: env.RATE_LIMIT_WINDOW_MS,
    URL_FETCH_TIMEOUT_MS: env.URL_FETCH_TIMEOUT_MS,
    URL_FETCH_MAX_BYTES: env.URL_FETCH_MAX_BYTES,
    URL_FETCH_MAX_REDIRECTS: env.URL_FETCH_MAX_REDIRECTS,
    LOG_LEVEL: env.LOG_LEVEL,
  });

  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }

  if (env === process.env) {
    cachedConfig = parsed.data;
  }

  return parsed.data;
}

export function resetConfigCache(): void {
  cachedConfig = null;
}
