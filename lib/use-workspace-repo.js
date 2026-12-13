'use client';

import { useState } from 'react';

export default function useWorkspaceRepo() {
  // Repository pages mount after the workspace membership check.
  const [repo, setRepo] = useState(() => {
    const name = typeof window !== 'undefined' && new URLSearchParams(location.search).get('repo');
    return name && /^[\w.-]{1,100}$/.test(name) && name !== '.' && name !== '..' ? name : 'rexillar_app';
  });
  return [repo, name => {
    const url = new URL(location.href);
    url.searchParams.set('repo', name);
    history.replaceState(null, '', url);
    setRepo(name);
  }];
}
