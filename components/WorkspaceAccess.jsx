'use client';

import { createContext, useContext, useEffect, useState } from 'react';

export const WorkspaceAccess = createContext(null);

export function useWorkspaceAccess() {
  const inherited = useContext(WorkspaceAccess);
  const [access, setAccess] = useState(null);
  useEffect(() => {
    if (inherited) return;
    const controller = new AbortController();
    fetch('/api/hq/access', { cache: 'no-store', signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(value => { if (!controller.signal.aborted) setAccess(value); })
      .catch(() => {});
    return () => controller.abort();
  }, [inherited]);
  return inherited || access || {};
}
