// Readable Markdown is broader than the existing draft / publish allowlist.
export function markdownPath(path) {
  return typeof path === 'string' && /\.(md|markdown)$/i.test(path) &&
    !/[\\\x00-\x1f]/.test(path) && path.split('/').every(s => s && s !== '.' && s !== '..');
}

export function markdownFiles(tree) {
  return tree.filter(item => item.type === 'blob' && item.mode !== '120000' && markdownPath(item.path))
    .map(item => item.path).sort((a, b) => a.localeCompare(b));
}

export function firstDocument(files) {
  return files.find(f => /^readme\.md$/i.test(f)) || files[0] || '';
}

export function documentLink(base, path) {
  return base + '&path=' + encodeURIComponent(path);
}

export function resolveMarkdownLink(href, current, base) {
  if (!base || /^(?:[a-z][\w+.-]*:|\/|#)/i.test(href)) return href;
  const [raw, hash] = href.split('#');
  try {
    const pieces = current.split('/').slice(0, -1);
    for (const part of decodeURIComponent(raw).split('/')) {
      if (part === '.') continue;
      if (part === '..') {
        if (!pieces.length) return '';
        pieces.pop();
      } else pieces.push(part);
    }
    const file = pieces.join('/');
    return markdownPath(file) ? documentLink(base, file) + (hash ? '#' + hash : '') : '';
  } catch { return ''; }
}

export function documentTree(files) {
  const root = { folders: new Map(), files: [] };
  for (const path of files) {
    let parent = root;
    for (const segment of path.split('/').slice(0, -1)) {
      if (!parent.folders.has(segment)) parent.folders.set(segment, { folders: new Map(), files: [] });
      parent = parent.folders.get(segment);
    }
    parent.files.push(path);
  }
  return root;
}
