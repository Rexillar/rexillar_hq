'use client';

import { useEffect, useRef } from 'react';

export function useRoomUpdates(room, enabled, refresh) {
  useEffect(() => {
    if (!enabled) return;
    let source, timer;
    const clear = () => {
      const current = source;
      source = null;
      current?.close();
      clearTimeout(timer);
      clearInterval(timer);
    };
    function fallback() {
      clear();
      if (document.hidden) return;
      refresh();
      timer = setInterval(() => { if (!document.hidden) refresh(); }, 1500);
    }
    function connect() {
      clear();
      if (document.hidden) return;
      if (!window.EventSource) return fallback();
      const connection = new EventSource('/api/rexillar/messages?channel=' + encodeURIComponent(room) + '&watch=1');
      source = connection;
      connection.onmessage = ({data}) => {
        if (source !== connection) return;
        if (data === 'rotate') {
          clear();
          timer = setTimeout(connect, 300);
        } else if (data === 'fallback') fallback();
        else refresh();
      };
      connection.onerror = () => { if (source === connection) fallback(); };
    }
    connect();
    document.addEventListener('visibilitychange',connect);
    window.addEventListener('online',connect);
    return () => {
      clear();
      document.removeEventListener('visibilitychange',connect);
      window.removeEventListener('online',connect);
    };
  },[enabled, refresh, room]);
}

export function useRoomDraft(account, room, key, draft, restore) {
  const loaded = useRef('');
  useEffect(() => {
    if (!account) return;
    const id = 'hq:draft:' + account + ':' + room + ':' + key;
    try {
      if (loaded.current !== id) {
        loaded.current = id;
        const saved = JSON.parse(sessionStorage.getItem(id) || 'null');
        if (saved?.expires > Date.now() && !draft.body && !draft.tag) {
          restore(saved);
          return;
        }
      }
      if (!draft.body && !draft.tag) sessionStorage.removeItem(id);
      else sessionStorage.setItem(id, JSON.stringify({...draft, expires: Date.now()+12*3600000}));
    } catch { /* In-memory drafts still work when storage is disabled. */ }
  }, [account,room,key,draft,restore]);
}
