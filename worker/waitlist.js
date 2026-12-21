// The waitlist endpoint: https://aelos.app/api/waitlist
//
// A Cloudflare Worker (named "aelos-waitlist") on the route aelos.app/api/waitlist*. The site's
// forms (public/js/waitlist.js) post { email, company, source } to it as JSON, and it stores the
// address in the D1 database "aelos-waitlist", bound here as DB. It keeps the address, when it
// was added and which form it came from, and nothing else: no IP address, no location.
//
// This file is not served by GitHub Pages. It is deployed to Cloudflare separately (see README).
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return json(405, { ok: false });
    // browsers always send Origin on a cross-site post, so this stops other sites' pages using the form
    const origin = request.headers.get('origin');
    if (origin && origin !== 'https://aelos.app') return json(403, { ok: false });

    let data;
    try {
      const text = await request.text();
      if (text.length > 2000) return json(413, { ok: false });
      data = JSON.parse(text);
    } catch { return json(400, { ok: false }); }

    // "company" is a field people never see; only a bot fills it. Answer as if it worked.
    if (typeof data?.company === 'string' && data.company.trim() !== '') return json(200, { ok: true });

    const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(422, { ok: false });
    const source = ['hero', 'close'].includes(data.source) ? data.source : 'other';

    // an address already on the list is left as it is, and gets the same answer
    await env.DB.prepare('INSERT OR IGNORE INTO waitlist (email, source, created_at) VALUES (?, ?, ?)')
      .bind(email, source, new Date().toISOString()).run();
    return json(200, { ok: true });
  },
};
