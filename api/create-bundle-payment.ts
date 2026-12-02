// Thin forwarder kept for older clients: it passes the student's own session to the
// create-alinma-payment edge function, which prices the bundle from the database.
// It never writes to the database and never forwards a client price.
const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://nrioqyolqusiexgpxfxz.supabase.co';

const ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5yaW9xeW9scXVzaWV4Z3B4Znh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg2NTUyOTAsImV4cCI6MjA4NDIzMTI5MH0.Uz6aoBl2kjTKENXw8eTrSdOM4W93RVuWTDWr1fCLpAo';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, apikey, Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const authHeader = String(req.headers.authorization || req.headers.Authorization || '');
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    let body = req.body || {};
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }

    const courseIds = Array.isArray(body.courseIds)
      ? body.courseIds.filter((c: unknown) => typeof c === 'string' && UUID.test(c))
      : [];
    const bundleId = typeof body.bundleId === 'string' && UUID.test(body.bundleId) ? body.bundleId : null;

    const payload = {
      bundleId: courseIds.length > 0 ? null : bundleId,
      courseIds,
      planType: body.paymentPlan === 'monthly' || body.planType === 'monthly' ? 'monthly' : 'full',
      installmentMonths: Number(body.installmentMonths) || undefined,
      userId: typeof body.userId === 'string' ? body.userId : undefined,
      customerEmail: typeof body.customerEmail === 'string' ? body.customerEmail : undefined,
      couponCode: typeof body.couponCode === 'string' ? body.couponCode : undefined,
      origin: typeof body.origin === 'string' ? body.origin : undefined,
    };

    // create-alinma-payment needs the user id; take it from the session, not the body.
    const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: ANON_KEY },
    });
    if (!who.ok) return res.status(401).json({ error: 'Unauthorized' });
    const user = await who.json();
    payload.userId = user.id;
    payload.customerEmail = user.email || payload.customerEmail;

    const edgeRes = await fetch(`${SUPABASE_URL}/functions/v1/create-alinma-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: ANON_KEY },
      body: JSON.stringify(payload),
    });
    const data = await edgeRes.json().catch(() => ({}));
    return res.status(edgeRes.status).json(data);
  } catch (err: any) {
    console.error('create-bundle-payment forwarder error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
