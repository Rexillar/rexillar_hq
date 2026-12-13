// OAuth app authentication can only read public data. Never use an installation or user token here.
export function publicAuth() {
  const id = process.env.GITHUB_OAUTH_CLIENT_ID;
  const secret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
  return id && secret ? { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64') } : {};
}

export function publicPath(parts, query) {
  if (parts.join('/') === 'orgs/Rexillar/repos') {
    const page = query.get('page') || '1';
    return /^[1-9]\d{0,3}$/.test(page) ? '/orgs/Rexillar/repos?type=public&per_page=100&page=' + page : null;
  }
  const [root, owner, repo, resource, ...files] = parts;
  if (root !== 'repos' || owner !== 'Rexillar' || !repo || !/^[\w.-]+$/.test(repo) || /^\.{1,2}$/.test(repo)) return null;
  const base = '/repos/Rexillar/' + repo + '/';
  if (resource === 'contents') {
    if (files.some(f => !f || f === '.' || f === '..' || /[\/\\\x00]/.test(f))) return null;
    return base + 'contents/' + files.map(encodeURIComponent).join('/');
  }
  if (resource === 'git' && files.join('/') === 'trees/HEAD' && files.length === 2) return base + 'git/trees/HEAD?recursive=1';
  if (files.length) return null;
  if (resource === 'readme') return base + resource;
  return ['commits','issues','pulls','branches','contributors','releases'].includes(resource)
    ? base + resource + '?per_page=50' : null;
}

const pending = new Map();
let retryAt = 0;
export async function publicRead(path) {
  if (retryAt > Date.now()) return {status:429, data:{retryAt}};
  if (pending.has(path)) return pending.get(path);
  const request = (async () => {
    const response = await fetch('https://api.github.com' + path, {
      headers: { ...publicAuth(), Accept:'application/vnd.github+json', 'User-Agent':'REXILLAR-HQ' },
      redirect:'error', signal:AbortSignal.timeout(10000), cache:'no-store'
    });
    const remaining = response.headers.get('x-ratelimit-remaining');
    const delay = Number(response.headers.get('retry-after'));
    if (response.status === 429 || (response.status === 403 && (remaining === '0' || delay > 0))) {
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
      retryAt = Math.max(Date.now() + (delay || 1) * 1000, remaining === '0' && reset || Date.now() + (delay || 60) * 1000);
      return {status:429, data:{retryAt}};
    }
    if (!response.ok) return {status:response.status, data:{}};
    const data = await response.json();
    if (path.startsWith('/orgs/')) {
      if (!Array.isArray(data)) throw new Error('Invalid GitHub response');
      return {status:200, data:data.filter(r => r.private === false && r.owner?.login?.toLowerCase() === 'rexillar')};
    }
    return {status:200, data};
  })();
  pending.set(path, request);
  try { return await request; } finally { pending.delete(path); }
}
