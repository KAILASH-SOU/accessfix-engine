'use client';

/**
 * Interactive AccessFix workspace connecting HTML input, built-in demo samples,
 * /api/analyze, accessible result tabs, and live screen-reader status announcements.
 */

import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  FileCode2,
  Volume2,
  Eye,
  ListChecks,
  Globe,
} from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import type { Report } from '@/engine/types';
import type { SamplePage } from '@/infra/samples';
import { DiffPanel } from './DiffPanel';
import { SafePreview } from './SafePreview';
import { ScreenReaderPanel } from './ScreenReaderPanel';
import { ViolationsList } from './ViolationsList';

interface WorkspaceProps {
  samples: SamplePage[];
}

type TabId = 'screen-reader' | 'issues' | 'diff' | 'preview';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'screen-reader', label: 'What a screen reader hears' },
  { id: 'issues', label: 'Issues & Verified Fixes' },
  { id: 'diff', label: 'Minimal Source Patch' },
  { id: 'preview', label: 'Safe Visual Preview' },
];

export function Workspace({ samples }: WorkspaceProps) {
  const [html, setHtml] = useState<string>(samples[0]?.html ?? '');
  const [urlInput, setUrlInput] = useState<string>('');
  const [fetchingUrl, setFetchingUrl] = useState<boolean>(false);
  const [applySuggested, setApplySuggested] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('screen-reader');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const byteSize = new TextEncoder().encode(html).length;
  const kbSize = (byteSize / 1024).toFixed(1);

  const runAnalysis = async (sourceHtml: string = html) => {
    if (!sourceHtml.trim()) {
      setError('Please paste some HTML or choose a sample page first.');
      setStatusMessage('Error: HTML input is empty.');
      return;
    }

    setLoading(true);
    setError(null);
    setStatusMessage('Analyzing HTML and verifying patches...');

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: sourceHtml, applySuggested }),
      });

      const data = (await response.json()) as Report & { error?: string };
      if (!response.ok) {
        const msg = data.error ?? 'Could not analyze this HTML.';
        setError(msg);
        setStatusMessage(`Analysis failed: ${msg}`);
        return;
      }

      setReport(data);
      setStatusMessage(
        `Analysis complete: found ${data.summary.violationsFound} barrier(s), verified ${data.summary.fixesVerified} fix(es), with ${data.summary.regressionsIntroduced} regressions.`,
      );
    } catch {
      const msg = 'Network error while reaching the analyzer. Please try again.';
      setError(msg);
      setStatusMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const loadSample = (sample: SamplePage) => {
    setHtml(sample.html);
    setError(null);
    void runAnalysis(sample.html);
  };

  const fetchFromUrl = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Enter a public http:// or https:// URL to fetch.');
      return;
    }
    setFetchingUrl(true);
    setError(null);
    setStatusMessage('Fetching public page through SSRF-safe proxy...');
    try {
      const response = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await response.json()) as { html?: string; error?: string };
      if (!response.ok || !data.html) {
        const msg = data.error ?? 'Could not fetch that URL.';
        setError(msg);
        setStatusMessage(`URL fetch failed: ${msg}`);
        return;
      }
      setHtml(data.html);
      await runAnalysis(data.html);
    } catch {
      const msg = 'Network error while fetching the URL.';
      setError(msg);
      setStatusMessage(msg);
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (currentIndex + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      const nextEl = document.getElementById(`tab-${nextTab.id}`);
      nextEl?.focus();
    }
  };

  return (
    <div className="space-y-8">
      {/* Live region announcing analysis status to screen readers */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {/* Hero intro */}
      <section aria-labelledby="workspace-heading" className="space-y-3">
        <h1
          id="workspace-heading"
          className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        >
          Find &amp; verify accessibility fixes for your HTML — without the jargon
        </h1>
        <p className="max-w-3xl text-base text-slate-700">
          Paste any web page&apos;s HTML below. AccessFix finds common, machine-detectable barriers,
          generates minimal exact-offset patches, re-parses to <strong>verify every fix</strong>,
          and shows what a screen reader hears before and after.
        </p>
      </section>

      {/* One-click demo sample selector */}
      <section aria-labelledby="samples-heading" className="space-y-2">
        <h2 id="samples-heading" className="text-sm font-bold uppercase tracking-wide text-slate-700">
          Try a broken demo page in one click
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => loadSample(sample)}
              disabled={loading}
              className="flex flex-col items-start rounded-xl border border-slate-300 bg-white p-3.5 text-left transition hover:border-blue-600 hover:bg-blue-50/40 disabled:opacity-60"
            >
              <span className="text-sm font-bold text-slate-900">{sample.label}</span>
              <span className="mt-0.5 text-xs font-medium text-blue-800">{sample.audience}</span>
              <span className="mt-1.5 text-xs text-slate-600">{sample.summary}</span>
            </button>
          ))}
        </div>
      </section>

      {/* HTML input card */}
      <section
        aria-labelledby="editor-heading"
        className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="html-input" id="editor-heading" className="text-base font-bold text-slate-900">
            Page HTML
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-600">
              {kbSize} KB / 200 KB max · Processed in memory, never stored
            </span>
            {html.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHtml('');
                  setReport(null);
                  setError(null);
                  setStatusMessage('Editor cleared.');
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Optional SSRF-safe public URL loader */}
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="url-input" className="block text-xs font-bold text-slate-800">
              Or fetch HTML from a public URL (SSRF-guarded, http/https only)
            </label>
            <input
              id="url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.org"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={() => void fetchFromUrl()}
            disabled={fetchingUrl || loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
          >
            {fetchingUrl ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Fetching...
              </>
            ) : (
              <>
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Fetch &amp; Analyze
              </>
            )}
          </button>
        </div>

        <textarea
          id="html-input"
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          rows={11}
          spellCheck={false}
          aria-describedby="html-input-help"
          className="w-full rounded-xl border border-slate-400 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-blue-700 focus:bg-white sm:text-sm"
          placeholder="<!doctype html>&#10;<html>&#10;  <body>&#10;    <img src=&quot;photo.jpg&quot;>&#10;  </body>&#10;</html>"
        />

        <p id="html-input-help" className="mt-2 text-xs text-slate-600">
          Tip: Paste a full HTML page or a single component snippet. Static inline and{' '}
          <code className="font-mono">&lt;style&gt;</code> CSS rules are analyzed automatically.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={applySuggested}
              onChange={(e) => setApplySuggested(e.target.checked)}
              className="h-4 w-4 rounded border-slate-400 text-blue-700"
            />
            Apply SUGGESTED draft fixes (alt text &amp; control labels — review before publishing)
          </label>

          <button
            type="button"
            onClick={() => void runAnalysis()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Analyzing &amp; Verifying...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Analyze &amp; Fix HTML
              </>
            )}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Ready / Empty guidance state before first run */}
      {!report && !loading && (
        <section
          aria-labelledby="how-it-works-heading"
          className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 sm:p-6"
        >
          <h2 id="how-it-works-heading" className="text-base font-bold text-slate-900">
            What happens when you click &ldquo;Analyze &amp; Fix HTML&rdquo;
          </h2>
          <ol className="mt-3 grid grid-cols-1 gap-3 text-sm text-slate-700 md:grid-cols-3">
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <strong className="block text-slate-900">1. Exact static inspection</strong>
              Parses your HTML with <code className="font-mono text-xs">parse5</code> and computes
              accessible names, contrast ratios, heading order, and keyboard focusability.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <strong className="block text-slate-900">2. Minimal verified patch</strong>
              Generates character-offset edits leaving every unrelated line byte-identical, then
              re-parses to confirm zero regressions.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <strong className="block text-slate-900">3. Screen reader preview</strong>
              Shows side-by-side what a blind or low-vision visitor hears before and after patching,
              with clear SAFE vs. SUGGESTED review labels.
            </li>
          </ol>
        </section>
      )}

      {/* Results section */}
      {report && (
        <section aria-labelledby="results-heading" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-xl font-extrabold text-slate-900">
              Verification Report
            </h2>
            <span className="text-xs font-semibold text-slate-600">
              Completed in {report.summary.durationMs} ms · Idempotent:{' '}
              {report.summary.isIdempotent ? 'Yes' : 'No'}
            </span>
          </div>

          {/* Summary KPI cards */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-300 bg-white p-3.5">
              <dt className="text-xs font-semibold text-slate-600">Barriers found</dt>
              <dd className="mt-1 text-2xl font-extrabold text-slate-900">
                {report.summary.violationsFound}
              </dd>
            </div>
            <div className="rounded-xl border border-emerald-400 bg-emerald-50 p-3.5">
              <dt className="text-xs font-semibold text-emerald-900">Fixes verified</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-emerald-900">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                {report.summary.fixesVerified}
              </dd>
            </div>
            <div className="rounded-xl border border-blue-300 bg-blue-50 p-3.5">
              <dt className="text-xs font-semibold text-blue-900">SAFE fixes</dt>
              <dd className="mt-1 text-2xl font-extrabold text-blue-950">
                {report.summary.safeFixesCount}
              </dd>
            </div>
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5">
              <dt className="text-xs font-semibold text-amber-950">SUGGESTED (review)</dt>
              <dd className="mt-1 text-2xl font-extrabold text-amber-950">
                {report.summary.suggestedFixesCount}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-3.5">
              <dt className="text-xs font-semibold text-slate-600">Could not determine</dt>
              <dd className="mt-1 text-2xl font-extrabold text-slate-900">
                {report.summary.unresolvableCount}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-3.5">
              <dt className="text-xs font-semibold text-slate-600">Regressions</dt>
              <dd
                className={`mt-1 text-2xl font-extrabold ${
                  report.summary.regressionsIntroduced === 0 ? 'text-emerald-800' : 'text-red-800'
                }`}
              >
                {report.summary.regressionsIntroduced}
              </dd>
            </div>
          </dl>

          {/* Accessible tab bar */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs sm:p-6">
            <div
              role="tablist"
              aria-label="Report views"
              className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
            >
              {TABS.map((tab, index) => {
                const selected = activeTab === tab.id;
                const Icon =
                  tab.id === 'screen-reader'
                    ? Volume2
                    : tab.id === 'issues'
                      ? ListChecks
                      : tab.id === 'diff'
                        ? FileCode2
                        : Eye;

                return (
                  <button
                    key={tab.id}
                    id={`tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold transition ${
                      selected
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              tabIndex={0}
            >
              {activeTab === 'screen-reader' && (
                <ScreenReaderPanel
                  before={report.screenReader.before}
                  after={report.screenReader.after}
                />
              )}
              {activeTab === 'issues' && (
                <ViolationsList violations={report.violations} fixes={report.fixes} />
              )}
              {activeTab === 'diff' && <DiffPanel patch={report.patch} />}
              {activeTab === 'preview' && (
                <SafePreview
                  beforeHtml={report.sanitizedPreview.beforeHtml}
                  afterHtml={report.sanitizedPreview.afterHtml}
                />
              )}
            </div>
          </div>

          {/* Honest scope disclaimer */}
          <p className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-700">
            <strong>Honest note:</strong> {report.disclaimer}
          </p>
        </section>
      )}
    </div>
  );
}
