'use client';

/**
 * Minimal Source Patch (Diff) viewer with copy & download actions.
 *
 * Shows exact-offset line changes so users can verify unrelated lines stayed
 * byte-identical before pasting the fixed HTML back into their website.
 */

import { Copy, Check, Download } from 'lucide-react';
import { useState } from 'react';
import type { Patch } from '@/engine/types';

interface DiffPanelProps {
  patch: Patch;
}

export function DiffPanel({ patch }: DiffPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(patch.patchedHtml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([patch.patchedHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'accessfix-patched.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const diffLines = patch.unifiedDiff ? patch.unifiedDiff.split('\n') : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-700">
          Every fix is applied at exact <code className="font-mono text-xs">parse5</code> character
          offsets. <strong>{patch.changedLinesCount}</strong> line(s) changed; all other lines
          remain byte-identical.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Copied fixed HTML
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy fixed HTML
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download .html
          </button>
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {copied ? 'Patched HTML copied to clipboard.' : ''}
      </span>

      {diffLines.length === 0 ? (
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-700">
          No source edits were needed — your HTML is unchanged.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
          <pre className="m-0">
            {diffLines.map((line, index) => {
              let cls = 'text-slate-200';
              if (line.startsWith('+') && !line.startsWith('+++')) {
                cls = 'bg-emerald-950/90 text-emerald-200';
              } else if (line.startsWith('-') && !line.startsWith('---')) {
                cls = 'bg-red-950/90 text-red-200';
              } else if (line.startsWith('@@')) {
                cls = 'text-sky-300 font-semibold';
              }
              return (
                <div key={index} className={`px-2 py-0.5 ${cls}`}>
                  {line || ' '}
                </div>
              );
            })}
          </pre>
        </div>
      )}

      {patch.skippedEdits.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <h3 className="font-bold">Skipped conflicting edits ({patch.skippedEdits.length})</h3>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {patch.skippedEdits.map((skip) => (
              <li key={skip.fixId}>
                <code className="font-mono">{skip.fixId}</code>: {skip.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
