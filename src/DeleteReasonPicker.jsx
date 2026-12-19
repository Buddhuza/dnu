import React, { useEffect, useRef, useState } from 'react';

export const DELETE_REASONS = [
  ['Not relevant', 'Country not covered in DNU, or unrelated to security or politics'],
  ['Wrong source', 'This source should not be used to cover this country'],
  ['Duplicate', 'Another story with similar or the same content exists in this DNU'],
  ['Already covered', 'Already reported in a previous update'],
  ['Outdated', 'Old news'],
  ['Video, audio - not printed material.', 'Video or audio rather than a printed article'],
  ['Opinion, analysis', 'Opinion or analytical piece, or feature article']
];

export default function DeleteReasonPicker({ title, onDelete, buttonClass = 'import-placement-delete', disabled = false, buttonTitle = 'Delete story' }) {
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
      <div className="delete-reason-options">{DELETE_REASONS.map(([reason, meaning]) => <button type="button" key={reason} title={meaning} aria-label={`${reason}: ${meaning}`} onClick={() => choose(reason)}>{reason}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); choose(customReason); }}><input aria-label="Other reason" placeholder="Enter your reason" maxLength={300} value={customReason} onChange={event => setCustomReason(event.target.value)}/><button type="submit" disabled={!customReason.trim()}>Delete</button></form>
    </div>}
  </div>;
}
