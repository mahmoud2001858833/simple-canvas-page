import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://nrioqyolqusiexgpxfxz.supabase.co';

const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5yaW9xeW9scXVzaWV4Z3B4Znh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg2NTUyOTAsImV4cCI6MjA4NDIzMTI5MH0.Uz6aoBl2kjTKENXw8eTrSdOM4W93RVuWTDWr1fCLpAo';

const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

// Read-only endpoint returning active/configured platform taxes from platform_settings.
// Non-sensitive public commercial tax configuration; mutations stay strictly under Admin RLS.
export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, apikey, Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const { data, error } = await supabaseClient
      .from('platform_settings')
      .select('value, updated_at')
      .eq('key', 'platform_taxes')
      .maybeSingle();

    if (error) {
      return res.status(200).json({ taxes: [], source: 'fallback' });
    }

    let taxes: unknown[] = [];
    if (data?.value) {
      try {
        const parsed = JSON.parse(data.value);
        if (Array.isArray(parsed)) taxes = parsed;
      } catch {
        taxes = [];
      }
    }

    return res.status(200).json({ taxes, updated_at: data?.updated_at ?? null });
  } catch {
    return res.status(200).json({ taxes: [], source: 'error-fallback' });
  }
}
