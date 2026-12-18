/**
 * AltTextProvider interface (Dependency Inversion Principle).
 *
 * Keeps image alt-text drafting pluggable across deterministic heuristics,
 * offline DEMO_MODE cached drafts, or an optional LLM adapter while ensuring
 * engine correctness never depends on an external model.
 */

import type { AltTextHint } from '@/engine/types';

export interface ImageAltRequest {
  nodePath: string;
  src: string;
  nearbyText: string;
  linkHref?: string;
}

export interface AltTextProvider {
  readonly name: 'heuristic' | 'cached-demo' | 'llm';
  suggestAltTexts(images: ImageAltRequest[]): Promise<AltTextHint[]>;
}
