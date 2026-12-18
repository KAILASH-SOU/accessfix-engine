/**
 * Core domain types for the AccessFix pure accessibility engine.
 *
 * Defines every input/output contract (Violation, Fix, Patch, ScreenReaderItem, Report)
 * so rules, fix planners, patch appliers, verifiers, services, and UI components
 * share one strongly typed vocabulary with zero circular dependencies.
 */

export type RuleId =
  | 'img-alt'
  | 'control-name'
  | 'color-contrast'
  | 'heading-order'
  | 'html-lang'
  | 'document-title'
  | 'positive-tabindex'
  | 'landmark-main'
  | 'generic-link-text';

export type Confidence = 'SAFE' | 'SUGGESTED';

export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'SKIPPED_CONFLICT';

export type Severity = 'critical' | 'serious' | 'moderate';

export interface SourceSpan {
  startOffset: number;
  endOffset: number;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

export interface ViolationMetadata {
  contrastRatio?: number;
  requiredRatio?: number;
  foreground?: string;
  background?: string;
  isLargeText?: boolean;
  unresolvableReason?: string;
  currentHeadingLevel?: number;
  expectedHeadingLevel?: number;
  currentTabIndex?: number;
  linkText?: string;
  controlType?: string;
  placeholderText?: string;
  imageSrc?: string;
}

export interface Violation {
  id: string;
  ruleId: RuleId;
  severity: Severity;
  nodePath: string;
  tagName: string;
  snippet: string;
  location: SourceSpan | null;
  title: string;
  explanation: string;
  status: 'violation' | 'unresolvable';
  metadata?: ViolationMetadata;
}

export type TextEditKind =
  | 'insert-attr'
  | 'replace-attr'
  | 'remove-attr'
  | 'update-style'
  | 'replace-tag'
  | 'insert-node';

export interface TextEdit {
  startOffset: number;
  endOffset: number;
  replacement: string;
  kind: TextEditKind;
  targetNodePath: string;
  attrName?: string;
  /** CSS property name & value when kind === 'update-style' so multiple style edits merge cleanly */
  styleProperty?: string;
  styleValue?: string;
  /** Optional raw attribute snippet like `alt="..."` when merging multiple insert-attr edits on one tag */
  attrSnippet?: string;
}

export interface FixMetadata {
  beforeRatio?: number;
  afterRatio?: number;
  beforeColor?: string;
  afterColor?: string;
  suggestedText?: string;
  provider?: 'heuristic' | 'cached-demo' | 'llm' | 'mechanical';
}

export interface PlannedFix {
  id: string;
  violationId: string;
  ruleId: RuleId;
  confidence: Confidence;
  description: string;
  rationale: string;
  edits: TextEdit[];
  metadata?: FixMetadata;
}

export interface Fix extends PlannedFix {
  verificationStatus: VerificationStatus;
  verificationNote?: string;
}

export interface SkippedEdit {
  fixId: string;
  reason: string;
}

export interface Patch {
  originalHtml: string;
  patchedHtml: string;
  appliedEdits: TextEdit[];
  skippedEdits: SkippedEdit[];
  unifiedDiff: string;
  changedLinesCount: number;
}

export interface ScreenReaderItem {
  nodePath: string;
  role: string;
  announcement: string;
  isBarrier: boolean;
  relatedFixId?: string;
  verified?: boolean;
}

export interface A11yNode {
  nodePath: string;
  tagName: string;
  role: string;
  name: string;
  nameSource:
    | 'aria-labelledby'
    | 'aria-label'
    | 'label-for'
    | 'label-wrap'
    | 'alt'
    | 'value'
    | 'content'
    | 'title'
    | 'none';
  headingLevel?: number;
  isFocusable: boolean;
  isHidden: boolean;
  location: SourceSpan | null;
}

export interface AltTextHint {
  nodePath: string;
  suggestedAlt: string;
  provider: 'heuristic' | 'cached-demo' | 'llm';
}

export interface ReportSummary {
  violationsFound: number;
  unresolvableCount: number;
  fixesApplied: number;
  fixesVerified: number;
  fixesUnverified: number;
  safeFixesCount: number;
  suggestedFixesCount: number;
  regressionsIntroduced: number;
  isIdempotent: boolean;
  durationMs: number;
}

export interface Report {
  summary: ReportSummary;
  violations: Violation[];
  fixes: Fix[];
  patch: Patch;
  screenReader: {
    before: ScreenReaderItem[];
    after: ScreenReaderItem[];
  };
  sanitizedPreview: {
    beforeHtml: string;
    afterHtml: string;
  };
  remainingViolations: Violation[];
  regressions: Violation[];
  disclaimer: string;
}
