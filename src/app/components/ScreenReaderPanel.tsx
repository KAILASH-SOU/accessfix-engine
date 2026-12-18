'use client';

/**
 * "What a screen reader hears" Before/After comparison panel.
 *
 * Displays accessibility-tree announcements side by side so non-technical site
 * owners immediately see (and optionally hear via Web Speech API) how unlabeled
 * elements become clear, verified announcements after patching.
 */

import { CheckCircle2, AlertTriangle, Volume2, Square } from 'lucide-react';
import { useState } from 'react';
import type { ScreenReaderItem } from '@/engine/types';

interface ScreenReaderPanelProps {
  before: ScreenReaderItem[];
  after: ScreenReaderItem[];
}

export function ScreenReaderPanel({ before, after }: ScreenReaderPanelProps) {
  const [speakingSide, setSpeakingSide] = useState<'before' | 'after' | null>(null);

  const speakItems = (side: 'before' | 'after', items: ScreenReaderItem[]) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    if (speakingSide === side) {
      setSpeakingSide(null);
      return;
    }

    const text = items.map((item) => item.announcement).join('. ');
    if (!text) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.onend = () => setSpeakingSide(null);
    utterance.onerror = () => setSpeakingSide(null);
    setSpeakingSide(side);
    window.speechSynthesis.speak(utterance);
  };

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        Generated directly from the parsed HTML accessibility tree using our documented W3C
        Accessible Name algorithm. Notice how <strong>unlabeled</strong> elements become clear
        announcements backed by green <strong>Verified</strong> badges.
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* BEFORE */}
        <section
          aria-labelledby="sr-before-heading"
          className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 id="sr-before-heading" className="text-base font-bold text-slate-900">
                Before patching
              </h3>
              <p className="text-xs text-slate-600">
                {before.filter((i) => i.isBarrier).length} barrier(s) heard by screen readers
              </p>
            </div>
            {canSpeak && before.length > 0 && (
              <button
                type="button"
                onClick={() => speakItems('before', before)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                {speakingSide === 'before' ? (
                  <>
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop audio
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Listen (Before)
                  </>
                )}
              </button>
            )}
          </div>

          {before.length === 0 ? (
            <p className="text-sm text-slate-600">No screen-reader landmarks or controls detected.</p>
          ) : (
            <ol className="space-y-2">
              {before.map((item, idx) => (
                <li
                  key={`${item.nodePath}-${idx}`}
                  className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                    item.isBarrier
                      ? 'border-red-300 bg-red-50 text-red-950'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="font-mono text-xs leading-relaxed sm:text-sm">
                    &ldquo;{item.announcement}&rdquo;
                  </span>
                  {item.isBarrier && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-300 bg-white px-2 py-0.5 text-xs font-semibold text-red-800">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Barrier
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* AFTER */}
        <section
          aria-labelledby="sr-after-heading"
          className="rounded-xl border border-emerald-300 bg-white p-4 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 id="sr-after-heading" className="text-base font-bold text-slate-900">
                After patching
              </h3>
              <p className="text-xs text-emerald-800 font-medium">
                {after.filter((i) => i.verified).length} announcement(s) upgraded &amp; verified
              </p>
            </div>
            {canSpeak && after.length > 0 && (
              <button
                type="button"
                onClick={() => speakItems('after', after)}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                {speakingSide === 'after' ? (
                  <>
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop audio
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Listen (After)
                  </>
                )}
              </button>
            )}
          </div>

          {after.length === 0 ? (
            <p className="text-sm text-slate-600">No screen-reader landmarks or controls detected.</p>
          ) : (
            <ol className="space-y-2">
              {after.map((item, idx) => (
                <li
                  key={`${item.nodePath}-${idx}`}
                  className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                    item.verified
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                      : item.isBarrier
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="font-mono text-xs leading-relaxed sm:text-sm">
                    &ldquo;{item.announcement}&rdquo;
                  </span>
                  {item.verified ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400 bg-white px-2 py-0.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Verified
                    </span>
                  ) : item.isBarrier ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400 bg-white px-2 py-0.5 text-xs font-semibold text-amber-900">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Needs review
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
