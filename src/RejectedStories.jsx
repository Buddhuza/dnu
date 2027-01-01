import React, { useEffect, useState } from 'react';
import { fetchGithubDraft } from './githubCollection.js';
import { MISCELLANEOUS_COUNTRIES, subsectionOptionLabel } from './newsSections.js';
import { dismissRejectedStory, displayRejectedReason, duplicateReference, pendingRejectedStories } from './rejectedReview.js';
import { viennaWallTimeToIso } from './viennaTime.js';
import { recordEditorialRejection } from './editorialLearning.js';
import DeleteReasonPicker from './DeleteReasonPicker.jsx';
import { DIRECTLY_UNDER_SECTION, approvedRejectedPlacement, validRejectedPlacement } from './rejectedPlacement.js';

const initialPlacement = config => ({ sectionId: config.sections.find(section => section.id === 'Miscellaneous')?.id || config.sections[0]?.id || '', subsection: '', country: '', publishedAt: '' });

export default function RejectedStories({ config, setConfig, publishedArticles, onApprove }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [placements, setPlacements] = useState({});
  const [message, setMessage] = useState('');
  async function refresh() {
    setLoading(true);
    setError('');
    try { setDraft(await fetchGithubDraft()); }
    catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);
  const pending = pendingRejectedStories(draft, config, publishedArticles);
  const updatePlacement = (id, patch) => setPlacements(current => ({ ...current, [id]: { ...initialPlacement(config), ...current[id], ...patch } }));
  async function approve(item, placement) {
    setBusyId(item.id);
    setError('');
    try {
      const parts = placement.publishedAt?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
      const publishedAt = parts ? viennaWallTimeToIso(...parts.slice(1).map(Number)) : item.publishedAt;
      await onApprove(item, approvedRejectedPlacement({ ...placement, publishedAt }), draft.checkedAt);
      setMessage(`Approved “${item.title}”. Saving for everyone…`);
    } catch (failure) { setError(failure.message); }
    finally { setBusyId(''); }
  }
  return <section className="rejected-review">
    <div className="rejected-review-header"><div className="rejected-review-status">{message && <p role="status" className="cms-message">{message}</p>}{draft && <p className="cms-help">Scrape completed {new Date(draft.checkedAt).toLocaleString('en-GB', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' })} · {pending.length} awaiting review</p>}{draft && !pending.length && <p role="status">No rejected stories awaiting review.</p>}</div><button type="button" className="cms-primary" onClick={refresh} disabled={loading}>Refresh</button></div>
    {loading && <p role="status">Loading rejected stories…</p>}
    {error && <p role="alert" className="rejected-review-error">{error}</p>}
    <div className="rejected-review-list">{pending.map(item => {
      const placement = { ...initialPlacement(config), ...placements[item.id] };
      const section = config.sections.find(entry => entry.id === placement.sectionId);
      const subsectionNames = new Set((section?.subsections || []).map(name => name.trim().toLocaleLowerCase()));
      const countries = [...new Set([...(MISCELLANEOUS_COUNTRIES[placement.subsection] || []), ...(config.customCountries?.[placement.subsection] || [])])]
        .filter(name => !subsectionNames.has(String(name).trim().toLocaleLowerCase()));
      const valid = validRejectedPlacement(section, { ...placement, publishedAt: placement.publishedAt || item.publishedAt }, countries);
      const href = /^https:\/\//i.test(item.url || '') ? item.url : '';
      const duplicate = duplicateReference(item, draft);
      return <article key={item.id} className="rejected-review-card">
        <DeleteReasonPicker title={item.title} editorialLearning={config.editorialLearning} buttonTitle="Delete story from review" disabled={Boolean(busyId)} onDelete={reason => { setConfig(current => dismissRejectedStory(recordEditorialRejection(current, item, reason), draft.checkedAt, item.id)); setMessage(`Deleted “${item.title}” from this review list. Reason: ${reason}.`); }}/>
        <h4>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{item.title}</a> : item.title}</h4>
        <p className="rejected-review-meta"><strong>{item.sourceName || 'Unknown agency'}</strong> · {duplicate ? <>Duplicate development; kept <a href={duplicate.url} target="_blank" rel="noopener noreferrer">{duplicate.sourceName}</a></> : displayRejectedReason(item.reason, item)}</p>
        <div className="cms-fields rejected-review-fields">
          <div className="rejected-review-selects">
            <label>Section<select value={placement.sectionId} onChange={event => updatePlacement(item.id, { sectionId: event.target.value, subsection: '', country: '' })}>{config.sections.filter(entry => entry.id !== 'Lead stories').map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
            <label>Subsection / country<select value={placement.subsection} onChange={event => updatePlacement(item.id, { subsection: event.target.value, country: '' })}><option value="">Choose subsection or country</option><option value={DIRECTLY_UNDER_SECTION}>Directly under section</option>{(section?.subsections || []).map(name => <option key={name} value={name}>{subsectionOptionLabel(name)}</option>)}</select></label>
            <label>Country / organisation<select value={placement.country} onChange={event => updatePlacement(item.id, { country: event.target.value })} disabled={section?.id !== 'Miscellaneous' || !placement.subsection || placement.subsection === DIRECTLY_UNDER_SECTION}><option value="">Directly under subsection</option>{countries.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          </div>
          <div className="rejected-review-details"><label>Publication date and time<input type="datetime-local" value={placement.publishedAt || (Number.isFinite(Date.parse(item.publishedAt)) ? new Date(item.publishedAt).toLocaleString('sv-SE', { timeZone: 'Europe/Vienna' }).replace(' ', 'T').slice(0, 16) : '')} onChange={event => updatePlacement(item.id, { publishedAt: event.target.value })}/></label><button type="button" className="cms-primary" disabled={!valid || !href || Boolean(busyId)} onClick={() => approve(item, placement)}>Approve</button></div>
        </div>
      </article>;
    })}</div>
  </section>;
}
