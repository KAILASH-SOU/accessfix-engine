/**
 * Health check endpoint for uptime probes, CI smoke checks, and Playwright webServer readiness.
 */

import { NextResponse } from 'next/server';
import { getConfig } from '@/infra/config';

const APP_VERSION = '1.0.0';

export async function GET() {
  const config = getConfig();
  return NextResponse.json(
    {
      status: 'ok',
      service: 'accessfix',
      version: APP_VERSION,
      demoMode: config.DEMO_MODE,
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
