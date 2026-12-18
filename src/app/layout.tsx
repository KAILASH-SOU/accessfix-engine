/**
 * Root application layout establishing accessible page landmarks, skip navigation,
 * global styling, and metadata.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'AccessFix — Verified Accessibility Patcher & Screen-Reader Preview',
  description:
    'Find common, machine-detectable accessibility barriers in HTML, generate minimal source patches, verify every fix automatically, and hear what a screen reader hears.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <header className="border-b border-slate-300 bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-md text-xl font-bold tracking-tight text-slate-900 no-underline hover:text-blue-800"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-sm font-extrabold text-white"
                >
                  AF
                </span>
                <span>AccessFix</span>
              </Link>
              <span className="hidden rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 sm:inline-block">
                Zero Storage · Privacy First
              </span>
            </div>

            <nav aria-label="Primary navigation" className="flex items-center gap-4 text-sm font-semibold">
              <Link
                href="/"
                className="rounded-md px-3 py-1.5 text-slate-800 hover:bg-slate-100 hover:text-blue-800"
              >
                Patcher
              </Link>
              <Link
                href="/benchmark"
                className="rounded-md px-3 py-1.5 text-slate-800 hover:bg-slate-100 hover:text-blue-800"
              >
                Benchmark
              </Link>
            </nav>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-slate-300 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-sm text-slate-700 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>
              <strong>Honest scope:</strong> AccessFix finds and fixes common, machine-detectable
              accessibility barriers in static HTML. Automated checks never replace manual testing
              with assistive technology.
            </p>
            <p className="shrink-0 font-medium text-slate-800">
              No database · Your HTML is never stored or logged.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
