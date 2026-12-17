/**
 * Netlify Scheduled Function: every 15 minutes, release unpaid slots and pay
 * out completed bookings and delivered orders.
 *
 * Needs JOBS_SECRET set in the site's environment variables.
 */
export default async () => {
  const base = process.env.URL;
  const secret = process.env.JOBS_SECRET;
  if (!base || !secret) {
    console.error('jobs: URL or JOBS_SECRET is not set; skipping');
    return new Response('not configured', { status: 500 });
  }
  const res = await fetch(`${base}/api/jobs/run`, {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await res.text();
  console.log(`jobs: ${res.status} ${body}`);
  return new Response(body, { status: res.status });
};

export const config = { schedule: '*/15 * * * *' };
