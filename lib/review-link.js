export function reviewLink(value) {
  if (typeof value !== 'string') return null;
  const match = /^(?:https:\/\/github\.com\/rexillar\/([\w.-]{1,100})\/(commit|issues|pull)\/([\da-f]+)\/?(?:[?#][^\s]*)?|([\w.-]{1,100})@([\da-f]{7,40}))$/i.exec(value.trim());
  if (!match) return null;
  const repo = match[1] || match[4];
  const kind = match[2]?.toLowerCase() || 'commit';
  const id = (match[3] || match[5]).toLowerCase();
  if (repo === '.' || repo === '..' || !(kind === 'commit' ? /^[a-f0-9]{7,40}$/ : /^[1-9]\d{0,11}$/).test(id)) return null;
  return { repo, kind, id, url: 'https://github.com/Rexillar/' + repo + '/' + kind + '/' + id };
}

export function commitSummary(detail) {
  const files = detail.files || [];
  return {
    title: detail.commit.message.split('\n')[0].slice(0, 180),
    additions: detail.stats.additions, deletions: detail.stats.deletions,
    paths: [...files].sort((a,b) => b.changes - a.changes).slice(0, 3).map(file => file.filename),
  };
}
