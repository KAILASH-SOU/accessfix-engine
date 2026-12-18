/**
 * Rule registry exporting the ordered set of active accessibility rules.
 *
 * Adding a new rule is an Open/Closed operation: create a file implementing Rule
 * and register it here without editing pipeline, patcher, or verifier logic.
 */

import { controlNameRule } from './control-name';
import { imgAltRule } from './img-alt';
import type { Rule } from './rule';

export const DEFAULT_RULES: Rule[] = [imgAltRule, controlNameRule];
