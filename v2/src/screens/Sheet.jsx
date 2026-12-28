import { useEffect, useRef } from 'react';
export const Icon = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const LEFT = 'M15 5l-7 7 7 7', RIGHT = 'M9 5l7 7-7 7', CROSS = 'M6 6l12 12M18 6L6 18', PENCIL = 'M4 20h4L19 9l-4-4L4 16v4z';
/* the browser's own dialog: it holds focus, closes on Escape and gives focus back */
export function Sheet({ title, onClose, children }) {
  const el = useRef();
  useEffect(() => { const d = el.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={el} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === el.current) onClose(); }}>
    <div className="sheet"><header><h2>{title}</h2><button type="button" className="x" aria-label="Close" onClick={onClose}><Icon d={CROSS} /></button></header>{children}</div>
  </dialog>;
}
