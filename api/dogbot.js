const { createHash } = require('crypto');
const { fallback, languageFor, smallTalkReply, selectKnowledge, buildRequest, validateAnswer, asksDogPurchasePrice } = require('../lib/dogbot');
const FREE_MODEL = 'gemini-3.5-flash-lite';

// Best-effort per-instance abuse guard. Google's project-level Free tier quota is
// the authoritative cap; never enable billing for the zero-cost configuration.
const visitors = new Map();
function allowRequest(req) {
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0];
    const key = createHash('sha256').update(ip).digest('hex');
    const now = Date.now();
    for (const [id, entry] of visitors) if (entry.until <= now) visitors.delete(id);
    if (visitors.size >= 5000 && !visitors.has(key)) return false;
    const entry = visitors.get(key) || { count: 0, until: now + 60000 };
    visitors.set(key, entry);
    entry.count += 1;
    return entry.count <= 8;
}

function validOrigin(origin) {
    if (!origin) return false;
    try {
        const url = new URL(origin);
        if (['https://www.elitek9group.com', 'https://elitek9group.com'].includes(url.origin)) return true;
        return process.env.NODE_ENV !== 'production' && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    } catch { return false; }
}

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method not allowed' });
    }
    if (!validOrigin(req.headers.origin)) return res.status(403).json({ error: 'Origin not allowed' });
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return res.status(415).json({ error: 'JSON required' });
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
    catch { return res.status(400).json({ error: 'Invalid JSON' }); }
    if (!body || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 1000 || JSON.stringify(body).length > 10000) {
        return res.status(400).json({ error: 'Please enter a question of up to 1,000 characters.' });
    }
    const message = body.message.trim();
    const language = languageFor(message, body.language);
    const smallTalk = smallTalkReply(message, language);
    if (smallTalk) return res.status(200).json(smallTalk);
    if (!allowRequest(req)) {
        res.setHeader('Retry-After', '60');
        return res.status(429).json(fallback(language, true));
    }
    if (asksDogPurchasePrice(message)) return res.status(200).json(fallback(language));
    const history = Array.isArray(body.history) ? body.history.slice(-6).filter(h => h &&
        ['user', 'assistant'].includes(h.role) && typeof h.content === 'string').map(h => ({ role: h.role, content: h.content.slice(0, 1200) })) : [];
    const key = process.env.GEMINI_API_KEY;
    if (!key || process.env.DOGBOT_FREE_TIER_CONFIRMED !== 'true') return res.status(503).json(fallback(language, true));
    // This Free-tier model is deliberately pinned. Never let environment config
    // silently change providers or select a paid model.
    const model = process.env.GEMINI_MODEL || FREE_MODEL;
    if (model !== FREE_MODEL) return res.status(503).json(fallback(language, true));
    const docs = selectKnowledge(message, history);
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(buildRequest(message, history, language, docs)),
            signal: AbortSignal.timeout(20000)
        });
        if (!response.ok) return res.status(response.status === 429 ? 429 : 503).json(fallback(language, true));
        const data = await response.json();
        const candidate = data.candidates?.[0];
        if (candidate?.finishReason !== 'STOP') return res.status(200).json(fallback(language));
        const text = candidate.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
        return res.status(200).json(validateAnswer(JSON.parse(text), docs, language));
    } catch {
        // Never expose credentials, provider error bodies or visitor messages.
        return res.status(503).json(fallback(language, true));
    }
};
