import { projectNames, projectRepositoryFilter } from '@/lib/repository-reads';
import { REXILLAR_ORG } from '@/lib/rexillar';
import DocumentationDraft from '@/models/DocumentationDraft';
import GitHubRecord from '@/models/GitHubRecord';
import OrganizationDecision from '@/models/OrganizationDecision';
import OrganizationProject from '@/models/OrganizationProject';
import OrganizationTask from '@/models/OrganizationTask';
import WorkspaceMember from '@/models/WorkspaceMember';

export async function buildContextGraph({ repo, allowed, canEdit }) {
  const names = projectNames(allowed);
  const links = repo === 'rexillar_hq' && names.includes('rexillar_app') && !allowed.includes('rexillar_app')
    ? [repo, 'rexillar_app'] : [repo];
  const [projects, tasks, githubRecords, docs, decisions, members] = await Promise.all([
    OrganizationProject.find({ organization: REXILLAR_ORG, ...projectRepositoryFilter(allowed), $or: links.map(name => ({repositoryNames:name})) }).select('name identifier status health repositoryNames').lean(),
    OrganizationTask.find({ organization: REXILLAR_ORG }).select('projectId title status priority linkedGitHubUrl ownerGithubLogin').lean(),
    GitHubRecord.find({ org: REXILLAR_ORG, repository: repo, state: 'open' }).select('kind repository number title url assignees').limit(60).lean(),
    canEdit ? DocumentationDraft.find({ organization: REXILLAR_ORG, repository: repo }).select('repository filePath title status prNumber prUrl').lean() : [],
    OrganizationDecision.find({ organization: REXILLAR_ORG }).select('projectId title status linkedGitHubUrl').lean(),
    WorkspaceMember.find({ admissionStatus: 'ADMITTED' }).select('githubLogin role').lean(),
  ]);

  const linkedProjects = projects.filter(p => p.repositoryNames?.some(name => links.includes(name)) && p.repositoryNames.every(name => names.includes(name)));
  const linkedProjectIds = new Set(linkedProjects.map(p => String(p._id)));

  const edges = [];

  for (const proj of linkedProjects) {
    edges.push({
      from: { type: 'Repository', id: repo, label: `${REXILLAR_ORG}/${repo}` },
      to: { type: 'Project', id: String(proj._id), label: `${proj.identifier} · ${proj.name}`, href: `/hq/projects/${proj._id}` },
      relation: 'TRACKS_EXECUTION',
      provenance: 'verified',
    });
  }

  for (const task of tasks) {
    const pid = String(task.projectId);
    if (linkedProjectIds.has(pid)) {
      edges.push({
        from: { type: 'Project', id: pid },
        to: { type: 'Task', id: String(task._id), label: task.title, status: task.status, href: `/hq/projects/${pid}?task=${task._id}` },
        relation: 'CONTAINS_TASK',
        provenance: 'verified',
      });
    }
    if (linkedProjectIds.has(pid) && task.linkedGitHubUrl && (!repo || task.linkedGitHubUrl.includes(`/${repo}/`))) {
      edges.push({
        from: { type: 'Task', id: String(task._id), label: task.title },
        to: { type: 'GitHubWork', id: task.linkedGitHubUrl, label: task.linkedGitHubUrl, href: task.linkedGitHubUrl },
        relation: 'LINKED_GITHUB_RECORD',
        provenance: 'verified',
      });
    }
  }

  const repoRecords = githubRecords.filter(r => !repo || r.repository === repo);
  for (const rec of repoRecords) {
    edges.push({
      from: { type: 'Repository', id: rec.repository },
      to: {
        type: rec.kind === 'pull' ? 'PullRequest' : 'Issue',
        id: `${rec.repository}#${rec.number}`,
        label: `#${rec.number} · ${rec.title}`,
        href: rec.url,
      },
      relation: rec.kind === 'pull' ? 'HAS_OPEN_PR' : 'HAS_OPEN_ISSUE',
      provenance: 'verified',
    });
  }

  for (const doc of docs.filter(d => !repo || d.repository === repo)) {
    edges.push({
      from: { type: 'Repository', id: doc.repository },
      to: { type: 'Documentation', id: doc.filePath, label: doc.filePath, status: doc.status, href: '/hq/docs?repo=' + encodeURIComponent(repo) + '&path=' + encodeURIComponent(doc.filePath) },
      relation: 'DOCUMENTS_REPO',
      provenance: 'verified',
    });
  }

  for (const dec of decisions) {
    const matchesProject = dec.projectId && linkedProjectIds.has(String(dec.projectId));
    const matchesUrl = dec.linkedGitHubUrl && repo && dec.linkedGitHubUrl.includes(`/${repo}/`);
    if (matchesProject || (!dec.projectId && matchesUrl)) {
      edges.push({
        from: { type: 'Repository', id: repo },
        to: { type: 'Decision', id: String(dec._id), label: dec.title, status: dec.status, href: '/hq/decisions' },
        relation: 'GOVERNS_ARCHITECTURE',
        provenance: matchesProject || matchesUrl ? 'verified' : 'inferred',
      });
    }
  }

  return {
    organization: REXILLAR_ORG,
    repository: repo,
    generatedAt: new Date().toISOString(),
    counts: {
      projects: linkedProjects.length,
      tasks: tasks.filter(t => linkedProjectIds.has(String(t.projectId))).length,
      issues: repoRecords.filter(r => r.kind === 'issue').length,
      pulls: repoRecords.filter(r => r.kind === 'pull').length,
      docs: docs.filter(d => !repo || d.repository === repo).length,
      decisions: edges.filter(edge => edge.relation === 'GOVERNS_ARCHITECTURE').length,
      members: members.length,
    },
    edges,
  };
}
