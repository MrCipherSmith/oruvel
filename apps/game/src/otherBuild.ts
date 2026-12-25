/**
 * Whether the version the site names is another than this build's. The site names the full
 * commit, a build its first characters. An answer that is no commit says nothing.
 */
export function isOtherBuild(served: string, buildId: string): boolean {
  const commit = served.trim();
  return /^[0-9a-f]{40}$/.test(commit) && !commit.startsWith(buildId);
}
