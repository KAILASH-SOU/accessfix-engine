/**
 * Offline-safe cached alt-text provider used when DEMO_MODE=true.
 *
 * Returns curated, natural descriptions for known demo sample image assets and
 * delegates any unknown user image to the HeuristicAltTextProvider so the demo
 * works identically with or without network access or LLM keys.
 */

import type { AltTextHint } from '@/engine/types';
import type { AltTextProvider, ImageAltRequest } from '@/services/alt-text-provider';
import { HeuristicAltTextProvider } from './heuristic-alt-text';

const DEMO_ALT_CACHE: Record<string, string> = {
  '/images/volunteers-planting-trees.jpg': 'Volunteers planting tree saplings in a community park',
  '/images/clean-water-pump.jpg': 'Community members testing a solar-powered clean water pump',
  '/images/robotics-workshop.jpg': 'Students collaborating around a table at the robotics workshop',
  '/images/fresh-sourdough-loaves.jpg': 'Warm freshly baked sourdough bread loaves on a wooden counter',
  '/images/ngo-logo.svg': 'GreenRoots Community Foundation logo',
};

export class CachedDemoAltTextProvider implements AltTextProvider {
  readonly name = 'cached-demo' as const;
  private readonly fallback: AltTextProvider;

  constructor(fallback: AltTextProvider = new HeuristicAltTextProvider()) {
    this.fallback = fallback;
  }

  async suggestAltTexts(images: ImageAltRequest[]): Promise<AltTextHint[]> {
    const results: AltTextHint[] = [];
    const misses: ImageAltRequest[] = [];

    for (const img of images) {
      const cached = DEMO_ALT_CACHE[img.src.trim()];
      if (cached) {
        results.push({
          nodePath: img.nodePath,
          suggestedAlt: cached,
          provider: 'cached-demo',
        });
      } else {
        misses.push(img);
      }
    }

    if (misses.length > 0) {
      const fallbackHints = await this.fallback.suggestAltTexts(misses);
      results.push(...fallbackHints);
    }

    return results;
  }
}
