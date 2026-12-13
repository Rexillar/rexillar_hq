'use client';

import { WorkspaceAccess } from './WorkspaceAccess';
import AppShell from './AppShell';

export function LoadingRows({ label = 'Loading content' }) {
  return <div className="space-y-4 py-4 motion-safe:animate-pulse" role="status" aria-label={label}>
    {[75,52,65].map(width=><div aria-hidden="true" className="flex items-center gap-3" key={width}>
      <div className="h-9 w-9 shrink-0 rounded-full bg-white/10"/>
      <div className="flex-1 space-y-2">
        <div className="h-3 rounded bg-white/10" style={{width:width+'%'}}/>
        <div className="h-2 w-1/3 rounded bg-white/5"/>
      </div>
    </div>)}
  </div>;
}

export default function WorkspaceLoading({ title = 'Rexillar', problem, retry }) {
  return <WorkspaceAccess.Provider value={{ admitted: false }}><AppShell publicView>
    <main className="rx-page">
      <h1>{title}</h1>
      {problem ? <div className="rx-muted" role="alert">
        <p>{problem}</p>
        <button className="rx-link" onClick={retry}>Try again</button>
      </div> : <LoadingRows label={'Loading ' + title}/>}
    </main>
  </AppShell></WorkspaceAccess.Provider>;
}
