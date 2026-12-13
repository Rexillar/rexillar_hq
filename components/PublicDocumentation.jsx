'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useWorkspaceAccess } from './WorkspaceAccess';
import { documentLink, firstDocument, markdownFiles, markdownPath } from '@/lib/documentation';
import { publicJSON, loadPublicSection } from '@/lib/public-reader';
import DocumentBrowser, { useDocumentBase } from './DocumentBrowser';
import MarkdownViewer from './MarkdownViewer';
import { LoadingRows } from './WorkspaceLoading';

export default function PublicDocumentation({ repo }) {
  const { admitted } = useWorkspaceAccess();
  const requested = useSearchParams().get('path');
  const base = useDocumentBase(repo);
  const [index, setIndex] = useState(null);
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion(n => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    setIndex(null);
    setResult(null);
    publicJSON('/repos/Rexillar/' + encodeURIComponent(repo) + '/git/trees/HEAD', controller.signal)
      .then(tree => {
        if (!Array.isArray(tree.tree)) throw new Error('File list unavailable');
        if (!controller.signal.aborted) setIndex({ files: markdownFiles(tree.tree), incomplete: tree.truncated });
      })
      .catch(() => {
        if (!controller.signal.aborted) setIndex({ files: [], incomplete: true });
      });
    return () => controller.abort();
  }, [repo, version]);

  const path = requested || (index && (firstDocument(index.files) || (index.incomplete ? 'README.md' : '')));
  useEffect(() => {
    if (!index || !path) return;
    if (!markdownPath(path) || (!index.incomplete && !index.files.includes(path))) {
      setResult({ path, message: 'Document not found. Choose another file from the repository.' });
      return;
    }
    const controller = new AbortController();
    loadPublicSection(repo, 'docs', path, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ ...data, path });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, message: error.message });
    });
    return () => controller.abort();
  }, [index, path, repo]);
  if (!index) return <LoadingRows label="Finding documentation"/>;
  return <DocumentBrowser repo={repo} files={index.files} isPublic reload={reload} incomplete={index.incomplete} filePath={path}
    actions={admitted && path && <Link className="doc-tool" href={documentLink('/hq/docs?repo=' + encodeURIComponent(repo), path)} prefetch={false}>Open in HQ</Link>}>
    {result?.path !== path ? <LoadingRows label="Opening document"/> :
      result.message ? <p role="alert" className="text-sm text-zinc-300">{result.message} <button className="text-[#C8F65D]" onClick={reload}>Retry</button></p> :
      <div className="doc-reading"><MarkdownViewer content={result.text} base={base} filePath={path}/></div>}
  </DocumentBrowser>;
}
