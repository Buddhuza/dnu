import JSZip from 'jszip';
import { reportEndDateLabel } from './reportDate.js';
import { reportStoryText } from './reportText.js';
import { disclaimerFirst, disclaimerSecond } from './disclaimer.js';
import { displaySourceName } from './sourceNames.js';
import { reportHeadingLabel } from './reportLabels.js';
import { editionNotice } from './editionNotice.js';
import { splitOsceMentions } from './osceHighlight.js';

const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const textRun = (value, properties = '') => `<w:r><w:rPr>${properties}</w:rPr><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r>`;
const calibri = '<w:rFonts w:eastAsia="Calibri" w:cs="Calibri"/>';
const storyRuns = (value, properties) => splitOsceMentions(value).map((part, index) => part ? textRun(part, `${properties}${index % 2 ? '<w:color w:val="2C79B5"/>' : ''}`) : '').join('');

function sectionParagraph(value, lead = false) {
  return `${lead ? '' : blankParagraph()}<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:keepNext/><w:spacing w:after="80"/><w:rPr><w:b/><w:bCs/><w:color w:val="00437B"/></w:rPr></w:pPr>${textRun(value.toUpperCase(), `${calibri}<w:b/><w:bCs/><w:color w:val="00437B"/>`)}</w:p>`;
}

function blankParagraph() {
  return '<w:p><w:pPr><w:spacing w:after="80"/><w:jc w:val="both"/></w:pPr></w:p>';
}

function subsectionParagraph(value, { plainTopic = false, country = false, blankBefore = false } = {}) {
  const color = plainTopic ? '00437B' : '0070C0';
  return `${blankBefore ? blankParagraph() : ''}<w:p><w:pPr><w:keepNext/>${plainTopic ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>'}<w:spacing w:after="80"/><w:jc w:val="both"/></w:pPr>${textRun(value.toUpperCase(), `${calibri}<w:b/><w:color w:val="${color}"/><w:sz w:val="${country ? 24 : 26}"/>`)}</w:p>`;
}

function storyParagraph(item, relationshipId, headlineOnly = false) {
  const { headline, summary } = reportStoryText(item, headlineOnly);
  const detail = !headlineOnly && summary ? storyRuns(` ${summary}`, `${calibri}<w:sz w:val="24"/>`) : '';
  return `<w:p><w:pPr><w:spacing w:after="80"/><w:jc w:val="both"/></w:pPr>${storyRuns(headline, `${calibri}<w:b/><w:sz w:val="24"/>`)}${detail}${textRun(' (', `${calibri}<w:sz w:val="24"/>`)}<w:hyperlink r:id="${relationshipId}">${textRun(displaySourceName(item.sourceName, item), '<w:color w:val="0563C1"/><w:sz w:val="24"/><w:u w:val="single"/>')}</w:hyperlink>${textRun(')', `${calibri}<w:sz w:val="24"/>`)}</w:p>`;
}

function reportDateParagraph(value) {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="50"/></w:pPr>${textRun(value, `${calibri}<w:sz w:val="24"/>`)}</w:p>`;
}

function editionNoticeParagraph(publicationMode) {
  const notice = editionNotice(publicationMode);
  const style = `${calibri}<w:sz w:val="18"/>`;
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="180" w:line="225" w:lineRule="auto"/></w:pPr>${textRun(notice.label, `${style}<w:b/>`)}${textRun(` ${notice.detail}`, style)}${(notice.continuation || notice.caution) ? `<w:r><w:br/></w:r>${textRun(notice.continuation || notice.caution, style)}` : ''}</w:p>`;
}

function disclaimerParagraphs() {
  const style = `${calibri}<w:sz w:val="18"/>`;
  const contact = `<w:p><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr><w:spacing w:after="80"/></w:pPr>${textRun('OSCE Secretariat, Wallnerstrasse 6, 1010 Vienna, Austria. Email: SitCen-at@osce.org. Phone: +43 1 514 36 6777', `${style}<w:b/>`)}</w:p>`;
  const first = `<w:p><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:after="80"/></w:pPr>${textRun(`Disclaimer: ${disclaimerFirst}`, style)}</w:p>`;
  const second = `<w:p><w:pPr><w:keepLines/><w:spacing w:after="80"/></w:pPr>${textRun(disclaimerSecond, style)}</w:p>`;
  return `${blankParagraph()}<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblpPr w:horzAnchor="margin" w:vertAnchor="margin" w:tblpXSpec="center" w:tblpYSpec="bottom" w:leftFromText="0" w:rightFromText="0" w:topFromText="0" w:bottomFromText="0"/></w:tblPr><w:tblGrid><w:gridCol w:w="9638"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9638" w:type="dxa"/></w:tcPr>${contact}${first}${second}</w:tc></w:tr></w:tbl>`;
}

const defaultTitle = () => 'DAILY NEWS UPDATE';

export async function createReportDocxFromTemplate(templateBytes, { title, windowStart, windowEnd, compiledAt, articles, headlineOnly = false, publicationMode = 'manual' }) {
  const zip = await JSZip.loadAsync(templateBytes);
  const paragraphs = [];
  const reportDate = reportEndDateLabel(compiledAt || windowEnd);
  if (reportDate) paragraphs.push(reportDateParagraph(reportDate), editionNoticeParagraph(publicationMode));
  const relationships = [];
  let currentSection = '', currentSubsection = '', currentCountry = '';
  for (const [index, item] of articles.entries()) {
    const section = item.section || 'Miscellaneous';
    if (section !== currentSection) {
      currentSection = section;
      currentSubsection = '';
      currentCountry = '';
      paragraphs.push(sectionParagraph(section, item.sectionId === 'Lead stories' || section === 'Lead stories'));
    }
    if (item.subsection && item.subsection !== currentSubsection) {
      const firstAfterSection = !currentSubsection;
      currentSubsection = item.subsection;
      currentCountry = '';
      const plainTopic = section === 'Miscellaneous';
      paragraphs.push(subsectionParagraph(reportHeadingLabel(item.subsection), { plainTopic, blankBefore: plainTopic && !firstAfterSection }));
    }
    if (item.country && item.country !== currentCountry) {
      currentCountry = item.country;
      paragraphs.push(subsectionParagraph(reportHeadingLabel(item.country), { country: true }));
    }
    const relationshipId = `rIdStory${index + 1}`;
    paragraphs.push(storyParagraph(item, relationshipId, headlineOnly));
    relationships.push(`<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(item.url)}" TargetMode="External"/>`);
  }
  paragraphs.push(disclaimerParagraphs());
  let documentXml = await zip.file('word/document.xml').async('string');
  documentXml = documentXml.replace(/Organization for Security and Co-operation in Europe/g, 'Organisation for Security and Co-operation in Europe');
  documentXml = documentXml.replace('Organisation for Security and Co-operation in Europe', 'Organization for Security and Co-operation in Europe');
  documentXml = documentXml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, paragraph => {
    const text = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(match => match[1]).join('');
    return text.trim() === 'Operations Service' ? '' : paragraph;
  });
  documentXml = documentXml.replace('{{TITLE}}', escapeXml(title?.trim() || defaultTitle()));
  documentXml = documentXml.replace(/<w:sectPr\b/, `${paragraphs.join('')}<w:sectPr`);
  zip.file('word/document.xml', documentXml);
  let relationshipXml = await zip.file('word/_rels/document.xml.rels').async('string');
  relationshipXml = relationshipXml.replace('</Relationships>', `${relationships.join('')}</Relationships>`);
  zip.file('word/_rels/document.xml.rels', relationshipXml);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
