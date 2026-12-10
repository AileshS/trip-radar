/** Helpers shared by the server endpoints in src/pages/api. */

export const env = (k: string) => (import.meta.env[k] as string | undefined) ?? process.env[k];

/** Compares the code typed on the site with FAMILY_CODE, ignoring case and spaces at the ends. */
export function familyCodeMatches(given: unknown, expected: string) {
  const a = String(given ?? '').trim().toLowerCase();
  const b = expected.trim().toLowerCase();
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const githubHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'trip-radar',
  'X-GitHub-Api-Version': '2022-11-28',
});

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
