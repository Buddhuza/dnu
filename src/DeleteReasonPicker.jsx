import React, { useEffect, useRef, useState } from 'react';
import { DELETE_REASONS, orderedDeleteReasons } from './deleteReasonOrder.js';

export { DELETE_REASONS };

export default function DeleteReasonPicker({ title, onDelete, editorialLearning = [], buttonClass = 'import-placement-delete', disabled = false, buttonTitle = 'Delete story' }) {
  const [open, setOpen] = useState(false);
  const [customReason, setCustomReason] = useState('');
  const root = useRef(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);
  const choose = reason => {
    const value = reason.trim();
    if (!value) return;
    onDelete(value);
    setOpen(false);
    setCustomReason('');
  };
  return <div className={`delete-reason-control ${open ? 'is-open' : ''}`} ref={root}>
    <button type="button" className={buttonClass} aria-label={`Delete story: ${title}`} aria-expanded={open} title={buttonTitle} disabled={disabled} onClick={() => setOpen(value => !value)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6"/></svg></button>
    {open && <div className="delete-reason-popover" role="group" aria-label={`Reason for deleting ${title}`} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } }}>
      <p>Why delete this story?</p>
      <div className="delete-reason-options">{orderedDeleteReasons(editorialLearning).map(([reason, meaning]) => <button type="button" key={reason} title={meaning} aria-label={`${reason}: ${meaning}`} onClick={() => choose(reason)}>{reason}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); choose(customReason); }}><input aria-label="Other reason" placeholder="Enter your reason" size={1} maxLength={300} value={customReason} onChange={event => setCustomReason(event.target.value)}/><button type="submit" disabled={!customReason.trim()}>Delete</button></form>
    </div>}
  </div>;
}
