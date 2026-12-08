/**
 * Downloads a client's metadata document (CIMD) for Better Auth, on Workers.
 *
 * Better Auth's Node transport pins DNS, which Workers can't do; Workers' own
 * outbound fetch already refuses private and internal addresses, so we add the
 * rest of the rules here:
 * - HTTPS only.
 * - Never follow a redirect (301, 302, 303, 307, 308): a client's ID is its exact URL.
 * - Let 304 Not Modified through, because the CIMD plugin revalidates its cache with If-None-Match.
 * - Give up after 5 seconds.
 */
export async function fetchClientMetadataResource(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.protocol !== "https:") {
    throw new Error(`Client metadata must be fetched over HTTPS, not ${url.protocol}`);
  }

  const response = await fetch(url, {
    ...init,
    redirect: "manual",
    signal: init?.signal ?? AbortSignal.timeout(5000),
  });

  if (REDIRECTS.has(response.status)) {
    throw new Error(`Client metadata at ${url.href} redirected (HTTP ${response.status}); redirects are refused.`);
  }
  return response;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
