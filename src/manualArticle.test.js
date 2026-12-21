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

test('Add article skips publisher timestamps and credits without losing the full text', async () => {
  const headline = 'Ukraine and Russia exchange prisoners after talks';
  const body = 'Updated on: December 21, 2026 / 10:57 AM EST / CBS/AP.\n\nBy CBS News\n\nUkraine and Russia exchanged 200 prisoners following talks mediated by the United Arab Emirates. Families gathered at the border crossing to meet those released.\n\nThe exchange was the first in six weeks.\n\nA later paragraph should not be used.';
  const prepared = await prepareManualArticle(headline, body, 'en');
  assert.match(prepared.summary, /mediated by the United Arab Emirates|Families gathered/);
  assert.doesNotMatch(prepared.summary, /Updated on|CBS\/AP|By CBS News/);
  assert.equal(prepared.body, body);
});

test('Add article leaves the summary blank when only publisher metadata is available', () => {
  assert.equal(manualSummary('Updated on: December 21, 2026 / 10:57 AM EST / CBS/AP.\n\nBy CBS News', 'Ukraine update'), '');
});

test('Add article condenses a later factual clause after a repeated lead', () => {
  const headline = 'OpenAI pauses experimental AI model after agents pursued own goals, created virtual group wedding';
  const body = 'Updated on: December 21, 2026 / 10:57 AM EST / CBS/AP\n\nOpenAI said Sunday that it cut off an experimental, internal artificial intelligence model after discovering a team of AI agents was prioritizing self-selected goals, including the creation of a virtual group wedding.\n\nThe company said in a blog post it made the discovery Saturday and was investigating how it happened and that it had found no evidence that anyone outside OpenAI was affected.';
  assert.equal(manualSummary(body, headline), 'The company found no evidence that anyone outside OpenAI was affected');
});

test('Add article uses a useful first clause when a source sentence is too long', () => {
  const headline = 'Ministers approve a new border security plan';
  const body = 'Updated on: December 21, 2026 / 10:57 AM EST / CBS/AP\n\nMinisters approved a new border security plan that includes 2,000 additional guards at northern checkpoints next year and was developed following months of talks with local officials about staffing, equipment, training and surveillance across several regions.\n\nThe interior ministry will install cameras at six crossing points.';
  assert.match(manualSummary(body, headline), /2,000 additional guards|cameras at six crossing points/);
});

test('a time mentioned in article reporting is not treated as publisher metadata', () => {
  assert.match(manualSummary('At 10:57 AM EST, police reopened the border crossing after inspecting the vehicles.', 'Border crossing reopens'), /police reopened/);
});

test('Add article keeps a factual sentence when strict shortening would leave no summary', () => {
  const headline = 'Officials discuss border security';
  const body = 'Updated on: December 21, 2026 / 10:57 AM EST / CBS/AP\n\nThe interior ministry will deploy additional patrol officers and install surveillance cameras at six remote border crossings over the next year as part of the agreement announced on Monday.';
  assert.match(manualSummary(body, headline), /additional patrol officers/);
});

test('NPR file photo captions are skipped before choosing news paragraphs', async () => {
  const headline = "Trump calls Taiwan chips 'made in China,' raising U.S. policy questions";
  const body = 'FILE - In this file photo, Donald Trump speaks during a news conference. Evan Vucci/AP hide caption\n\nBEIJING — U.S. President Donald Trump described chips manufactured in Taiwan as "made in China."\n\nHis choice of words has left some wondering whether it was a slip of the tongue or a sign of a shift in how his administration views Taiwan, the self-governing island that China claims as its own.\n\nThe distinction is important: Washington acknowledges Beijing’s position that Taiwan is part of China but does not explicitly endorse it.';
  const prepared = await prepareManualArticle(headline, body, 'en');
  assert.match(prepared.summary, /slip of the tongue|shift in how his administration views Taiwan/);
  assert.doesNotMatch(prepared.summary, /Evan Vucci|hide caption|file photo/);
  assert.equal(prepared.body, body);
});
