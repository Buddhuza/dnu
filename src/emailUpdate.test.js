import test from 'node:test';
import assert from 'node:assert/strict';
import { emailSubject, emailUpdateHtml, emailUpdateText } from './emailUpdate.js';

const article = { section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'France', title: 'EU leaders discuss security talks', summary: 'Ministers agreed to meet in Paris.', sourceName: 'Example News', url: 'https://example.com/story?a=1&b=2' };
const options = { title: 'DAILY NEWS UPDATE', compiledAt: '2026-10-15T22:30:00Z', articles: [article] };

test('email subject uses the Vienna compilation date with a two-digit day', () => {
  assert.equal(emailSubject(options.compiledAt), 'OSCE SITROOM DAILY NEWS UPDATE, 16 October 2026');
});

test('formatted email follows Word headings, source links, and disclaimer', () => {
  const html = emailUpdateHtml({ ...options, logoUrl: 'https://example.com/osce-logo.png' });
  assert.match(html, /<img src="https:\/\/example.com\/osce-logo.png" alt="OSCE"/);
  assert.match(html, /Organization for Security and Co-operation in Europe/);
  assert.match(emailUpdateText(options), /Organization for Security and Co-operation in Europe/);
  assert.doesNotMatch(html, /Operations Service/);
  assert.doesNotMatch(emailUpdateText(options), /Operations Service/);
  assert.match(html, /16 October 2026/);
  assert.match(emailUpdateText(options), /16 October 2026/);
  assert.match(html, /WESTERN \/ CENTRAL EUROPE/);
  assert.match(html, /color:#00437b;line-height:1;margin:0 0 4pt;[^>]*>WESTERN \/ CENTRAL EUROPE/);
  assert.match(html, /<table[^>]*><tr><td bgcolor="#d9e2f3"[^>]*font-size:12pt;line-height:13pt;[^>]*>FRANCE<\/td><\/tr><\/table>/);
  assert.doesNotMatch(html, /<h[34] style="[^\"]*background-color:/);
  assert.match(html, /href="https:\/\/example.com\/story\?a=1&amp;b=2"/);
  assert.match(html, /<strong>EU leaders discuss security talks\.<\/strong> Ministers agreed to meet in Paris\./);
  assert.match(html, /Disclaimer:/);
  assert.match(html, /OSCE Secretariat, Wallnerstrasse 6, 1010 Vienna, Austria/);
  assert.match(html, /SitCen-at@osce.org/);
  assert.match(html, /Phone: \+43 1 514 36 6777/);
  assert.match(html, /border-bottom:1px solid #808080/);
  assert.match(emailUpdateText(options), /SitCen-at@osce.org/);
  assert.doesNotMatch(emailUpdateHtml({ ...options, headlineOnly: true }), /Ministers agreed to meet/);
  assert.doesNotMatch(emailUpdateText({ ...options, headlineOnly: true }), /Ministers agreed to meet/);
  assert.match(emailUpdateHtml({ ...options, headlineOnly: true }), /<strong>EU leaders discuss security talks<\/strong> \(<a/);
  assert.match(emailUpdateText({ ...options, headlineOnly: true }), /EU leaders discuss security talks \(Example News:/);
});

test('email identifies manual and automatic editions immediately below the date', () => {
  const manual = emailUpdateHtml(options);
  const automatic = emailUpdateHtml({ ...options, publicationMode: 'automatic' });
  assert.match(manual, /16 October 2026<\/p><p[^>]*><strong style="font-size:9pt;line-height:1\.12">Weekday edition:<\/strong> This edition has been reviewed and validated<br>by a Situation Room Duty Officer\./);
  assert.match(automatic, /16 October 2026<\/p><p[^>]*><strong style="font-size:9pt;line-height:1\.12">Weekend\/holiday edition:<\/strong> ⚠ This edition was sent automatically without human review\./);
  assert.match(automatic, /without human review\.<br>Please treat its content with particular caution\.<\/p>/);
  assert.doesNotMatch(manual, /<br>Please treat its content/);
  assert.match(emailUpdateText(options), /Weekday edition: This edition has been reviewed and validated\nby a Situation Room Duty Officer\./);
  assert.match(automatic, /font-size:9pt;line-height:1\.12;mso-line-height-rule:exactly/);
  assert.match(emailUpdateText({ ...options, publicationMode: 'automatic' }), /16 October 2026\nWeekend\/holiday edition: ⚠/);
  assert.match(emailUpdateText({ ...options, publicationMode: 'automatic' }), /without human review\.\nPlease treat its content with particular caution\./);
});

test('regional country highlights have tight Outlook table rows and the same spacing in both modes', () => {
  const html = emailUpdateHtml({ ...options, articles: [
    { ...article, section: 'South Caucasus', subsection: 'Armenia', country: '' },
    { ...article, section: 'South Caucasus', subsection: 'Georgia', country: '', title: 'Second story' }
  ] });
  assert.match(html, /<table[^>]*><tr><td bgcolor="#d9e2f3"[^>]*font-size:13pt;line-height:14pt;[^>]*>ARMENIA<\/td><\/tr><\/table>/);
  assert.match(html, /<table[^>]*><tr><td bgcolor="#d9e2f3"[^>]*>GEORGIA<\/td><\/tr><\/table>/);
  const compressed = emailUpdateHtml({ ...options, headlineOnly: true });
  assert.match(compressed, /font-size:12pt;line-height:1;margin:0 0 4pt/);
  assert.match(compressed, /OSCE Secretariat, Wallnerstrasse 6/);
  assert.doesNotMatch(html, /<h3 style="[^\"]*background-color:/);
});

test('email colors OSCE in headlines and summaries with the country heading blue', () => {
  const html = emailUpdateHtml({ ...options, articles: [{ ...article, title: 'OSCE meets leaders', summary: 'The OSCE meeting follows earlier talks.' }] });
  assert.match(html, /<strong><span style="color:#0070c0">OSCE<\/span> meets leaders\.<\/strong>/);
  assert.match(html, /The <span style="color:#0070c0">OSCE<\/span> meeting follows earlier talks\./);
});
