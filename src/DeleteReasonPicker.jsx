import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DELETE_REASONS, orderedDeleteReasons } from './deleteReasonOrder.js';
import { reasonPickerPosition } from './reasonPickerPosition.js';

export { DELETE_REASONS };

export default function DeleteReasonPicker({ title, onDelete, editorialLearning = [], buttonClass = 'import-placement-delete', disabled = false, buttonTitle = 'Delete story' }) {
  const [open, setOpen] = useState(false);
  const [customReason, setCustomReason] = useState('');
  const [position, setPosition] = useState(null);
  const root = useRef(null);
  const button = useRef(null);
  const popover = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!button.current || !popover.current) return;
      const visual = window.visualViewport;
      const viewport = visual
        ? { left: visual.offsetLeft, top: visual.offsetTop, width: visual.width, height: visual.height }
        : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      const next = reasonPickerPosition(button.current.getBoundingClientRect(), popover.current.getBoundingClientRect(),
        viewport, window.matchMedia('(max-width:700px)').matches);
      setPosition(current => current?.left === next.left && current?.top === next.top ? current : next);
    };
    const closeOutside = event => {
      if (!root.current?.contains(event.target) && !popover.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    place();
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
    };
  }, [open]);
  const choose = reason => {
    const value = reason.trim();
    if (!value) return;
    onDelete(value);
    setOpen(false);
    setCustomReason('');
  };
  return <div className={`delete-reason-control ${open ? 'is-open' : ''}`} ref={root}>
    <button ref={button} type="button" className={buttonClass} aria-label={`Delete story: ${title}`} aria-expanded={open} title={buttonTitle} disabled={disabled} onClick={() => { setPosition(null); setOpen(value => !value); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6"/></svg></button>
    {open && createPortal(<div ref={popover} className="delete-reason-popover is-portaled" role="group" aria-label={`Reason for deleting ${title}`} style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }} onClick={event => event.stopPropagation()}>
      <p>Why delete this story?</p>
      <div className="delete-reason-options">{orderedDeleteReasons(editorialLearning).map(([reason, meaning]) => <button type="button" key={reason} title={meaning} aria-label={`${reason}: ${meaning}`} onClick={() => choose(reason)}>{reason}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); choose(customReason); }}><input aria-label="Other reason" placeholder="Enter your reason" size={1} maxLength={300} value={customReason} onChange={event => setCustomReason(event.target.value)}/><button type="submit" disabled={!customReason.trim()}>Delete</button></form>
    </div>, root.current?.closest('.app-shell') || document.body)}
  </div>;
}
