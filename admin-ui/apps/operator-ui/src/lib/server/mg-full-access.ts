// Does this login session have the `full` permission, i.e. may it use the upstream CitrineOS pages
// (Hasura and the core API), which cannot filter data by App or batch?
export async function mgHasFullAccess(session: any): Promise<boolean> {
  const account = String(session?.user?.mgAccount ?? '');
  // The built-in admin, or a deployment without sub-accounts (e.g. Keycloak login): unrestricted.
  if (!/^\d+$/.test(account)) return true;

  const base = process.env.MG_APP_API_URL;
  const token = process.env.MG_ADMIN_SVC_TOKEN;
  if (!base || !token) return false;
  try {
    const r = await fetch(`${base.replace(/\/+$/, '')}/admin/svc/me`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-MG-Account': account,
      },
      body: '{}',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const body: any = await r.json().catch(() => null);
    return !!(r.ok && body?.data?.perms?.includes('full'));
  } catch {
    return false;
  }
}
