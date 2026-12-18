/**
 * Main AccessFix landing page (initial Phase 2 shell; upgraded to full interactive workspace in Phase 3).
 */

export default function HomePage() {
  return (
    <section aria-labelledby="hero-heading" className="space-y-4">
      <h1 id="hero-heading" className="text-3xl font-bold tracking-tight text-slate-900">
        AccessFix — Minimal, Verified Accessibility Fixes
      </h1>
      <p className="max-w-3xl text-base text-slate-700">
        Paste your page&apos;s HTML to detect common, machine-detectable accessibility barriers,
        generate exact-offset source patches, verify every fix automatically, and preview what a
        screen reader hears before and after.
      </p>
    </section>
  );
}
