// ChargeMAX business pages → mg-app-api.
//
// The browser calls POST /api/mg/<name>. This route checks the admin login session on the
// server and forwards the call to mg-app-api's internal admin service API
// (POST <MG_APP_API_URL>/admin/svc/<name>) with a service token that never reaches the browser.
import { getServerSession } from 'next-auth';
import authOptions from '@app/api/auth/[...nextauth]/options';

export const dynamic = 'force-dynamic';

// auth/login is called by the sign-in code on the server only, never through this route.
const NAME_RE = /^(?!auth\/)[a-z_]+(\/[a-z_]+)?$/;
const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const session: any = await getServerSession(authOptions).catch(() => null);
  if (!session?.user || session.error === 'RefreshAccessTokenError') {
    return json(401, { error: 'login required' });
  }

  // The session cookie is SameSite=Lax; also refuse cross-site form posts explicitly.
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) {
    return json(403, { error: 'cross-site request refused' });
  }

  const base = process.env.MG_APP_API_URL;
  const token = process.env.MG_ADMIN_SVC_TOKEN;
  if (!base || !token) {
    return json(503, { error: 'not_configured' });
  }

  const name = ((await ctx.params).path || []).join('/');
  if (!NAME_RE.test(name)) return json(404, { error: 'not found' });

  // The built-in (generic) login has a single admin whose session carries no email.
  const actor = String(
    session.user.email ||
      (process.env.NEXT_PUBLIC_AUTH_PROVIDER !== 'keycloak' &&
        process.env.NEXT_PUBLIC_ADMIN_EMAIL) ||
      session.user.name ||
      'admin',
  ).slice(0, 100);
  const account = /^\d+$/.test(String(session.user.mgAccount ?? ''))
    ? String(session.user.mgAccount)
    : 'root';
  const app =
    (req.headers.get('cookie') || '').match(/(?:^|;\s*)mg_app=([a-z0-9_-]{1,32})/)?.[1] ?? '';
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, '')}/admin/svc/${name}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-MG-Actor': encodeURIComponent(actor),
        // Which admin account this is ('root' = the built-in admin from the server configuration) and
        // which app the UI is currently filtered to. mg-app-api loads the account's permissions itself.
        'X-MG-Account': account,
        'X-MG-App': app,
      },
      body: (await req.text()) || '{}',
      cache: 'no-store',
      signal: AbortSignal.timeout(120_000),
    });
    const text = await upstream.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = { error: upstream.status === 404 ? 'not_configured' : `upstream ${upstream.status}` };
    }
    return json(upstream.status === 404 && !text ? 503 : upstream.status, body);
  } catch {
    return json(502, { error: 'unreachable' });
  }
}
