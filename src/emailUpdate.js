import { reportEndDateLabel } from './reportDate.js';
import { reportStoryText } from './reportText.js';
import { disclaimerFirst, disclaimerSecond } from './disclaimer.js';
import { displaySourceName } from './sourceNames.js';
import { reportHeadingLabel } from './reportLabels.js';
import { editionNotice } from './editionNotice.js';
import { splitOsceMentions } from './osceHighlight.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const storyHtml = value => splitOsceMentions(value).map((part, index) => index % 2
  ? `<span style="color:#0070c0">${escapeHtml(part)}</span>`
  : escapeHtml(part)).join('');

const contactLine = 'OSCE Secretariat, Wallnerstrasse 6, 1010 Vienna, Austria. Email: SitCen-at@osce.org. Phone: +43 1 514 36 6777';
const blankParagraph = () => '<p style="font-size:12pt;line-height:1;margin:0 0 4pt">&nbsp;</p>';

function highlightedHeading(value, fontSize) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 4pt"><tr><td bgcolor="#d9e2f3" style="background-color:#d9e2f3;color:#0070c0;font-family:Calibri,Arial,sans-serif;font-size:${fontSize}pt;line-height:${fontSize + 1}pt;mso-line-height-rule:exactly;font-weight:bold;padding:0">${escapeHtml(reportHeadingLabel(value).toUpperCase())}</td></tr></table>`;
}

export function emailSubject(compiledAt) {
  const date = reportEndDateLabel(compiledAt);
  return `OSCE SITROOM DAILY NEWS UPDATE, ${date.replace(/^(\d)\s/, '0$1 ')}`;
}

export function emailUpdateHtml({ title = 'DAILY NEWS UPDATE', compiledAt, articles, headlineOnly = false, logoUrl = '', publicationMode = 'manual' }) {
  const logo = logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="OSCE" width="122" height="38" style="display:block;width:122px;height:38px;margin:0 auto 9pt">` : '';
  const notice = editionNotice(publicationMode);
  const paragraphs = [`<div style="font-family:Calibri,Arial,sans-serif;color:#000;max-width:640px;background:#fff"><div style="text-align:center">${logo}<p style="font-size:16pt;margin:0 0 2pt">Organization for Security and Co-operation in Europe</p><p style="font-size:14pt;margin:0 0 2pt">Conflict Prevention Centre</p><p style="font-size:18pt;margin:0 0 13pt">Situation / Communications Room</p><h1 style="font-size:20pt;color:#000;margin:0 0 5pt">${escapeHtml(title)}</h1><p style="font-size:12pt;margin:0 0 4pt">${escapeHtml(reportEndDateLabel(compiledAt))}</p><p style="font-size:9pt;line-height:1.12;mso-line-height-rule:exactly;margin:0 0 14pt"><strong style="font-size:9pt;line-height:1.12">${escapeHtml(notice.label)}</strong> ${escapeHtml(notice.detail)}${notice.continuation || notice.caution ? `<br>${escapeHtml(notice.continuation || notice.caution)}` : ''}</p></div>`];
  let section = '', subsection = '', country = '';
  for (const article of articles) {
    const nextSection = article.section || 'Miscellaneous';
    if (nextSection !== section) {
      section = nextSection;
      subsection = '';
      country = '';
      if (paragraphs.length > 1) paragraphs.push(blankParagraph());
      paragraphs.push(`<h2 style="font-size:15pt;color:#00437b;line-height:1;margin:0 0 4pt">${escapeHtml(section.toUpperCase())}</h2>`);
    }
    if (article.subsection && article.subsection !== subsection) {
      const firstAfterSection = !subsection;
      subsection = article.subsection;
      country = '';
      if (section === 'Miscellaneous' && !firstAfterSection) paragraphs.push(blankParagraph());
      paragraphs.push(section === 'Miscellaneous'
        ? `<h3 style="font-size:13pt;color:#00437b;line-height:1;margin:0 0 4pt;padding:0">${escapeHtml(reportHeadingLabel(subsection).toUpperCase())}</h3>`
        : highlightedHeading(subsection, 13));
    }
    if (article.country && article.country !== country) {
      country = article.country;
      paragraphs.push(highlightedHeading(country, 12));
    }
    const { headline, summary } = reportStoryText(article, headlineOnly);
    const detail = !headlineOnly && summary ? ` ${storyHtml(summary)}` : '';
    paragraphs.push(`<p style="font-size:12pt;line-height:1;margin:0 0 4pt"><strong>${storyHtml(headline)}</strong>${detail} (<a style="color:#0563c1;text-decoration:underline" href="${escapeHtml(article.url)}">${escapeHtml(displaySourceName(article.sourceName, article))}</a>)</p>`);
  }
  paragraphs.push(`${blankParagraph()}<div style="font-size:9pt;line-height:1"><p style="font-size:9pt;line-height:1;border-bottom:1px solid #808080;margin:0 0 4pt;padding:0 0 1pt"><strong>${escapeHtml(contactLine)}</strong></p><p style="margin:0 0 4pt">Disclaimer: ${escapeHtml(disclaimerFirst)}</p><p style="margin:0 0 4pt">${escapeHtml(disclaimerSecond)}</p></div></div>`);
  return paragraphs.join('');
}

export function emailUpdateText({ title = 'DAILY NEWS UPDATE', compiledAt, articles, headlineOnly = false, publicationMode = 'manual' }) {
  const notice = editionNotice(publicationMode);
  const lines = ['OSCE', 'Organization for Security and Co-operation in Europe', 'Conflict Prevention Centre', 'Situation / Communications Room', '', title, reportEndDateLabel(compiledAt), `${notice.label} ${notice.detail}`, ...((notice.continuation || notice.caution) ? [notice.continuation || notice.caution] : []), ''];
  let section = '', subsection = '', country = '';
  for (const article of articles) {
    const nextSection = article.section || 'Miscellaneous';
    if (nextSection !== section) { if (section) lines.push(''); section = nextSection; subsection = ''; country = ''; lines.push(section.toUpperCase()); }
    if (article.subsection && article.subsection !== subsection) { if (section === 'Miscellaneous' && subsection) lines.push(''); subsection = article.subsection; country = ''; lines.push(reportHeadingLabel(subsection).toUpperCase()); }
    if (article.country && article.country !== country) { country = article.country; lines.push(reportHeadingLabel(country).toUpperCase()); }
    const { headline, summary } = reportStoryText(article, headlineOnly);
    lines.push(`${headline}${!headlineOnly && summary ? ` ${summary}` : ''} (${displaySourceName(article.sourceName, article)}: ${article.url})`, '');
  }
  lines.push('', contactLine, '________________________________________', `Disclaimer: ${disclaimerFirst}`, '', disclaimerSecond);
  return lines.join('\n');
}
