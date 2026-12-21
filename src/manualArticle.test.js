import test from 'node:test';
import assert from 'node:assert/strict';
import { manualSummary, prepareManualArticle } from './manualArticle.js';

test('manual summary adds a detail from the first two paragraphs instead of restating the headline', async () => {
  const headline = 'Ukraine approves new border security plan';
  const body = 'Ukraine approved a new border security plan on Tuesday. The plan will fund 2,000 additional guards at northern checkpoints next year.\n\nThe interior ministry will also install new surveillance cameras along the frontier.\n\nA later paragraph mentions unrelated budget debates.';
  const prepared = await prepareManualArticle(headline, body, 'en');
  assert.match(prepared.summary, /2,000 additional guards|surveillance cameras/);
  assert.doesNotMatch(prepared.summary, /Ukraine approved a new border security plan/);
  assert.equal(prepared.body, body);
});

test('manual summary can use the second paragraph but ignores later paragraphs', () => {
  const headline = 'Georgia signs regional security agreement';
  const body = 'Georgia signed a regional security agreement.\n\nThe accord creates a joint border-monitoring unit that will begin patrols in January.\n\nThe third paragraph says an unrelated parliamentary vote is planned.';
  assert.match(manualSummary(body, headline), /joint border-monitoring unit/);
  assert.equal(manualSummary('Georgia signed a regional security agreement.\n\nThe signing was announced by Georgia.', headline), '');
});
