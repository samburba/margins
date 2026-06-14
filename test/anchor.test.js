// Zero-dependency unit tests for the offset arithmetic — the part most likely to
// harbor bugs. Run with:  node test/anchor.test.js
// The DOM-coupled wrap/unwrap is covered by manual browser verification (see README).

import assert from 'node:assert/strict';
import { planRangeSegments, resolveAnchor } from '../lib/anchor.js';
import { normalizeData } from '../lib/core.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

// Reconstruct the substring a set of segments covers, given the source text split
// into chunks of `lengths`. This mirrors what wrapRanges does in the DOM.
function reconstruct(text, lengths, start, end) {
  const segs = planRangeSegments(lengths, start, end);
  let out = '';
  let pos = 0;
  const chunks = [];
  for (const len of lengths) {
    chunks.push(text.slice(pos, pos + len));
    pos += len;
  }
  for (const s of segs) out += chunks[s.nodeIndex].slice(s.from, s.to);
  return out;
}

test('single chunk, interior range round-trips', () => {
  const text = 'Early one mornin the sun was shinin';
  const lengths = [text.length];
  assert.equal(reconstruct(text, lengths, 6, 9), text.slice(6, 9)); // "one"
});

test('range spanning multiple chunks round-trips', () => {
  // Simulate three text nodes (e.g. split by an existing <mark>).
  const text = 'I was lyin in bed all alone';
  const lengths = [6, 5, 16]; // "I was " | "lyin " | "in bed all alone"
  assert.equal(reconstruct(text, lengths, 2, 13), text.slice(2, 13));
});

test('range across a newline preserves the newline', () => {
  const text = 'line one\nline two';
  const lengths = [text.length];
  const got = reconstruct(text, lengths, 4, 13);
  assert.equal(got, text.slice(4, 13));
  assert.ok(got.includes('\n'));
});

test('segments are clipped to the requested range', () => {
  const lengths = [10, 10, 10];
  const segs = planRangeSegments(lengths, 5, 25);
  assert.deepEqual(segs, [
    { nodeIndex: 0, from: 5, to: 10 },
    { nodeIndex: 1, from: 0, to: 10 },
    { nodeIndex: 2, from: 0, to: 5 },
  ]);
});

test('empty / inverted ranges produce no segments', () => {
  assert.deepEqual(planRangeSegments([10], 5, 5), []);
  assert.deepEqual(planRangeSegments([10], 8, 3), []);
});

test('normalizeData drops invalid spans and clamps to text length', () => {
  const data = normalizeData({
    text: 'hello world',
    annotations: [
      { id: 'good', start: 0, end: 5 },
      { id: 'clamp', start: 6, end: 999 }, // end clamped to 11
      { start: 4, end: 2 }, // inverted -> dropped
      { foo: 'bar' }, // junk -> dropped
    ],
  });
  assert.equal(data.annotations.length, 2);
  assert.equal(data.annotations.find((a) => a.id === 'clamp').end, 11);
});

test('annotations come back sorted by start', () => {
  const data = normalizeData({
    text: 'a'.repeat(50),
    annotations: [
      { start: 30, end: 40 },
      { start: 0, end: 5 },
      { start: 10, end: 20 },
    ],
  });
  assert.deepEqual(
    data.annotations.map((a) => a.start),
    [0, 10, 30]
  );
});

test('resolveAnchor keeps offsets when they still hit the quote', () => {
  const text = 'the quick brown fox';
  assert.deepEqual(resolveAnchor(text, { start: 4, end: 9, quote: 'quick' }), {
    start: 4,
    end: 9,
  });
});

test('resolveAnchor re-finds a quote after the source shifts', () => {
  const text = 'PREAMBLE — the quick brown fox'; // "quick" now at a new offset
  // Stale offsets (4..9) no longer point at "quick"; healing relocates it.
  const r = resolveAnchor(text, { start: 4, end: 9, quote: 'quick' });
  assert.equal(text.slice(r.start, r.end), 'quick');
});

test('resolveAnchor disambiguates repeated quotes by context', () => {
  const text = 'red bird sang, then the red bird flew';
  // Two "red"s; stale offset (9) hits neither, so context "the " picks the second.
  const r = resolveAnchor(text, { start: 9, end: 12, quote: 'red', prefix: 'the ', suffix: ' bird' });
  assert.equal(r.start, text.lastIndexOf('red'));
});

test('resolveAnchor returns null when the quote is gone', () => {
  assert.equal(resolveAnchor('nothing here', { start: 0, end: 5, quote: 'absent' }), null);
});

test('normalizeData heals stale offsets and drops orphans', () => {
  const data = normalizeData({
    text: 'INTRO. hope is the thing',
    annotations: [
      { id: 'heal', start: 0, end: 4, quote: 'hope' }, // stale -> relocated
      { id: 'orphan', start: 0, end: 5, quote: 'vanished' }, // unfindable -> dropped
    ],
  });
  assert.equal(data.annotations.length, 1);
  const a = data.annotations[0];
  assert.equal(a.id, 'heal');
  assert.equal(data.text.slice(a.start, a.end), 'hope');
});

console.log(`\n${passed} tests passed.`);
