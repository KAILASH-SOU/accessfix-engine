/**
 * Built-in realistic broken demo pages for one-click offline-safe demos.
 *
 * Designed around Priya's persona (NGO volunteer, college club, local shop) so
 * judges can test the full pipeline live in one click even with zero network.
 */

export interface SamplePage {
  id: string;
  label: string;
  audience: string;
  summary: string;
  html: string;
}

export const DEMO_SAMPLES: SamplePage[] = [
  {
    id: 'ngo-homepage',
    label: 'GreenRoots NGO Homepage',
    audience: 'Student volunteer (Priya)',
    summary:
      'Missing lang & title, unlabeled hero image, icon-only Donate button, placeholder-only email input, low-contrast caption, skipped H1 -> H4, positive tabindex.',
    html: `<!doctype html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; background: #ffffff; color: #1e293b; margin: 0; padding: 24px; }
      .hero { background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0; }
      .muted { color: #94a3b8; font-size: 14px; }
      .donate-btn { background: #15803d; color: #ffffff; border: 0; padding: 10px 16px; border-radius: 8px; cursor: pointer; }
      .card-img { width: 100%; max-width: 420px; height: 140px; object-fit: cover; border-radius: 8px; background: #dcfce7; display: block; margin-bottom: 12px; }
      .newsletter { margin-top: 20px; display: flex; gap: 8px; flex-wrap: wrap; }
      input { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; }
      .unresolvable-banner { background: linear-gradient(90deg, #e0f2fe, #dcfce7); color: #64748b; padding: 10px; border-radius: 8px; margin-top: 16px; }
    </style>
  </head>
  <body>
    <header>
      <img src="/images/ngo-logo.svg" width="40" height="40">
      <h1>GreenRoots Community Drive</h1>
    </header>
    <section class="hero">
      <img class="card-img" src="/images/volunteers-planting-trees.jpg">
      <h4>Weekend Tree Planting Camp</h4>
      <p class="muted">Join 120 neighborhood volunteers planting native saplings this Saturday at 7 AM.</p>
      <button class="donate-btn" tabindex="3" title="">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/></svg>
      </button>
      <a href="/impact-report">click here</a>
    </section>
    <form class="newsletter">
      <input type="email" name="volunteer_email" placeholder="Enter your email for updates">
      <button type="submit">Join newsletter</button>
    </form>
    <div class="unresolvable-banner">
      Gradient banner text (contrast intentionally unresolvable by static rules).
    </div>
  </body>
</html>`,
  },
  {
    id: 'club-event-form',
    label: 'College Club Workshop Form',
    audience: 'Campus student club',
    summary:
      'Unlabeled form fields relying on placeholders, unlabeled photo, skipped heading level, low-contrast inline text, and positive tabindex.',
    html: `<!doctype html>
<html lang="en">
  <head>
    <title>Campus Robotics Workshop</title>
    <style>
      body { font-family: system-ui, sans-serif; background: #ffffff; color: #0f172a; padding: 24px; }
      .form-box { max-width: 460px; padding: 20px; border: 1px solid #cbd5e1; border-radius: 10px; }
      .field { display: block; width: 100%; margin-bottom: 12px; padding: 8px; border: 1px solid #94a3b8; border-radius: 6px; }
      .primary { background: #1d4ed8; color: #ffffff; padding: 10px 16px; border: 0; border-radius: 6px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Robotics Build Night</h1>
      <h3>Reserve Your Kit</h3>
      <img src="/images/robotics-workshop.jpg" width="320" height="120">
      <p style="color: #a3a3a3; background-color: #ffffff;">Limited to 40 students. Bring a laptop and charger.</p>
      <form class="form-box">
        <input class="field" type="text" name="student_name" placeholder="Full name" tabindex="2">
        <select class="field" name="experience_level">
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
        </select>
        <textarea class="field" name="project_idea" placeholder="What do you want to build?"></textarea>
        <button class="primary" type="submit">Register</button>
      </form>
    </main>
  </body>
</html>`,
  },
  {
    id: 'local-shop-card',
    label: 'Local Bakery Promo Page',
    audience: 'Neighborhood shop owner',
    summary:
      'Missing h1, missing alt on product photo, low-contrast price note, icon-only search button, and vague link text.',
    html: `<!doctype html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; background: #fffbeb; color: #1c1917; padding: 24px; }
      .promo { background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e7e5e4; max-width: 480px; }
      .note { color: #b5aba3; }
    </style>
  </head>
  <body>
    <main class="promo">
      <h2>Sunday Morning Sourdough</h2>
      <img src="/images/fresh-sourdough-loaves.jpg" width="320" height="140">
      <p class="note">Fresh out of the oven at 8:00 AM. Pre-order closes Saturday night.</p>
      <div style="display:flex; gap:8px; align-items:center;">
        <input type="search" name="menu_search" placeholder="Search pastries">
        <button class="search-btn" tabindex="5"></button>
      </div>
      <p><a href="/menu">read more</a></p>
    </main>
  </body>
</html>`,
  },
];
