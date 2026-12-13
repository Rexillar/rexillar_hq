import { readableRepositories } from '@/lib/repository-reads';

// An outage must never expand scope. The project filter requires every link to be readable.
export async function projectScope(session, organization) {
  try {
    return { repositories: await readableRepositories(session, organization), unavailable: false };
  } catch (error) {
    if (error.status !== 503) throw error;
    return { repositories: [], unavailable: true };
  }
}
