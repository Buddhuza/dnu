import { franc } from 'franc-min';
import { conciseDnuSummary } from './conciseSummary.js';
import { markTranslatedHeadline, withoutTranslationMarker } from './articleTranslation.js';

const languages = { arb: 'ar', arz: 'ar', aze: 'az', bel: 'be', bul: 'bg', ces: 'cs', deu: 'de', ell: 'el', eng: 'en', fas: 'fa', fra: 'fr', hye: 'hy', ita: 'it', kat: 'ka', kaz: 'kk', lit: 'lt', mkd: 'mk', nld: 'nl', pol: 'pl', por: 'pt', ron: 'ro', rus: 'ru', slv: 'sl', spa: 'es', srp: 'sr', tur: 'tr', ukr: 'uk', uzb: 'uz', zho: 'zh' };

export function detectManualLanguage(headline, body, chosen = 'auto') {
  if (chosen !== 'auto') return chosen;
  const sample = String(body || '').trim() || String(headline || '').trim();
  if (/[\u10a0-\u10ff]/.test(sample)) return 'ka';
  if (/[\u0530-\u058f]/.test(sample)) return 'hy';
  if (/[\u0600-\u06ff]/.test(sample)) return 'ar';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'zh';
  if (/[\u0456\u0457\u0454\u0491]/i.test(sample)) return 'uk';
  if (/[\u044b\u044d\u044a\u0451]/i.test(sample)) return 'ru';
  return languages[franc(sample.slice(0, 1200), { minLength: 10 })] || 'en';
}

export function manualSummary(body, headline) {
  const isPublisherMetadata = value => /^(?:(?:last\s+)?updated(?:\s+on)?|published(?:\s+on)?|posted(?:\s+on)?|by\s+[A-Z]|(?:photo|image|video|audio)\s*(?:credit|caption)?\s*:|file\s*[–—-])/i.test(value)
    || /\b(?:hide|show|toggle)\s+caption\b/i.test(value)
    || /^(?:[A-Z]{2,}(?:\s*\/\s*[A-Z]{2,})?\s*\/\s*)?\d{1,2}\s+[A-Z][a-z]+\s+20\d{2}.{0,80}$/i.test(value);
  const paragraphs = String(body || '').replace(/\r\n?/g, '\n').split(/\n\s*\n|\n/)
    .map(paragraph => paragraph.replace(/\s+/g, ' ').trim()).filter(paragraph => paragraph && !isPublisherMetadata(paragraph)).slice(0, 2);
  const terms = value => (String(value || '').toLowerCase().match(/[a-z]{4,}/g) || [])
    .filter(word => !['that', 'this', 'with', 'from', 'their', 'there', 'which', 'would', 'could', 'about', 'after', 'before', 'while', 'said', 'says'].includes(word))
    .map(word => word.replace(/(?:ing|ed|es|s)$/, '').replace(/e$/, ''));
  const headlineTerms = new Set(terms(headline));
  const sentences = paragraphs.flatMap(paragraph => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(paragraph)]
    .map(({ segment }) => segment.trim()).filter(sentence => sentence && !isPublisherMetadata(sentence))).slice(0, 10);
  const candidates = sentences.flatMap((sentence, index) => {
    const subject = sentence.match(/^(The\s+[a-z-]+|[A-Z][a-z-]+)\b/)?.[0];
    const evidence = sentence.match(/\b(?:found|reported) no evidence that ([^.]+)\./i);
    const shorter = subject && evidence ? `${subject} found no evidence that ${evidence[1]}.` : '';
    const firstClause = sentence.split(/\s+(?:and|but)\s+(?=(?:was|were|had|has|is|are|it|they|that)\b)/i)[0];
    const summary = conciseDnuSummary(shorter, headline)
      || conciseDnuSummary(sentence, headline)
      || (firstClause !== sentence ? conciseDnuSummary(`${firstClause}.`, headline) : '');
    if (!summary) return [];
    const content = [...new Set(terms(summary))];
    const novel = content.filter(term => !headlineTerms.has(term)).length;
    const repeated = content.length - novel;
    if (novel < 2 || (novel < repeated && (novel < 4 || repeated >= 5))) return [];
    return [{ summary, score: novel / Math.max(content.length, 1) + Math.min(novel, 6) * .03 - index * .035 }];
  }).sort((a, b) => b.score - a.score);
  if (candidates.length) return candidates[0].summary;
  for (const sentence of sentences) {
    const firstClause = sentence.split(/[,;]\s+(?=(?:including|while|although|according to|after|before|the\s+[a-z-]+\s+(?:island|region|city|country))\b)/i)[0];
    const fallback = (firstClause.length < sentence.length ? firstClause : sentence).replace(/[.!]+$/, '').trim();
    const count = fallback.split(/\s+/).length;
    const novel = [...new Set(terms(fallback))].filter(term => !headlineTerms.has(term)).length;
    const repeated = [...new Set(terms(fallback))].filter(term => headlineTerms.has(term)).length;
    if (count >= 7 && count <= 32 && novel >= 3 && (novel >= repeated || repeated < 5) && !fallback.endsWith('?')) return fallback;
  }
  return '';
}

function chunks(value, length = 450) {
  const paragraphs = String(value || '').split(/(\n\s*\n)/);
  const result = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) { result.push(paragraph); continue; }
    let rest = paragraph;
    while (rest.length > length) {
      let cut = rest.lastIndexOf(' ', length);
      if (cut < length / 2) cut = length;
      result.push(rest.slice(0, cut));
      rest = rest.slice(cut).trimStart();
    }
    if (rest) result.push(rest);
  }
  return result;
}

async function translatePiece(value, language, nativeTranslator) {
  if (!value.trim()) return value;
  if (nativeTranslator) return nativeTranslator.translate(value);
  const endpoint = new URL('https://api.mymemory.translated.net/get');
  endpoint.searchParams.set('q', value);
  endpoint.searchParams.set('langpair', `${language}|en`);
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error('The translation service is unavailable. Try again later or paste English text.');
  const data = await response.json();
  if (Number(data.responseStatus) !== 200 || !data.responseData?.translatedText) throw new Error('The translation service could not translate this article.');
  const decoded = document.createElement('textarea');
  decoded.innerHTML = data.responseData.translatedText;
  return decoded.value;
}

export async function prepareManualArticle(headline, text, chosenLanguage = 'auto') {
  const originalHeadline = withoutTranslationMarker(headline);
  const language = detectManualLanguage(originalHeadline, text, chosenLanguage);
  if (language === 'en') return { title: originalHeadline, body: text.trim(), summary: manualSummary(text, originalHeadline), translated: false, originalHeadline: '' };
  let nativeTranslator = null;
  if (globalThis.Translator?.create) {
    try { nativeTranslator = await globalThis.Translator.create({ sourceLanguage: language, targetLanguage: 'en' }); }
    catch { /* Use the public translation fallback. */ }
  }
  try {
    const translatedHeadline = await translatePiece(originalHeadline, language, nativeTranslator);
    const translatedParts = [];
    for (const part of chunks(text)) translatedParts.push(await translatePiece(part, language, nativeTranslator));
    const translatedBody = translatedParts.join(' ')
      .replace(/\s*\n\s*/g, '\n\n').trim();
    const title = markTranslatedHeadline(translatedHeadline);
    return { title, body: translatedBody, summary: manualSummary(translatedBody, translatedHeadline), translated: true, originalHeadline };
  } finally { nativeTranslator?.destroy?.(); }
}
