'use client';

import { useRef } from 'react';

export default function SheetGrip({ dismiss }) {
  const start = useRef(null);
  function reset(event, allowClose) {
    if (start.current === null) return;
    const distance = event.clientY - start.current;
    start.current = null;
    event.currentTarget.parentElement.style.removeProperty('translate');
    if (allowClose && distance > 72) dismiss();
  }
  return <div className="rx-grip" aria-hidden="true"
    onPointerDown={event => {
      if (!event.isPrimary) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = event.clientY;
    }}
    onPointerMove={event => {
      if (start.current !== null && event.isPrimary) {
        event.currentTarget.parentElement.style.translate = '0 ' + Math.max(0, event.clientY - start.current) + 'px';
      }
    }}
    onPointerCancel={event => reset(event, false)}
    onPointerUp={event => reset(event, true)}/>;
}
