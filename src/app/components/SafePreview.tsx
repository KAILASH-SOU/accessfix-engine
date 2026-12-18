'use client';

/**
 * Sandboxed Before/After visual preview for untrusted user HTML.
 *
 * Security defense-in-depth: renders ONLY pre-sanitized HTML (scripts, iframes,
 * inline on* handlers, and javascript: URLs stripped) inside an <iframe sandbox="">
 * with NO allow-scripts and NO allow-same-origin permissions.
 */

import { Shield } from 'lucide-react';

interface SafePreviewProps {
  beforeHtml: string;
  afterHtml: string;
}

export function SafePreview({ beforeHtml, afterHtml }: SafePreviewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800">
        <Shield className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
        <span>
          Sandboxed preview: rendered inside{' '}
          <code className="font-mono">&lt;iframe sandbox=&quot;&quot;&gt;</code> with scripts and
          inline event handlers stripped.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="preview-before-heading" className="space-y-2">
          <h3 id="preview-before-heading" className="text-sm font-bold text-slate-900">
            Before (Original HTML)
          </h3>
          <iframe
            title="Before patching visual preview"
            sandbox=""
            srcDoc={beforeHtml}
            className="h-96 w-full rounded-xl border border-slate-300 bg-white"
          />
        </section>

        <section aria-labelledby="preview-after-heading" className="space-y-2">
          <h3 id="preview-after-heading" className="text-sm font-bold text-emerald-900">
            After (Patched HTML)
          </h3>
          <iframe
            title="After patching visual preview"
            sandbox=""
            srcDoc={afterHtml}
            className="h-96 w-full rounded-xl border border-emerald-400 bg-white"
          />
        </section>
      </div>
    </div>
  );
}
