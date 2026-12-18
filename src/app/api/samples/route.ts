/**
 * GET /api/samples — Returns built-in broken demo HTML pages for one-click demos.
 */

import { NextResponse } from 'next/server';
import { DEMO_SAMPLES } from '@/infra/samples';

export async function GET() {
  return NextResponse.json({ samples: DEMO_SAMPLES }, { status: 200 });
}
