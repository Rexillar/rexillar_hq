'use client';

import { useState } from 'react';

const LANE_COLORS = ['#818CF8', '#38BDF8', '#C8F65D', '#34D399', '#F472B6', '#FBBF24'];
export const ROW_H = 52;
const LANE_W = 18;

export function computeDag(commits) {
  const activeLanes = [];
  const rowBySha = new Map(commits.map((c, idx) => [c.sha, idx]));

  const nodes = commits.map((commit, row) => {
    let lane = activeLanes.indexOf(commit.sha);
    if (lane === -1) {
      const empty = activeLanes.indexOf(null);
      if (empty !== -1) {
        lane = empty;
        activeLanes[lane] = commit.sha;
      } else {
        lane = activeLanes.length;
        activeLanes.push(commit.sha);
      }
    }

    const primaryParent = commit.parents[0] || null;
    activeLanes[lane] = primaryParent;

    for (let i = 1; i < commit.parents.length; i++) {
      const parentSha = commit.parents[i];
      if (!activeLanes.includes(parentSha)) {
        const empty = activeLanes.indexOf(null);
        if (empty !== -1) activeLanes[empty] = parentSha;
        else activeLanes.push(parentSha);
      }
    }

    return { ...commit, row, lane };
  });

  const laneBySha = new Map(nodes.map(n => [n.sha, n.lane]));
  const edges = [];
  for (const node of nodes) {
    for (const pSha of node.parents) {
      const pRow = rowBySha.get(pSha);
      const pLane = laneBySha.get(pSha);
      if (pRow !== undefined && pLane !== undefined) {
        edges.push({
          id: `${node.sha}-${pSha}`,
          x1: 14 + node.lane * LANE_W,
          y1: node.row * ROW_H + ROW_H / 2,
          x2: 14 + pLane * LANE_W,
          y2: pRow * ROW_H + ROW_H / 2,
          color: LANE_COLORS[node.lane % LANE_COLORS.length],
        });
      }
    }
  }

  const maxLane = Math.max(1, ...nodes.map(n => n.lane + 1));
  return { nodes, edges, width: 28 + maxLane * LANE_W };
}

export function CommitGraph({ dag }) {
  return (<svg role="img" aria-label="Commit graph" viewBox={`0 0 ${dag.width} ${dag.nodes.length * ROW_H}`} preserveAspectRatio="none" width={Math.min(dag.width, 110)} height={dag.nodes.length * ROW_H} className="pointer-events-none absolute left-0 top-0">
      {dag.edges.map(edge => {
        const midY = (edge.y1 + edge.y2) / 2;
        return (
          <path
            key={edge.id}
            d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
            fill="none"
            stroke={edge.color}
            strokeWidth={1.75}
            strokeOpacity={0.75}
          />
        );
      })}
      {dag.nodes.map(node => (
        <circle
          key={node.sha}
          cx={14 + node.lane * LANE_W}
          cy={node.row * ROW_H + ROW_H / 2}
          r={4.5}
          fill={LANE_COLORS[node.lane % LANE_COLORS.length]}
          stroke="#0C0D10"
          strokeWidth={1.5}
        />
      ))}
    </svg>);
}

export function PublicCommits({ commits }) {
  const [selected, setSelected] = useState('');
  if (!commits.length) return <p>No commits yet.</p>;
  const dag = computeDag(commits.map(c => ({...c, parents:(c.parents || []).map(p => p.sha)})));
  const current = commits.find(c => c.sha === selected);
  return <section aria-label="Git history">
    <h2 className="mb-3 font-semibold">Commit graph</h2>
    {current && <article className="mb-3 rounded-lg border border-white/10 p-3">
      <p className="whitespace-pre-wrap break-words text-sm">{current.commit.message}</p>
      <a className="text-sm text-lime-300" href={current.html_url}>View commit on GitHub</a>
    </article>}
    <div className="relative min-w-0">
      <CommitGraph dag={dag}/>
      <ol>{dag.nodes.map(c => <li key={c.sha} style={{height:ROW_H,paddingLeft:Math.min(dag.width,110)}}>
        <button type="button" aria-pressed={selected === c.sha} onClick={() => setSelected(selected === c.sha ? '' : c.sha)}
          className="block h-full w-full min-w-0 rounded px-1 text-left text-sm hover:bg-white/5 aria-pressed:bg-white/10">
          <span className="block truncate">{c.commit.message.split('\n')[0]}</span>
          <span className="block truncate text-xs text-zinc-400">{c.sha.slice(0,7)} · {c.author?.login || c.commit.author?.name}{c.parents.length > 1 ? ' · Merge' : ''}</span>
        </button>
      </li>)}</ol>
    </div>
  </section>;
}
