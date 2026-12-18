'use client';

/**
 * Plain-language Violations & Fixes list.
 *
 * Explains every detected barrier without WCAG jargon, pairs each with its
 * confidence badge (SAFE vs SUGGESTED — review before publishing) and honest
 * verification badge (VERIFIED / UNVERIFIED / COULD NOT DETERMINE).
 */

import { CheckCircle2, AlertTriangle, HelpCircle, ShieldCheck, Eye } from 'lucide-react';
import type { Fix, Violation } from '@/engine/types';

interface ViolationsListProps {
  violations: Violation[];
  fixes: Fix[];
}

export function ViolationsList({ violations, fixes }: ViolationsListProps) {
  const fixByViolationId = new Map<string, Fix>();
  for (const fix of fixes) {
    fixByViolationId.set(fix.violationId, fix);
  }

  if (violations.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-700" aria-hidden="true" />
        <h3 className="text-lg font-bold text-emerald-950">
          No machine-detectable barriers found
        </h3>
        <p className="mt-1 text-sm text-emerald-900">
          All enabled static rules passed on this HTML. Remember to still check keyboard flow and
          screen reader phrasing manually.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {violations.map((v) => {
        const fix = fixByViolationId.get(v.id);
        const isUnresolvable = v.status === 'unresolvable';

        return (
          <li
            key={v.id}
            className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                    {v.ruleId}
                  </span>
                  {v.location && (
                    <span className="text-xs font-medium text-slate-600">
                      Line {v.location.startLine}, Col {v.location.startCol}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900">{v.title}</h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isUnresolvable ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-400 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Could not determine
                  </span>
                ) : fix ? (
                  <>
                    {fix.confidence === 'SAFE' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        SAFE fix
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        SUGGESTED · Review before publishing
                      </span>
                    )}

                    {fix.verificationStatus === 'VERIFIED' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-900">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {fix.verificationStatus === 'SKIPPED_CONFLICT'
                          ? 'Skipped (Conflict)'
                          : 'Unverified'}
                      </span>
                    )}
                  </>
                ) : null}
              </div>
            </div>

            <p className="mt-2 text-sm text-slate-700">{v.explanation}</p>

            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900">
              <code>{v.snippet}</code>
            </div>

            {fix && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-slate-900">Patch: {fix.description}</p>
                <p className="mt-1 text-xs text-slate-700">{fix.rationale}</p>

                {fix.metadata?.beforeColor && fix.metadata?.afterColor && (
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-800">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block h-4 w-4 rounded border border-slate-400"
                        style={{ backgroundColor: fix.metadata.beforeColor }}
                      />
                      Before: {fix.metadata.beforeColor} ({fix.metadata.beforeRatio?.toFixed(2)}:1)
                    </span>
                    <span aria-hidden="true">→</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block h-4 w-4 rounded border border-slate-400"
                        style={{ backgroundColor: fix.metadata.afterColor }}
                      />
                      After: {fix.metadata.afterColor} ({fix.metadata.afterRatio?.toFixed(2)}:1)
                    </span>
                  </div>
                )}

                {fix.verificationNote && (
                  <p className="mt-1.5 text-xs font-medium text-slate-600">
                    Verification: {fix.verificationNote}
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
