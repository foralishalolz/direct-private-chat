// Supavisor's transaction endpoint can multiplex short requests. LISTEN must
// stay on the original session endpoint for the entire subscription.
export function queryEndpoint(url: string | undefined, serverless: boolean) {
  if (!url || !serverless) return url;
  const endpoint = new URL(url);
  if (!endpoint.hostname.endsWith('.pooler.supabase.com') || !['', '5432'].includes(endpoint.port))
    return url;
  endpoint.port = '6543';
  return endpoint.href;
}
