import { reportEndDateLabel } from './reportDate.js';
import { reportStoryText } from './reportText.js';
import { disclaimerFirst, disclaimerSecond } from './disclaimer.js';
import { displaySourceName } from './sourceNames.js';
import { reportHeadingLabel } from './reportLabels.js';
import { editionNotice } from './editionNotice.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function highlightedHeading(value, before, fontSize) {
  return `<p style="font-size:1pt;line-height:1pt;mso-line-height-rule:exactly;margin:0 0 ${before};padding:0">&nbsp;</p>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr><td bgcolor="#d9e2f3" style="background-color:#d9e2f3;color:#0070c0;font-family:Calibri,Arial,sans-serif;font-size:${fontSize}pt;line-height:${fontSize + 1}pt;mso-line-height-rule:exactly;font-weight:bold;padding:0">${escapeHtml(reportHeadingLabel(value).toUpperCase())}</td></tr></table>`;
}

export function emailSubject(compiledAt) {
  const date = reportEndDateLabel(compiledAt);
  return `OSCE SITROOM DAILY NEWS UPDATE, ${date.replace(/^(\d)\s/, '0$1 ')}`;
}

export function emailUpdateHtml({ title = 'DAILY NEWS UPDATE', compiledAt, articles, headlineOnly = false, logoUrl = '', publicationMode = 'manual' }) {
  const logo = logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="OSCE" width="122" height="38" style="display:block;width:122px;height:38px;margin:0 auto 9pt">` : '';
  const notice = editionNotice(publicationMode);
  const paragraphs = [`<div style="font-family:Calibri,Arial,sans-serif;color:#000;max-width:640px;background:#fff"><div style="text-align:center">${logo}<p style="font-size:16pt;margin:0 0 2pt">Organisation for Security and Co-operation in Europe</p><p style="font-size:14pt;margin:0 0 2pt">Conflict Prevention Centre</p><p style="font-size:18pt;margin:0 0 13pt">Situation / Communications Room</p><h1 style="font-size:20pt;color:#000;margin:0 0 5pt">${escapeHtml(title)}</h1><p style="font-size:12pt;margin:0 0 4pt">${escapeHtml(reportEndDateLabel(compiledAt))}</p><p style="font-size:9pt;line-height:1.12;mso-line-height-rule:exactly;margin:0 0 14pt"><strong style="font-size:9pt;line-height:1.12">${escapeHtml(notice.label)}</strong> ${escapeHtml(notice.detail)}${notice.caution ? `<br>${escapeHtml(notice.caution)}` : ''}</p></div>`];
  let section = '', subsection = '', country = '';
  for (const article of articles) {
    const nextSection = article.section || 'Miscellaneous';
    if (nextSection !== section) {
      section = nextSection;
      subsection = '';
      country = '';
      const lead = article.sectionId === 'Lead stories' || section === 'Lead stories';
      const before = lead ? (headlineOnly ? '10pt' : '16pt') : (headlineOnly ? '16pt' : '22pt');
      paragraphs.push(`<h2 style="font-size:15pt;color:#0070c0;margin:${before} 0 2pt">${escapeHtml(section.toUpperCase())}</h2>`);
    }
    if (article.subsection && article.subsection !== subsection) {
      const firstAfterSection = !subsection;
      subsection = article.subsection;
      country = '';
      const before = firstAfterSection ? (headlineOnly ? '5pt' : '7pt') : (headlineOnly ? '10pt' : '13pt');
      const compactAfter = section === 'Miscellaneous' || (article.sectionId === 'Lead stories' || section === 'Lead stories') && subsection === 'Middle East';
      paragraphs.push(section === 'Miscellaneous'
        ? `<h3 style="font-size:13pt;color:#0070c0;margin:${before} 0 ${compactAfter ? '0pt' : '2pt'};padding:0">${escapeHtml(reportHeadingLabel(subsection).toUpperCase())}</h3>`
        : highlightedHeading(subsection, before, 13));
    }
    if (article.country && article.country !== country) {
      const afterTopic = section === 'Miscellaneous' && !country && Boolean(subsection);
      country = article.country;
      const before = afterTopic ? (headlineOnly ? '5pt' : '7pt') : (headlineOnly ? '10pt' : '13pt');
      paragraphs.push(highlightedHeading(country, before, 12));
    }
    const { headline, summary } = reportStoryText(article, headlineOnly);
    const detail = !headlineOnly && summary ? ` ${escapeHtml(summary)}` : '';
    paragraphs.push(`<p style="font-size:12pt;line-height:${headlineOnly ? '1.25' : '1.32'};margin:0 0 ${headlineOnly ? '2pt' : '5pt'}"><strong>${escapeHtml(headline)}</strong>${detail} (<a style="color:#0563c1;text-decoration:underline" href="${escapeHtml(article.url)}">${escapeHtml(displaySourceName(article.sourceName, article))}</a>)</p>`);
  }
  paragraphs.push(`<div style="border-top:1px solid #808080;margin-top:18pt;padding-top:7pt;font-size:9pt;line-height:1.35"><p style="margin:0 0 7pt"><strong>Disclaimer:</strong> ${escapeHtml(disclaimerFirst)}</p><p style="margin:0">${escapeHtml(disclaimerSecond)}</p></div></div>`);
  return paragraphs.join('');
}

export function emailUpdateText({ title = 'DAILY NEWS UPDATE', compiledAt, articles, headlineOnly = false, publicationMode = 'manual' }) {
  const notice = editionNotice(publicationMode);
  const lines = ['OSCE', 'Organisation for Security and Co-operation in Europe', 'Conflict Prevention Centre', 'Situation / Communications Room', '', title, reportEndDateLabel(compiledAt), `${notice.label} ${notice.detail}`, ...(notice.caution ? [notice.caution] : []), ''];
  let section = '', subsection = '', country = '';
  for (const article of articles) {
    const nextSection = article.section || 'Miscellaneous';
    if (nextSection !== section) { section = nextSection; subsection = ''; country = ''; lines.push(section.toUpperCase()); }
    if (article.subsection && article.subsection !== subsection) { subsection = article.subsection; country = ''; lines.push(reportHeadingLabel(subsection).toUpperCase()); }
    if (article.country && article.country !== country) { country = article.country; lines.push(reportHeadingLabel(country).toUpperCase()); }
    const { headline, summary } = reportStoryText(article, headlineOnly);
    lines.push(`${headline}${!headlineOnly && summary ? ` ${summary}` : ''} (${displaySourceName(article.sourceName, article)}: ${article.url})`, '');
  }
  lines.push(`Disclaimer: ${disclaimerFirst}`, '', disclaimerSecond);
  return lines.join('\n');
}
