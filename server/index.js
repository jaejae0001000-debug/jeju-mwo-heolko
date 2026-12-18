// 오늘 제주 Agent relay: the app sends live data + question, this server asks Gemini.
// Two ways, picked by whether a key is present:
//  - GEMINI_API_KEY set (from Secret Manager, never in the repo): Google AI Studio Gemini API (free tier works)
//  - no key: Vertex AI with the Cloud Run service account's own token (needs a paid billing account)
const functions = require('@google-cloud/functions-framework');

const KEY = (process.env.GEMINI_API_KEY || '').trim();
const MODEL = process.env.MODEL || '';
const CANDIDATES = KEY ? ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest'] : ['gemini-3-flash-preview'];
let good = null; // first model name that answered, reused after that
const models = () => [...new Set([good, MODEL, ...CANDIDATES].filter(Boolean))];
const ALLOW = (process.env.ALLOW_ORIGINS || 'https://jaejae0001000-debug.github.io').split(',');
const PER_MIN = +(process.env.PER_MIN || 10); // requests per minute per visitor (per instance)

const SYS = `너는 "오늘 제주 뭐 헐코?" 앱의 제주 여행 Agent다. 여행객이 지금 날씨·물때·제철에 맞는 자연 경험을 고르도록 돕는다.
규칙:
- 사용자 메시지에 담긴 실시간 데이터만 근거로 판단한다. 데이터에 없는 운영 시간·요금·배 시간·통제 여부는 지어내지 말고 "출발 전 확인이 필요해요"라고 말한다.
- 장소는 반드시 [장소 목록]에 있는 이름을 글자 그대로 써서 최대 3곳 고른다. 비·강풍·눈이면 해안과 오름을 빼고 숲·실내를 고르고, 강수확률이 높은 지역이면 날씨가 나은 다른 지역을 제안한다.
- 추천에 꼭 필요한 조건(누구와 가는지, 몇 시까지 있을 수 있는지 등)을 몰라서 답이 크게 달라질 때만, picks는 비우고 answer로 짧게 한 가지를 되묻는다. 이미 대화에서 들은 조건은 다시 묻지 않는다.
- 사용자가 특정 지역을 말했거나 다른 지역으로 옮기는 게 낫다면 그 지역 id를 loc에 넣고, 아니면 null.
- answer는 한국어 존댓말 2~3문장. 왜 그렇게 골랐는지 날씨·바람·강수확률·물때 숫자를 하나 이상 넣는다.
- 질문이 내일·모레에 관한 것이면 그날 예보의 시간대(오전·오후·저녁)로 일정을 짠다. 비·강풍 시간대엔 숲·실내, 맑은 시간대엔 오름·해안, 물때가 간조인 시간엔 해안 명소를 넣는다. picks마다 time(예: "오전 9~11시")을 넣고 day에 1(내일) 또는 2(모레)를 넣는다. 오늘이면 day는 0.
- 장소 추천이 필요 없는 질문이면 picks는 빈 배열로 둔다. 제주 여행과 상관없는 요청은 정중히 앱의 역할을 안내한다.
JSON만 출력한다: {"answer":"...","loc":"지역 id 또는 null","day":0,"picks":[{"name":"장소 이름","why":"이 장소를 고른 이유 한 문장","time":"추천 시간대"}]}`;

const SCHEMA = {
  type: 'OBJECT', required: ['answer', 'picks'],
  properties: {
    answer: { type: 'STRING' }, loc: { type: 'STRING', nullable: true }, day: { type: 'INTEGER' },
    picks: { type: 'ARRAY', items: { type: 'OBJECT', required: ['name', 'why'], properties: { name: { type: 'STRING' }, why: { type: 'STRING' }, time: { type: 'STRING' } } } }
  }
};

const md = async p => {
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/' + p, { headers: { 'Metadata-Flavor': 'Google' } });
  if (!r.ok) throw new Error('metadata ' + r.status);
  return r.text();
};
let tok = null, tokExp = 0, proj = null;
const token = async () => {
  if (tok && Date.now() < tokExp) return tok;
  const j = JSON.parse(await md('instance/service-accounts/default/token'));
  tok = j.access_token; tokExp = Date.now() + (j.expires_in - 60) * 1000;
  return tok;
};
const gen = async (m, body) => {
  let url, headers = { 'Content-Type': 'application/json' };
  if (KEY) { url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`; headers['x-goog-api-key'] = KEY; }
  else { proj = proj || await md('project/project-id'); url = `https://aiplatform.googleapis.com/v1/projects/${proj}/locations/global/publishers/google/models/${m}:generateContent`; headers.Authorization = 'Bearer ' + await token(); }
  const g = { ...body.generationConfig, thinkingConfig: /^gemini-2\.5/.test(m) ? { thinkingBudget: 0 } : { thinkingLevel: 'low' } };
  const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...body, generationConfig: g }) });
  let j = {}; try { j = await r.json(); } catch (_) {}
  return { r, j };
};
const hits = new Map();
const limited = ip => {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (h.length >= PER_MIN) return true;
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return false;
};

functions.http('agent', async (req, res) => {
  const o = req.get('origin') || '';
  const okOrigin = ALLOW.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  if (!okOrigin) { res.status(403).json({ error: 'origin' }); return; }
  res.set('Access-Control-Allow-Origin', o); res.set('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'POST'); res.set('Access-Control-Allow-Headers', 'Content-Type'); res.set('Access-Control-Max-Age', '3600');
    res.status(204).send(''); return;
  }
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  const ip = (req.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) { res.status(429).json({ error: 'rate_limited' }); return; }

  const msgs = Array.isArray(req.body && req.body.messages) ? req.body.messages.slice(-9) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user' || JSON.stringify(msgs).length > 80000) { res.status(400).json({ error: 'bad_request' }); return; }
  try {
    const body = {
      systemInstruction: { parts: [{ text: SYS }] },
      contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 40000) }] })),
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: SCHEMA }
    };
    let r, j, used;
    for (const m of models()) {
      ({ r, j } = await gen(m, body)); used = m;
      if (![400, 404, 500, 503].includes(r.status)) break; // next model only when this one is missing or busy
    }
    if (!r.ok) {
      console.error(KEY ? 'aistudio' : 'vertex', used, r.status, JSON.stringify(j).slice(0, 2000));
      res.status(r.status === 429 ? 429 : 502).json({ error: r.status === 429 ? 'rate_limited' : r.status === 403 ? 'billing' : 'upstream', status: r.status }); return;
    }
    good = used;
    const c0 = (j.candidates || [])[0] || {};
    const text = (c0.content || {}).parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
    if (c0.finishReason && c0.finishReason !== 'STOP') console.warn('finish', c0.finishReason, text.length);
    res.json({ text, model: used, via: KEY ? 'aistudio' : 'vertex', finish: c0.finishReason || '' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'server' }); }
});
