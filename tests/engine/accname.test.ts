import { describe, expect, it } from 'vitest';
import { parseHtmlDocument } from '@/engine/parse';
import { computeAccessibleName } from '@/engine/accname';

interface AccNameCase {
  label: string;
  html: string;
  targetTag: string;
  expectedName: string;
  expectedSource: string;
}

const TABLE_CASES: AccNameCase[] = [
  {
    label: 'aria-labelledby takes highest priority over aria-label and content',
    html: '<span id="lbl">Donate to forest fund</span><button aria-labelledby="lbl" aria-label="Ignored">Click</button>',
    targetTag: 'button',
    expectedName: 'Donate to forest fund',
    expectedSource: 'aria-labelledby',
  },
  {
    label: 'aria-labelledby joins multiple space-separated IDs in order',
    html: '<span id="a">Monthly</span><span id="b">donation</span><button aria-labelledby="a b">X</button>',
    targetTag: 'button',
    expectedName: 'Monthly donation',
    expectedSource: 'aria-labelledby',
  },
  {
    label: 'aria-labelledby includes text even when referenced element has aria-hidden="true"',
    html: '<span id="h" aria-hidden="true">Close dialog</span><button aria-labelledby="h">X</button>',
    targetTag: 'button',
    expectedName: 'Close dialog',
    expectedSource: 'aria-labelledby',
  },
  {
    label: 'aria-labelledby guards against self-referential cycles',
    html: '<button id="self" aria-labelledby="self">Save draft</button>',
    targetTag: 'button',
    expectedName: 'Save draft',
    expectedSource: 'aria-labelledby',
  },
  {
    label: 'aria-label takes priority over visible content and native label',
    html: '<button aria-label="Close modal">×</button>',
    targetTag: 'button',
    expectedName: 'Close modal',
    expectedSource: 'aria-label',
  },
  {
    label: 'native <label for="id"> names an input control',
    html: '<label for="email">Email address</label><input id="email" type="email">',
    targetTag: 'input',
    expectedName: 'Email address',
    expectedSource: 'label-for',
  },
  {
    label: 'wrapping <label> names its nested control',
    html: '<label>Full name <input type="text"></label>',
    targetTag: 'input',
    expectedName: 'Full name',
    expectedSource: 'label-wrap',
  },
  {
    label: 'img uses its alt attribute',
    html: '<img src="trees.jpg" alt="Volunteers planting saplings">',
    targetTag: 'img',
    expectedName: 'Volunteers planting saplings',
    expectedSource: 'alt',
  },
  {
    label: 'submit input uses its value attribute',
    html: '<input type="submit" value="Send message">',
    targetTag: 'input',
    expectedName: 'Send message',
    expectedSource: 'value',
  },
  {
    label: 'button uses visible text content and ignores aria-hidden icons inside',
    html: '<button><span aria-hidden="true">★</span> Donate now</button>',
    targetTag: 'button',
    expectedName: 'Donate now',
    expectedSource: 'content',
  },
  {
    label: 'link with image inside derives name from nested img alt',
    html: '<a href="/home"><img src="logo.png" alt="GreenRoots NGO home"></a>',
    targetTag: 'a',
    expectedName: 'GreenRoots NGO home',
    expectedSource: 'content',
  },
  {
    label: 'title attribute acts as fallback when no higher source exists',
    html: '<button title="Search site"><svg></svg></button>',
    targetTag: 'button',
    expectedName: 'Search site',
    expectedSource: 'title',
  },
  {
    label: 'placeholder is NEVER treated as an accessible name',
    html: '<input type="text" placeholder="Enter your phone number">',
    targetTag: 'input',
    expectedName: '',
    expectedSource: 'none',
  },
  {
    label: 'empty button with only icon has no accessible name',
    html: '<button><svg viewBox="0 0 24 24"></svg></button>',
    targetTag: 'button',
    expectedName: '',
    expectedSource: 'none',
  },
  {
    label: 'select with label-for resolves name cleanly',
    html: '<label for="city">Choose city</label><select id="city"><option>Pune</option></select>',
    targetTag: 'select',
    expectedName: 'Choose city',
    expectedSource: 'label-for',
  },
  {
    label: 'textarea with no label, aria-label, or title has empty name even with placeholder',
    html: '<textarea placeholder="Write your message"></textarea>',
    targetTag: 'textarea',
    expectedName: '',
    expectedSource: 'none',
  },
];

describe('computeAccessibleName (W3C AccName documented subset)', () => {
  for (const tc of TABLE_CASES) {
    it(tc.label, () => {
      const parsed = parseHtmlDocument(tc.html);
      const target = parsed.elements.find((el) => el.tagName === tc.targetTag);
      expect(target, `Expected <${tc.targetTag}> in test fixture`).toBeDefined();
      const result = computeAccessibleName(target!, parsed);
      expect(result.name).toBe(tc.expectedName);
      expect(result.source).toBe(tc.expectedSource);
    });
  }
});
