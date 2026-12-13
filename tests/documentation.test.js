import { it, expect } from 'vitest';
import { firstDocument, markdownFiles, markdownPath, documentTree, resolveMarkdownLink } from '@/lib/documentation';
import { publicPath } from '@/lib/github-public';
import { validateDocPath } from '@/lib/docs-path';

it('finds repository Markdown and keeps the narrower publish boundary', () => {
  const tree = ['Guide.md','README.md','docs/sub dir/notes.MD','lib/help.markdown','src/code.ts'].map(path => ({ type:'blob',path }));
  tree.push({type:'tree',path:'folder.md'},{type:'blob',path:'link.md',mode:'120000'});
  const files = markdownFiles(tree);
  expect(files).toHaveLength(4);
  expect(firstDocument(files)).toBe('README.md');
  expect(firstDocument(['Guide.md'])).toBe('Guide.md');
  expect(firstDocument([])).toBe('');
  expect(documentTree(files).folders.get('docs').folders.get('sub dir').files).toEqual(['docs/sub dir/notes.MD']);
  expect(validateDocPath('Guide.md')).toBeNull();
  for (const path of ['../a.md','/a.md','a//b.md','src/code.ts','bad\\path.md']) expect(markdownPath(path)).toBe(false);
});

it('resolves relative links inside the same repository and rejects escaping paths', () => {
  const base = '/explore/docs?repo=example';
  expect(resolveMarkdownLink('../Guide%201.md#setup','docs/README.md',base)).toBe(base+'&path=Guide%201.md#setup');
  expect(resolveMarkdownLink('../../escape.md','docs/README.md',base)).toBe('');
});

it('allows only the fixed recursive default tree on the public reader', () => {
  const route = path => publicPath(('repos/Rexillar/app/git/'+path).split('/'),new URLSearchParams());
  expect(route('trees/HEAD')).toBe('/repos/Rexillar/app/git/trees/HEAD?recursive=1');
  expect(route('trees/private')).toBeNull();
  expect(route('refs/heads')).toBeNull();
});
