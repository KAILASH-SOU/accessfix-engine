import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/health/route';

describe('GET /api/health', () => {
  it('returns status ok with version and demoMode flag', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status: string;
      service: string;
      version: string;
      demoMode: boolean;
      timestamp: string;
    };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('accessfix');
    expect(body.version).toBe('1.0.0');
    expect(typeof body.demoMode).toBe('boolean');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });
});
