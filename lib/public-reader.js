const root = '/api/rexillar/public';
let retryAt = 0;
function retryMessage() {
  return 'GitHub is rate limited. Retry after ' + new Date(retryAt).toLocaleTimeString() + '.';
}

export const sections = {
  architecture: 'Architecture', git: 'Git history', docs: 'Documentation', issues: 'Issues',
  pulls: 'Pull requests', releases: 'Releases', contributors: 'Contributors', branches: 'Branches',
};

export async function publicJSON(path, signal) {
  if (Date.now() < retryAt) throw new Error(retryMessage());
  const response = await fetch(root + path.replace(/\/$/, ''), { signal, credentials: 'same-origin' });
  if (response.status === 429) {
    const data = await response.json().catch(() => ({}));
    retryAt = Number(data.retryAt) || Date.now() + 60000;
    throw new Error(retryMessage());
  }
  if (response.status === 401) throw new Error('Your session expired. Sign in again.');
  if (!response.ok) throw new Error('This public GitHub resource is unavailable.');
  return response.json();
}

export async function loadPublicSection(repo, section, path, signal) {
  if (!/^[\w.-]+$/.test(repo) || repo === '.' || repo === '..') throw new Error('Invalid repository.');
  const base = '/repos/Rexillar/' + encodeURIComponent(repo);
  if (section === 'architecture' || section === 'docs') {
    const segments = path ? path.split('/') : [];
    if (segments.some(s => !s || s === '.' || s === '..')) throw new Error('Invalid file path.');
    const suffix = section === 'docs' && (!path || path === 'README.md') ? '/readme' : '/contents/' + segments.map(encodeURIComponent).join('/');
    const item = await publicJSON(base + suffix, signal);
    if (Array.isArray(item)) return { files: item.filter(f => ['dir','file'].includes(f.type)).sort((a,b) => Number(b.type === 'dir') - Number(a.type === 'dir') || a.name.localeCompare(b.name)) };
    if (item.encoding !== 'base64' || item.size > 200000) return { message: 'This file is too large to preview or is unavailable as text.' };
    const bytes = Uint8Array.from(atob(item.content), c => c.charCodeAt(0));
    if (bytes.includes(0)) return { message: 'Binary file. Text preview unavailable.' };
    return { text: new TextDecoder().decode(bytes), filename: item.path };
  }
  const paths = { git: 'commits', issues: 'issues', pulls: 'pulls', releases: 'releases', contributors: 'contributors', branches: 'branches' };
  if (!Object.hasOwn(paths, section)) throw new Error('Unknown public view.');
  const data = await publicJSON(base + '/' + paths[section] + '?per_page=50', signal);
  if (section === 'git') return { commits: data };
  return { rows: data.filter(row => section !== 'issues' || !row.pull_request).map(row => ({
    id: row.id || row.sha || row.name, title: row.title || row.commit?.message?.split('\n')[0] || row.name || row.tag_name || row.login,
    detail: row.body || row.commit?.message || row.commit?.sha || (row.contributions ? row.contributions + ' contributions' : ''),
    meta: row.number ? '#' + row.number : row.sha?.slice(0, 7),
  })) };
}

// Only anonymous GitHub metadata is shared between views. No membership or private data.
let publicList;
let expiresAt = 0;
export function publicRepositories() {
  if (publicList && Date.now() < expiresAt) return publicList;
  expiresAt = Infinity;
  const signal = AbortSignal.timeout(10000);
  publicList = (async () => {
    const repos = [];
    for (let page = 1; ; page++) {
      const batch = await publicJSON('/orgs/Rexillar/repos?type=public&per_page=100&page=' + page, signal);
      repos.push(...batch.filter(r => r.private === false && r.owner?.login?.toLowerCase() === 'rexillar'));
      if (batch.length < 100) break;
    }
    expiresAt = Date.now() + 60000;
    return repos;
  })().catch(error => {
    publicList = undefined;
    expiresAt = 0;
    throw error;
  });
  return publicList;
}
