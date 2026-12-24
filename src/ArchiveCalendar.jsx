import React, { useState } from 'react';

const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const pad = value => String(value).padStart(2, '0');

export default function ArchiveCalendar({ archives, onView, onUnarchive, onDelete }) {
  const first = archives[0]?.edition_date || new Date().toISOString().slice(0, 10);
  const [month, setMonth] = useState(first.slice(0, 7));
  const [selected, setSelected] = useState('');
  const [year, monthNumber] = month.split('-').map(Number);
  const archiveByDate = new Map(archives.map(item => [item.edition_date, item]));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const moveMonth = delta => setMonth(new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7));
  const moveYear = delta => setMonth(`${year + delta}-${pad(monthNumber)}`);
  const chosen = archiveByDate.get(selected);
  return <div className="archive-calendar">
    <div className="archive-calendar-navigation">
      <div className="archive-calendar-step"><button type="button" aria-label="Previous year" onClick={() => moveYear(-1)}>‹</button><strong>{year}</strong><button type="button" aria-label="Next year" onClick={() => moveYear(1)}>›</button></div>
      <div className="archive-calendar-step"><button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button><strong>{monthLabel.format(new Date(Date.UTC(year, monthNumber - 1, 1)))}</strong><button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>›</button></div>
    </div>
    <div className="archive-calendar-grid" role="grid" aria-label={`${monthLabel.format(new Date(Date.UTC(year, monthNumber - 1, 1)))} ${year} archived editions`}>
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span className="archive-calendar-weekday" key={day}>{day}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`}/>)}
      {Array.from({ length: days }, (_, index) => {
        const date = `${month}-${pad(index + 1)}`;
        const archive = archiveByDate.get(date);
        return <button type="button" key={date} className={date === selected ? 'is-selected' : ''} disabled={!archive} aria-label={`${date}${archive ? ' archived edition' : ', no archived edition'}`} aria-pressed={archive ? date === selected : undefined} onClick={() => setSelected(date)}>{index + 1}</button>;
      })}
    </div>
    {chosen && <div className="archive-calendar-actions"><strong>{new Date(`${selected}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</strong><div><button type="button" onClick={() => onView(selected)}>View</button><button type="button" disabled={!chosen.locked} onClick={() => onUnarchive(selected)}>Unarchive</button><button type="button" className="cms-danger" onClick={() => onDelete(selected)}>Delete</button></div></div>}
    {!archives.length && <p>No archived editions yet.</p>}
  </div>;
}
