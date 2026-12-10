/**
 * POST /api/update  - start the "Update travel data" GitHub Action.
 *
 * Uses the same Vercel environment variables as /api/track. GITHUB_TOKEN also
 * needs "Actions: Read and write" on the repo.
 */
import type { APIRoute } from 'astro';
import { env, familyCodeMatches, githubHeaders, json } from '../../lib/api';

export const prerender = false;

const WORKFLOW = 'update-data.yml';

export const POST: APIRoute = async ({ request }) => {
  const FAMILY_CODE = env('FAMILY_CODE');
  const TOKEN = env('GITHUB_TOKEN');
  const REPO = env('GITHUB_REPO');
  if (!FAMILY_CODE || !TOKEN || !REPO) return json({ error: 'Updating is not set up yet (missing Vercel settings).' }, 503);

  let body: { familyCode?: string };
  try {
    body = (await request.json()) as { familyCode?: string };
  } catch {
    return json({ error: 'Bad request.' }, 400);
  }
  if (!familyCodeMatches(body?.familyCode, FAMILY_CODE)) return json({ error: 'That family code is not right.' }, 401);

  const base = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`;
  const headers = githubHeaders(TOKEN);
  const denied = 'GitHub refused. Give GITHUB_TOKEN the "Actions: Read and write" permission.';
  try {
    // Don't queue a second run while one is still going.
    const runs = await fetch(`${base}/runs?per_page=1`, { headers });
    if (runs.status === 401 || runs.status === 403) return json({ error: denied }, 502);
    if (runs.ok) {
      const latest = ((await runs.json()) as { workflow_runs?: { status: string }[] }).workflow_runs?.[0];
      if (latest && latest.status !== 'completed') return json({ ok: true, alreadyRunning: true });
    }

    const res = await fetch(`${base}/dispatches`, { method: 'POST', headers, body: JSON.stringify({ ref: 'main' }) });
    if (res.ok) return json({ ok: true });
    if (res.status === 401 || res.status === 403) return json({ error: denied }, 502);
    return json({ error: `GitHub said ${res.status}. Check the GITHUB_TOKEN and GITHUB_REPO settings.` }, 502);
  } catch (e) {
    console.error('update failed', e);
    return json({ error: 'Could not reach GitHub. Try again in a minute.' }, 502);
  }
};
