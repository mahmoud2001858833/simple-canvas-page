// Receipt (return) URL given to AlinmaPay. The bank sends the customer back here with its answer
// encrypted in `data` (plus `termId`) — as query parameters or as a form POST, which a static page
// cannot read. This endpoint accepts both and redirects the customer to the payment page with every
// parameter in the URL, where `verify-alinma-payment` decrypts `data` and settles the payment.
// It decides nothing itself and never writes to the database.

const KEEP = /^[A-Za-z0-9_.-]{1,64}$/;

/** Merges the query and body parameters into the /payment/success URL (same site only). */
export function buildSuccessRedirect(
  query: Record<string, unknown>,
  body: Record<string, unknown>,
): string {
  const params = new URLSearchParams();
  const add = (k: string, v: unknown) => {
    if (!KEEP.test(k) || v === undefined || v === null || typeof v === 'object') return;
    const s = String(v);
    if (s.length === 0 || s.length > 8000) return;
    params.set(k, s);
  };
  for (const [k, v] of Object.entries(query)) {
    const val = Array.isArray(v) ? v[0] : v;
    // A bank that appends "?data=..." to a URL that already has a query string leaves it inside
    // the last value (e.g. order_id=123?data=XYZ&termId=T): split it back out.
    if (typeof val === 'string' && val.includes('?')) {
      const [head, tail] = val.split(/\?(.*)/s);
      add(k, head);
      new URLSearchParams(tail).forEach((tv, tk) => add(tk, tv));
    } else {
      add(k, val);
    }
  }
  for (const [k, v] of Object.entries(body)) add(k, Array.isArray(v) ? v[0] : v);
  const qs = params.toString();
  return `/payment/success${qs ? `?${qs}` : ''}`;
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Buffer.isBuffer(raw)) return raw as Record<string, unknown>;
  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch { /* form encoded */ }
  const out: Record<string, unknown> = {};
  new URLSearchParams(text).forEach((v, k) => { out[k] = v; });
  return out;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  const location = buildSuccessRedirect(req.query || {}, req.method === 'POST' ? parseBody(req.body) : {});
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  // 303 turns the bank's POST into a GET of the payment page.
  res.statusCode = 303;
  res.setHeader('Location', location);
  return res.end();
}
