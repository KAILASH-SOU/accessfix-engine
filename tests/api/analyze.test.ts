import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/analyze/route';
import type { Report } from '@/engine/types';

function makeRequest(body: unknown, ip = '10.0.0.1'): NextRequest {
  return new NextRequest('http://localhost:3000/api/analyze', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/analyze', () => {
  it('analyzes broken HTML, returns verified minimal fixes and screen-reader preview', async () => {
    const html =
      '<div><img src="/images/volunteers-planting-trees.jpg"><button></button><input type="email" placeholder="Email"></div>';

    const res = await POST(makeRequest({ html }, '10.0.0.10'));
    expect(res.status).toBe(200);

    const report = (await res.json()) as Report;
    expect(report.summary.violationsFound).toBe(3);
    expect(report.summary.fixesVerified).toBe(3);
    expect(report.summary.regressionsIntroduced).toBe(0);
    expect(report.summary.isIdempotent).toBe(true);
    expect(report.screenReader.before.some((i) => i.announcement === 'image, unlabeled')).toBe(true);
    expect(
      report.screenReader.after.some(
        (i) => i.announcement.includes('Volunteers planting tree saplings') && i.verified === true,
      ),
    ).toBe(true);
  });

  it('rejects empty html with 400 validation error', async () => {
    const res = await POST(makeRequest({ html: '' }, '10.0.0.11'));
    expect(res.status).toBe(400);
  });

  it('rejects oversized HTML payloads with 413', async () => {
    const huge = `<p>${'a'.repeat(210_000)}</p>`;
    const res = await POST(makeRequest({ html: huge }, '10.0.0.12'));
    expect(res.status).toBe(413);
  });

  it('sanitizes scripts and inline event handlers from preview HTML', async () => {
    const html =
      '<div><script>alert("xss")</script><img src="a.jpg" onerror="alert(1)"><a href="javascript:alert(2)">Go</a></div>';
    const res = await POST(makeRequest({ html }, '10.0.0.13'));
    expect(res.status).toBe(200);
    const report = (await res.json()) as Report;
    expect(report.sanitizedPreview.beforeHtml).not.toContain('<script');
    expect(report.sanitizedPreview.beforeHtml).not.toContain('onerror');
    expect(report.sanitizedPreview.beforeHtml).not.toContain('javascript:');
    expect(report.sanitizedPreview.afterHtml).not.toContain('<script');
    expect(report.sanitizedPreview.afterHtml).not.toContain('onerror');
  });
});
