import React, { useState } from 'react';

export default function LearnedDecisions({ config, setConfig }) {
  const [search, setSearch] = useState('');
  const reasonCounts = Object.entries((config.editorialLearning || []).reduce((counts, rule) => {
    if (rule.action === 'reject' && rule.reason) counts[rule.reason] = (counts[rule.reason] || 0) + 1;
    return counts;
  }, {})).sort((a, b) => b[1] - a[1]);
  const rules = [...(config.editorialLearning || [])].reverse().filter(rule =>
    [rule.title, rule.sourceName, rule.action, rule.sectionId, rule.subsection, rule.country, rule.reason]
      .some(value => String(value || '').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())));
  return <section className="rejected-learned-rules">
    <h3>Learned editorial decisions ({config.editorialLearning?.length || 0})</h3>
    <p className="cms-help">These shared decisions guide future scrapes and imports. Forget a decision to stop applying it. This does not remove an already published story.</p>
    {reasonCounts.length > 0 && <p className="cms-help">Deletion reasons: {reasonCounts.map(([reason, count]) => `${reason} (${count})`).join(' · ')}</p>}
    <input type="search" className="cms-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search headline, agency or placement" aria-label="Search learned decisions"/>
    {search && <p className="cms-help">{rules.length} matching decisions</p>}
    {rules.map(rule => <div className="rejected-learned-rule" key={`${rule.url}-${rule.at}`}>
      <span><strong>{rule.origin === 'add' ? 'Added topic' : rule.action === 'approve' ? 'Approved' : 'Excluded'}</strong> · {rule.sourceName || 'Unknown agency'} · {rule.title}{rule.action === 'approve' ? ` → ${rule.sectionId} / ${rule.subsection}${rule.country ? ` / ${rule.country}` : ''}` : rule.reason ? ` · ${rule.reason}` : ''}</span>
      <button type="button" className="cms-danger" onClick={() => setConfig(current => ({ ...current, editorialLearning: current.editorialLearning.filter(item => item.url !== rule.url) }))}>Forget rule</button>
    </div>)}
  </section>;
}
