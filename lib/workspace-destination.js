// Never return a different origin, an auth endpoint or a protocol-relative URL.
export function workspaceDestination(value) {
  const home = '/hq/home';
  if (typeof value !== 'string' || value.length > 2048 || !/^\/(hq|team|personal|account|explore|rexillar)(?:[/?#]|$)/.test(value)) return home;
  try {
    const url = new URL(value, 'https://workspace.invalid');
    if (url.origin !== 'https://workspace.invalid' || /[\\\x00-\x1f]|%2f|%5c/i.test(url.pathname) ||
        !/^\/(hq|team|personal|account|explore|rexillar)(?:\/|$)/.test(url.pathname)) return home;
    return url.pathname + url.search + url.hash;
  } catch { return home; }
}

export function signInPath(value) {
  const next = workspaceDestination(value);
  return next === '/hq/home' ? '/login' : '/login?next=' + encodeURIComponent(next);
}
