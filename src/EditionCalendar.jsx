import React, { useState } from 'react';

export default function EditionCalendar({ dates, currentDate, liveDate, onSelect, onClose }) {
  const [month, setMonth] = useState((currentDate || liveDate || dates[0] || new Date().toISOString().slice(0, 10)).slice(0, 7));
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const available = new Set([...dates, liveDate].filter(Boolean));
  const changeMonth = delta => setMonth(new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7));
  const years = Array.from({ length: Math.max(4, new Date().getFullYear() - Math.min(year, Number(dates.at(-1)?.slice(0, 4) || year)) + 2) }, (_, index) => new Date().getFullYear() + 1 - index);
  return <div className="edition-calendar" role="dialog" aria-label="Calendar">
    <div className="edition-calendar-bar"><button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}>‹</button><select aria-label="Month" value={monthNumber} onChange={event => setMonth(`${year}-${String(event.target.value).padStart(2, '0')}`)}>{Array.from({ length: 12 }, (_, index) => <option value={index + 1} key={index}>{new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(Date.UTC(2020, index, 1)))}</option>)}</select><select aria-label="Year" value={year} onChange={event => setMonth(`${event.target.value}-${String(monthNumber).padStart(2, '0')}`)}>{years.map(value => <option key={value}>{value}</option>)}</select><button type="button" aria-label="Next month" onClick={() => changeMonth(1)}>›</button></div>
    <div className="edition-calendar-grid">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <span className="edition-calendar-weekday" key={index}>{day}</span>)}{Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`}/>)}{Array.from({ length: days }, (_, index) => { const date = `${month}-${String(index + 1).padStart(2, '0')}`; return <button type="button" key={date} className={date === currentDate ? 'selected' : ''} disabled={!available.has(date)} title={date === liveDate ? 'Open current working edition' : available.has(date) ? `Open ${date}` : 'No saved edition'} onClick={() => { onSelect(date === liveDate ? '' : date); onClose(); }}>{index + 1}</button>; })}</div>
    <button className="edition-calendar-close" type="button" onClick={onClose}>Close</button>
  </div>;
}
