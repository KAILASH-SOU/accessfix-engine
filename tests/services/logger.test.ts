import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/infra/logger';

describe('Structured JSON logger privacy redaction', () => {
  it('never logs raw HTML or secret fields even if accidentally passed', () => {
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = createLogger('info');

    logger.info('test.event', {
      html: '<html><body>SECRET_USER_DATA</body></html>',
      patchedHtml: '<html lang="en">SECRET_PATCHED</html>',
      apiKey: 'sk-secret-key',
      violationsFound: 3,
    });

    expect(spy).toHaveBeenCalledOnce();
    const written = String(spy.mock.calls[0]?.[0] ?? '');
    expect(written).not.toContain('SECRET_USER_DATA');
    expect(written).not.toContain('SECRET_PATCHED');
    expect(written).not.toContain('sk-secret-key');
    expect(written).toContain('[REDACTED]');
    expect(written).toContain('"violationsFound":3');

    spy.mockRestore();
  });
});
