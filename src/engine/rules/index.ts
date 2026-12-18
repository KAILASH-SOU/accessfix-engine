/**
 * Rule registry exporting MUST and SHOULD accessibility rules.
 *
 * Adding a new rule is an Open/Closed operation: create a file implementing Rule
 * and register it here without editing pipeline, patcher, or verifier logic.
 */

import { colorContrastRule } from './color-contrast';
import { controlNameRule } from './control-name';
import { documentTitleRule } from './document-title';
import { genericLinkTextRule } from './generic-link-text';
import { headingOrderRule } from './heading-order';
import { htmlLangRule } from './html-lang';
import { imgAltRule } from './img-alt';
import { landmarkMainRule } from './landmark-main';
import { positiveTabindexRule } from './positive-tabindex';
import type { Rule } from './rule';

export const MUST_RULES: Rule[] = [
  imgAltRule,
  controlNameRule,
  colorContrastRule,
  headingOrderRule,
  htmlLangRule,
  documentTitleRule,
  positiveTabindexRule,
];

export const SHOULD_RULES: Rule[] = [landmarkMainRule, genericLinkTextRule];

export const DEFAULT_RULES: Rule[] = [...MUST_RULES, ...SHOULD_RULES];
