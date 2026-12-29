import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { createReportDocxFromTemplate } from './docxBuilder.js';
import { reportFilename } from './reportFilename.js';

test('browser report download creates a readable Word file with country headings', async () => {
  const template = readFileSync(new URL('../public/daily-update-template.docx', import.meta.url));
  const output = await createReportDocxFromTemplate(template, {
    title: 'DAILY NEWS UPDATE', windowStart: '2026-10-04T22:00:00Z', windowEnd: '2026-10-09T21:59:59Z', coverageNote: 'This coverage note must not appear.',
    sourceOutcomes: [{ name: 'Uncollected agency', status: 'source page could not be fetched' }],
    articles: [
      { section: 'Lead stories', subsection: 'Middle East', title: 'Lead headline', summary: 'A factual lead sentence.', sourceName: 'Agency', url: 'https://example.com/lead' },
      { section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Belgium', title: 'Exact headline', summary: 'A factual second sentence.', sourceName: 'Local France', url: 'https://example.com/story' }
    ]
  });
  assert.ok(output instanceof Uint8Array);
  const zip = await JSZip.loadAsync(output);
  const document = await zip.file('word/document.xml').async('string');
  assert.doesNotMatch(document, /Operations/);
  assert.match(document, /BELGIUM/);
  assert.match(document.split('MIDDLE EAST')[0].split('<w:p>').at(-1), /<w:shd[^>]*w:fill="D9E2F3"/);
  assert.match(document, /9 October 2026/);
  assert.match(document, /<w:spacing w:after="80"\/>[\s\S]*?<w:t xml:space="preserve">LEAD STORIES<\/w:t>/);
  assert.match(document, /<w:spacing w:after="80"\/>[\s\S]*?<w:t xml:space="preserve">MISCELLANEOUS<\/w:t>/);
  assert.match(document, /<w:spacing w:after="80"\/>[\s\S]*?<w:t xml:space="preserve">WESTERN \/ CENTRAL EUROPE<\/w:t>/);
  assert.match(document, /<w:spacing w:after="80"\/>[\s\S]*?<w:t xml:space="preserve">BELGIUM<\/w:t>/);
  assert.ok(document.indexOf('DAILY NEWS UPDATE') < document.indexOf('9 October 2026'));
  assert.doesNotMatch(document.split('WESTERN / CENTRAL EUROPE')[0].split('<w:p>').at(-1), /<w:shd/);
  assert.match(document.split('BELGIUM')[0].split('<w:p>').at(-1), /<w:shd[^>]*w:fill="D9E2F3"/);
  assert.match(document, /Exact headline/);
  assert.match(document, /A factual second sentence/);
  assert.match(document, /Exact headline\.[\s\S]*?A factual second sentence\.[\s\S]*?Local\.fr/);
  assert.doesNotMatch(document, /Local France/);
  assert.doesNotMatch(document, /Exact headline\.[\s\S]*?<w:br\/>[\s\S]*?A factual second sentence/);
  assert.doesNotMatch(document, /COVERAGE NOTE|This coverage note must not appear/);
  assert.doesNotMatch(document, /Uncollected agency/);
  assert.match(document, /<w:tblpPr[^>]*w:tblpYSpec="bottom"/);
  assert.match(document, /<w:pBdr><w:bottom w:val="single"/);
  assert.match(document, /OSCE Secretariat, Wallnerstrasse 6, 1010 Vienna, Austria/);
  assert.match(document, /SitCen-at@osce.org/);
  assert.match(document, /\+43 1 514 36 6777/);
  assert.match(document, /<w:color w:val="00437B"\/><\/w:rPr><w:t xml:space="preserve">LEAD STORIES/);
  assert.match(document, /Disclaimer:/);
  assert.match(document, /This product is based on open media sources only/);
  assert.match(document, /We would like to remind all our recipients/);
  assert.ok(document.indexOf('Disclaimer:') > document.indexOf('Exact headline'));
  assert.match(await zip.file('word/_rels/document.xml.rels').async('string'), /https:\/\/example.com\/story/);
});

test('download filename uses coverage dates and Vienna times', () => {
  assert.equal(reportFilename({ windowStart: '2026-10-04T22:00:00Z', windowEnd: '2026-10-09T21:59:59Z' }), 'Daily news update - 2026-10-05 00-00 to 2026-10-09 23-59.docx');
});

test('Word country and organisation headings use US, UK and UN', async () => {
  const template = readFileSync(new URL('../public/daily-update-template.docx', import.meta.url));
  const output = await createReportDocxFromTemplate(template, {
    title: 'DAILY NEWS UPDATE', compiledAt: '2026-10-20T10:00:00Z',
    articles: [
      { section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'United Kingdom', title: 'UK story', sourceName: 'AP', url: 'https://example.com/uk' },
      { section: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States', title: 'US story', sourceName: 'AP', url: 'https://example.com/us' },
      { section: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'United Nations', title: 'UN story', sourceName: 'AP', url: 'https://example.com/un' }
    ]
  });
  const xml = await (await JSZip.loadAsync(output)).file('word/document.xml').async('string');
  for (const label of ['UK', 'US', 'UN']) assert.match(xml, new RegExp(`<w:t xml:space="preserve">${label}</w:t>`));
  assert.match(xml, /<w:sz w:val="26"\/><\/w:rPr><w:t xml:space="preserve">WESTERN \/ CENTRAL EUROPE<\/w:t>/);
  for (const label of ['UK', 'US', 'UN']) assert.match(xml, new RegExp(`<w:sz w:val="24"/><\\/w:rPr><w:t xml:space="preserve">${label}<\\/w:t>`));
  for (const old of ['United Kingdom', 'United States', 'United Nations']) assert.doesNotMatch(xml, new RegExp(old));
});

test('headline-only Word download omits summaries but keeps agencies and links', async () => {
  const template = readFileSync(new URL('../public/daily-update-template.docx', import.meta.url));
  const output = await createReportDocxFromTemplate(template, {
    title: 'DAILY NEWS UPDATE', windowEnd: '2026-10-14T21:59:59Z', compiledAt: '2026-10-15T09:00:00Z', headlineOnly: true,
    articles: [{ section: 'South Caucasus', subsection: 'Armenia', title: 'OSCE chair visits Armenia', summary: 'A meeting took place in Yerevan.', sourceName: 'Agency', url: 'https://example.com/story' }]
  });
  const zip = await JSZip.loadAsync(output);
  const document = await zip.file('word/document.xml').async('string');
  assert.match(document, /<w:color w:val="2C79B5"\/><\/w:rPr><w:t xml:space="preserve">OSCE<\/w:t>/);
  assert.match(document, /<w:t xml:space="preserve"> chair visits Armenia<\/w:t>/);
  assert.doesNotMatch(document, /OSCE chair visits Armenia\./);
  assert.match(document, /15 October 2026/);
  assert.doesNotMatch(document, /A meeting took place in Yerevan/);
  assert.match(document, /<w:spacing w:after="80"\/>/);
  assert.match(document, /<w:spacing w:after="80"\/>/);
  assert.match(document, /<w:spacing w:after="80"\/>/);
  assert.match(document, /Agency/);
  assert.match(await zip.file('word/_rels/document.xml.rels').async('string'), /https:\/\/example.com\/story/);
});

test('Word places a bold automatic-edition notice between date and lead section', async () => {
  const template = readFileSync(new URL('../public/daily-update-template.docx', import.meta.url));
  const output = await createReportDocxFromTemplate(template, { title: 'DAILY NEWS UPDATE', compiledAt: '2026-11-28T07:00:00Z', publicationMode: 'automatic',
    articles: [{ sectionId: 'Lead stories', section: 'Lead stories', subsection: 'Ukraine', title: 'Ukraine war update', sourceName: 'DW', url: 'https://example.com/a' }] });
  const document = await (await JSZip.loadAsync(output)).file('word/document.xml').async('string');
  assert.ok(document.indexOf('28 November 2026') < document.indexOf('Weekend/holiday edition:'));
  assert.ok(document.indexOf('Weekend/holiday edition:') < document.indexOf('LEAD STORIES'));
  assert.match(document, /<w:b\/>[^<]*<\/w:rPr><w:t xml:space="preserve">Weekend\/holiday edition:<\/w:t>/);
  assert.match(document, /<w:spacing w:after="180" w:line="225" w:lineRule="auto"\/>/);
  assert.match(document, /without human review\.<\/w:t><\/w:r><w:r><w:br\/><\/w:r><w:r>[\s\S]*?Please treat its content with particular caution\./);
});
