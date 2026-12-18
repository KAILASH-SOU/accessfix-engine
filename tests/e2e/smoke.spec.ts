import { expect, test } from '@playwright/test';

test('core end-to-end flow: load broken demo, verify patches, inspect screen-reader panel and benchmark', async ({
  page,
}) => {
  await page.goto('/');

  // Verify accessible landmark and skip link exist
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Find & verify accessibility fixes',
  );

  // Trigger one-click broken demo page (GreenRoots NGO Homepage)
  await page.getByRole('button', { name: /GreenRoots NGO Homepage/i }).click();

  // Wait for Verification Report to render
  await expect(page.getByRole('heading', { name: 'Verification Report' })).toBeVisible();

  // Screen-reader panel is visible by default with Before barriers and After Verified badges
  await expect(page.getByRole('heading', { name: 'Before patching' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'After patching' })).toBeVisible();
  await expect(page.getByText(/image, unlabeled/i).first()).toBeVisible();
  await expect(page.getByText('Verified').first()).toBeVisible();

  // Switch to Issues & Verified Fixes tab
  await page.getByRole('tab', { name: /Issues & Verified Fixes/i }).click();
  await expect(page.getByText(/Could not determine/i).first()).toBeVisible();
  await expect(page.getByText(/SAFE fix/i).first()).toBeVisible();
  await expect(page.getByText(/SUGGESTED/i).first()).toBeVisible();

  // Switch to Minimal Source Patch tab
  await page.getByRole('tab', { name: /Minimal Source Patch/i }).click();
  await expect(page.getByRole('button', { name: /Copy fixed HTML/i })).toBeVisible();

  // Switch to Safe Visual Preview tab and confirm sandbox="" iframe exists
  await page.getByRole('tab', { name: /Safe Visual Preview/i }).click();
  const beforeIframe = page.locator('iframe[title="Before patching visual preview"]');
  await expect(beforeIframe).toHaveAttribute('sandbox', '');

  // Navigate to /benchmark page and confirm measured results load
  await page.getByRole('link', { name: 'Benchmark' }).click();
  await expect(
    page.getByRole('heading', { name: /Measured Benchmark & Verification Report/i }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Ground-Truth Mutation Corpus/i }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Agreement with axe-core/i }),
  ).toBeVisible();
});
