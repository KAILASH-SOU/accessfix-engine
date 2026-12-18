/**
 * FixService orchestrating AltTextProvider drafting and the pure AccessFix engine.
 *
 * Extracts missing-alt images, requests draft descriptions from the injected
 * AltTextProvider (heuristic, cached-demo, or optional LLM), and feeds those hints
 * into the pure, deterministic engine pipeline.
 */

import { getPlainTextContent, parseHtmlDocument, type ParsedElement } from '@/engine/parse';
import { runEngine } from '@/engine/pipeline';
import { DEFAULT_RULES } from '@/engine/rules';
import type { Rule } from '@/engine/rules/rule';
import type { Report } from '@/engine/types';
import { HeuristicAltTextProvider } from '@/infra/heuristic-alt-text';
import { systemClock, type Clock } from '@/infra/rate-limiter';
import type { AltTextProvider, ImageAltRequest } from './alt-text-provider';

function findNearbyContext(el: ParsedElement): { nearbyText: string; linkHref?: string } {
  let linkHref: string | undefined;
  let cursor = el.parent;
  while (cursor) {
    if (cursor.tagName === 'a' && !linkHref) {
      linkHref = cursor.attrs.get('href');
    }
    if (cursor.tagName === 'figure' || cursor.tagName === 'section' || cursor.tagName === 'article' || cursor.tagName === 'div') {
      const text = getPlainTextContent(cursor);
      if (text) {
        return { nearbyText: text.slice(0, 120), linkHref };
      }
    }
    cursor = cursor.parent;
  }
  return { nearbyText: '', linkHref };
}

export class FixService {
  private readonly rules: Rule[];
  private readonly altTextProvider: AltTextProvider;
  private readonly clock: Clock;

  constructor(deps?: { rules?: Rule[]; altTextProvider?: AltTextProvider; clock?: Clock }) {
    this.rules = deps?.rules ?? DEFAULT_RULES;
    this.altTextProvider = deps?.altTextProvider ?? new HeuristicAltTextProvider();
    this.clock = deps?.clock ?? systemClock;
  }

  async analyzeAndFix(
    html: string,
    options?: { applySuggested?: boolean },
  ): Promise<Report> {
    const parsed = parseHtmlDocument(html);
    const missingAltImages: ImageAltRequest[] = [];

    for (const el of parsed.elements) {
      if (el.tagName === 'img' && el.hasRealTag && !el.attrs.has('alt')) {
        const { nearbyText, linkHref } = findNearbyContext(el);
        missingAltImages.push({
          nodePath: el.nodePath,
          src: el.attrs.get('src') ?? '',
          nearbyText,
          linkHref,
        });
      }
    }

    const altTextHints =
      missingAltImages.length > 0
        ? await this.altTextProvider.suggestAltTexts(missingAltImages)
        : [];

    return runEngine(html, {
      rules: this.rules,
      altTextHints,
      applySuggested: options?.applySuggested ?? true,
      now: () => this.clock.now(),
    });
  }
}
