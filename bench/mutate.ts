/**
 * Programmatic ground-truth defect injector for the AccessFix mutation benchmark.
 *
 * Takes clean, accessible HTML pages and injects exact, known defects for each
 * rule so recall, verification rate, regression count, and idempotency can be
 * measured honestly against known ground truth.
 */

import type { RuleId } from '../src/engine/types';

export interface MutationSpec {
  ruleId: RuleId;
  description: string;
  apply(html: string): { mutatedHtml: string; injectedCount: number };
}

export const MUTATORS: MutationSpec[] = [
  {
    ruleId: 'img-alt',
    description: 'Strip alt attribute from <img> elements',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<img([^>]*?)\s+alt="[^"]*"([^>]*)>/gi, (_m, a, b) => {
        count += 1;
        return `<img${a}${b}>`;
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'control-name',
    description: 'Remove <label> elements so form inputs have no accessible name',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<label\b[^>]*>[\s\S]*?<\/label>\s*/gi, () => {
        count += 1;
        return '';
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'color-contrast',
    description: 'Lower paragraph text color to low-contrast #a3a3a3 on light background',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(
        /<p(\s+class="[^"]*")>/i,
        (_m, cls) => {
          count += 1;
          return `<p${cls} style="color: #a3a3a3; background-color: #ffffff;">`;
        },
      );
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'heading-order',
    description: 'Change <h2>...</h2> to <h4>...</h4> to inject a skipped heading level',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<h2>([\s\S]*?)<\/h2>/i, (_m, inner) => {
        count += 1;
        return `<h4>${inner}</h4>`;
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'html-lang',
    description: 'Remove lang attribute from <html>',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<html\s+lang="[^"]*"/i, () => {
        count += 1;
        return '<html';
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'document-title',
    description: 'Remove <title> element from <head>',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<title>[\s\S]*?<\/title>\s*/i, () => {
        count += 1;
        return '';
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'positive-tabindex',
    description: 'Inject tabindex="3" on submit button',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/<button\s+type="submit"/i, () => {
        count += 1;
        return '<button type="submit" tabindex="3"';
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'landmark-main',
    description: 'Replace <main>...</main> with generic <div>...</div>',
    apply(html) {
      let count = 0;
      const hasMain = /<main>/i.test(html) && /<\/main>/i.test(html);
      if (!hasMain) return { mutatedHtml: html, injectedCount: 0 };
      count = 1;
      const mutatedHtml = html.replace(/<main>/i, '<div>').replace(/<\/main>/i, '</div>');
      return { mutatedHtml, injectedCount: count };
    },
  },
  {
    ruleId: 'generic-link-text',
    description: 'Replace descriptive link text with "click here"',
    apply(html) {
      let count = 0;
      const mutatedHtml = html.replace(/(<a\s+href="[^"]*">)([^<]+)(<\/a>)/i, (_m, open, _txt, close) => {
        count += 1;
        return `${open}click here${close}`;
      });
      return { mutatedHtml, injectedCount: count };
    },
  },
];

export interface CombinedMutationResult {
  mutatedHtml: string;
  injectedByRule: Partial<Record<RuleId, number>>;
}

export function applyAllMutations(html: string): CombinedMutationResult {
  let current = html;
  const injectedByRule: Partial<Record<RuleId, number>> = {};

  for (const mutator of MUTATORS) {
    const res = mutator.apply(current);
    current = res.mutatedHtml;
    if (res.injectedCount > 0) {
      injectedByRule[mutator.ruleId] = res.injectedCount;
    }
  }

  return { mutatedHtml: current, injectedByRule };
}
