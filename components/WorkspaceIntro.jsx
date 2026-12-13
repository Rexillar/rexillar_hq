import { GitBranch, LockKeyhole } from 'lucide-react';

export default function WorkspaceIntro({ personal, title, children, action }) {
  const Icon = personal ? LockKeyhole : GitBranch;
  return <header className="rx-intro">
    <div className="rx-kicker"><Icon size={14}/>{personal ? 'Only you' : 'REXILLAR HQ'}</div>
    <h1>{title}</h1>
    <p>{children}</p>
    {action}
    <svg viewBox="0 0 280 155" aria-hidden="true" fill="none" className="rx-branches">
      <defs><pattern id="points" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="1" fill="#88978e" opacity=".46"/></pattern></defs>
      <rect width="280" height="155" fill="url(#points)"/>
      <g strokeWidth="2" strokeLinecap="round">
        <path d="M7 147L133 21H273 M49 147L105 91Q119 77 133 77H189L259 7 M119 147L175 91H273" stroke="#434d49"/>
        <path d="M7 119H63Q77 119 91 105L133 63Q147 49 161 49H203L245 7" stroke="#c8f65d"/>
        <path d="M91 105H161L189 133H273" stroke="#788879"/>
        {[[63,119],[133,63],[203,49]].map(([x,y])=><circle key={x} cx={x} cy={y} r="5.5" fill="#151a17" stroke="#c8f65d"/>)}
        <circle cx="203" cy="49" r="14" fill="#c8f65d" opacity=".13"/>
        <circle cx="189" cy="133" r="5" stroke="#788879" fill="#151a17"/>
      </g>
    </svg>
  </header>;
}
