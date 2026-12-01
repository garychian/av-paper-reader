import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { pageMapFromText, translationPageForOriginal } from './page-sync';

test('explicit page headings retain continuation pages and leave missing pages unmatched', () => {
  const map = pageMapFromText(['前言', '原论文第 11 页', '续页', '原论文第 12 页', '续页', '原论文第 14 页'], 27);
  assert.deepEqual(map, [null, 11, 11, 12, 12, 14]);
  assert.equal(translationPageForOriginal(map!, 11), 2);
  assert.equal(translationPageForOriginal(map!, 13), null);
  assert.equal(translationPageForOriginal(map!, 16), null);
});
test('reject missing, ambiguous, out-of-range and non-monotonic markers', () => {
  assert.equal(pageMapFromText(['无标记'], 27), null);
  assert.equal(pageMapFromText(['原论文第 1 页 原论文第 2 页'], 27), null);
  assert.equal(pageMapFromText(['原论文第 28 页'], 27), null);
  assert.equal(pageMapFromText(['原论文第 2 页', '原论文第 1 页'], 27), null);
});
