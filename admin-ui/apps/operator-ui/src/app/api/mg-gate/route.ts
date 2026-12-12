// Gate for the reverse proxy in front of Hasura (/v1/graphql) and the CitrineOS core API (/core/*).
//
// Those two serve the upstream pages and cannot filter data by App or batch, so only accounts with the
// `full` permission may reach them. Point the proxy's auth sub-request (e.g. Caddy forward_auth) here:
// 204 = let the request through, 401 = not logged in, 403 = logged in but limited to its own scope.
import { getServerSession } from 'next-auth';
import authOptions from '@app/api/auth/[...nextauth]/options';
import { mgHasFullAccess } from '@lib/server/mg-full-access';

export const dynamic = 'force-dynamic';

const reply = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

async function check() {
  const session: any = await getServerSession(authOptions).catch(() => null);
  if (!session?.user || session.error === 'RefreshAccessTokenError') return reply(401);
  return reply((await mgHasFullAccess(session)) ? 204 : 403);
}

export const GET = check;
export const POST = check;
