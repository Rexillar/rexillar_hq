// This cache contains normalized text only. Authorization and path membership are checked
// against a fresh HEAD tree on every query. No client can supply a blob ID.
const warm = new Map();
const pending = new Map();
async function textFor(key, item, fetchBlob) {
  const cached = warm.get(key);
  if (cached?.expires > Date.now()) return cached.text;
  if (pending.has(key)) return pending.get(key);
  const read = (async () => {
    const blob = await fetchBlob(item.sha);
    if (blob?.encoding !== 'base64' || blob.size > 200000 || blob.sha !== item.sha) throw new Error('Invalid blob');
    const text = Buffer.from(blob.content, 'base64').toString('utf8').toLowerCase();
    if (warm.size >= 160) warm.delete(warm.keys().next().value);
    warm.set(key,{text,expires:Date.now()+300000});
    return text;
  })();
  pending.set(key,read);
  try { return await read; } finally { pending.delete(key); }
}

export async function searchBatch(files, scope, needle, offset, fetchBlob) {
  const batch = files.slice(offset,offset+30);
  const matches = [];
  let next = 0, skipped = 0;
  async function worker() {
    while (next < batch.length) {
      const entry = batch[next++];
      if (entry.size > 200000) { skipped++; continue; }
      try {
        const text = await textFor(scope + ':' + entry.sha, entry, fetchBlob);
        if (text.includes(needle)) matches.push(entry.path);
      } catch { skipped++; }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return {matches, skipped, cursor:offset+batch.length, total:files.length};
}
