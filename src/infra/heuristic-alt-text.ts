/**
 * Deterministic heuristic alt-text provider (zero network, zero API keys).
 *
 * Derives readable draft alt text from image filenames, surrounding caption/heading
 * text, or enclosing link context. Always labeled SUGGESTED for human review.
 */

import type { AltTextHint } from '@/engine/types';
import type { AltTextProvider, ImageAltRequest } from '@/services/alt-text-provider';

const GENERIC_FILENAMES = new Set([
  'img',
  'image',
  'photo',
  'pic',
  'picture',
  'dsc',
  'screenshot',
  'untitled',
  'banner',
  'hero',
  'icon',
  'logo',
]);

function humanizeFilename(src: string): string {
  if (!src || src.startsWith('data:')) {
    return '';
  }
  const clean = src.split('?')[0]?.split('#')[0] ?? '';
  const file = clean.split('/').pop() ?? '';
  const stem = file.replace(/\.[a-z0-9]+$/i, '');
  const words = stem
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\d{3,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (words.length < 2) {
    return '';
  }
  const lower = words.toLowerCase();
  if (GENERIC_FILENAMES.has(lower)) {
    return '';
  }
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function deriveFromContext(req: ImageAltRequest): string {
  const fromFile = humanizeFilename(req.src);
  if (fromFile) {
    return fromFile;
  }

  const nearby = req.nearbyText.replace(/\s+/g, ' ').trim();
  if (nearby.length >= 4 && nearby.length <= 80) {
    return `Illustration for ${nearby}`;
  }

  if (req.linkHref && req.linkHref !== '#') {
    const clean = req.linkHref.split('?')[0]?.split('#')[0] ?? '';
    const slug = clean.split('/').filter(Boolean).pop() ?? '';
    const words = slug
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (words.length >= 2) {
      return `Link to ${words}`;
    }
  }

  return 'Describe this image';
}

export class HeuristicAltTextProvider implements AltTextProvider {
  readonly name = 'heuristic' as const;

  async suggestAltTexts(images: ImageAltRequest[]): Promise<AltTextHint[]> {
    return images.map((img) => ({
      nodePath: img.nodePath,
      suggestedAlt: deriveFromContext(img),
      provider: 'heuristic',
    }));
  }
}
