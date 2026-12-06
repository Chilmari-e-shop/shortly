// Vercel serverless function: real HTTP 302 for browsers, VLC and IPTV players.
// Reads the link from Firestore (public "get" allowed by firestore.rules).
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID;
const CODE_RE = /^[a-z0-9_-]{3,40}(\.[a-z0-9]{1,6})?$/;
const cache = new Map(); // warm-instance cache: code -> { url, exp }
const TTL = 10 * 60 * 1000;

module.exports = async (req, res) => {
    try {
        if (!PROJECT_ID) return send(res, 500, "FIREBASE_PROJECT_ID env var is not set");
        const code = String(req.query.code || "").toLowerCase();
        if (!CODE_RE.test(code)) return send(res, 404, "Link not found");

        let hit = cache.get(code);
        if (!hit || hit.exp < Date.now()) {
            const r = await fetch(
                `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/(default)/documents/links/${encodeURIComponent(code)}`
            );
            if (r.status === 404) return send(res, 404, "Link not found");
            if (!r.ok) return send(res, 502, "Database error");
            const url = (await r.json())?.fields?.url?.stringValue || "";
            if (!/^https?:\/\//i.test(url)) return send(res, 404, "Link not found");
            hit = {
                url,
                exp: Date.now() + TTL
            };
            cache.set(code, hit);
            if (cache.size > 500) cache.delete(cache.keys().next().value);
        }
        // Links can't be edited/deleted, so the edge may cache the redirect (saves invocations + reads).
        res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
        res.statusCode = 302;
        res.setHeader("Location", hit.url);
        res.end();
    } catch {
        send(res, 502, "Error");
    }
};

function send(res, status, text) {
    res.statusCode = status;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(text);
}