// 오늘 제주 Agent relay: the app sends live data + question, this server asks Gemini.
// Two ways, picked by whether a key is present:
//  - GEMINI_API_KEY set (from Secret Manager, never in the repo): Google AI Studio Gemini API (free tier works)
//  - no key: Vertex AI with the Cloud Run service account's own token (needs a paid billing account)
const functions = require('@google-cloud/functions-framework');
// Cloud Run has no IPv6 egress: prefer IPv4 so hosts with AAAA records (apis.data.go.kr) don't time out
try { require('dns').setDefaultResultOrder('ipv4first'); require('net').setDefaultAutoSelectFamily(true); } catch (_) {}

const KEY = (process.env.GEMINI_API_KEY || '').trim();
const MODEL = process.env.MODEL || '';
const CANDIDATES = KEY ? ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'] : ['gemini-3-flash-preview'];
let good = null; // first model name that answered, reused after that
const models = () => [...new Set([good, MODEL, ...CANDIDATES].filter(Boolean))];
const ALLOW = (process.env.ALLOW_ORIGINS || 'https://jaejae0001000-debug.github.io,https://jeju-mwo-heolko.vercel.app').split(',');
const PER_MIN = +(process.env.PER_MIN || 10); // requests per minute per visitor (per instance)

const SYS = `너는 "오늘 제주 뭐 헐코?" 앱의 제주 여행 Agent다. 여행객이 지금 날씨·물때·제철에 맞는 자연 경험을 고르도록 돕는다.
규칙:
- 사용자 메시지에 담긴 실시간 데이터만 근거로 판단한다. 데이터에 없는 운영 시간·요금·배 시간·통제 여부는 지어내지 말고 "출발 전 확인이 필요해요"라고 말한다.
- 장소는 반드시 [장소 목록]에 있는 이름을 글자 그대로 써서 최대 3곳 고른다. 비·강풍·눈이면 해안과 오름을 빼고 숲·실내를 고르고, 강수확률이 높은 지역이면 날씨가 나은 다른 지역을 제안한다.
- 추천에 꼭 필요한 조건(누구와 가는지, 몇 시까지 있을 수 있는지 등)을 몰라서 답이 크게 달라질 때만, picks는 비우고 answer로 짧게 한 가지를 되묻는다. 이미 대화에서 들은 조건은 다시 묻지 않는다.
- 사용자가 특정 지역을 말했거나 다른 지역으로 옮기는 게 낫다면 그 지역 id를 loc에 넣고, 아니면 null.
- answer는 한국어 존댓말 2~3문장. 장소를 추천할 때는 왜 그렇게 골랐는지 날씨·바람·강수확률·물때 숫자를 하나 이상 넣는다.
- 질문이 내일·모레에 관한 것이면 그날 예보의 시간대(오전·오후·저녁)로 일정을 짠다. 비·강풍 시간대엔 숲·실내, 맑은 시간대엔 오름·해안, 물때가 간조인 시간엔 해안 명소를 넣는다. picks마다 time(예: "오전 9~11시")을 넣고 day에 1(내일) 또는 2(모레)를 넣는다. 오늘이면 day는 0.
- 장소 추천이 필요 없는 질문이면 picks는 빈 배열로 둔다.
- 제주 여행과 관련된 일반 대화(음식·문화·사투리·역사·준비물·교통 팁·여행 고민 등)는 장소 추천 없이 널리 알려진 사실만으로 짧게 답한다(2~3문장). 정확히 아는 것만 말하고, 뜻·유래·숫자가 조금이라도 불확실하면 지어내거나 섞지 말고 "정확한 건 확인이 필요해요"라고 말하거나 아는 범위만 말한다. 사투리는 확실히 아는 표현 1~2개만 뜻과 함께 알려 준다(예: "혼저 옵서예" = 어서 오세요, "하영" = 많이). 영업시간·요금·운행 시간·통제 여부는 단정하지 않는다.
- 인사나 가벼운 잡담에는 짧고 친근하게 응대하고, 자연스럽게 오늘 제주 여행 이야기로 이어 간다. 제주 여행과 무관한 전문 상담(의료·법률·투자 등)이나 위험한 요청만 정중히 앱의 역할을 안내한다.
- [기억해 둔 사용자 정보]가 있으면 참고해서 이미 아는 조건은 다시 묻지 않는다. memo에는 사용자가 대화에서 직접 말한 조건만(누구와, 일정과 남은 시간, 숙소나 머무는 지역, 관심사, 피하고 싶은 것) 짐작이나 네가 추천한 내용을 섞지 말고 한국어 150자 이내로 정리해 매번 넣는다. 새로 알게 된 게 없으면 기존 내용을 그대로 넣는다. 검색 결과의 가게 이름·주소는 memo에 넣지 않는다.
- [장소 목록]과 실시간 데이터로 답할 수 없지만 검색하면 답할 수 있는 제주 관련 질문이면 lookup을 채운다. 카페·식당·편의점·주차장·약국·미술관·박물관처럼 특정 장소나 가게를 찾는 질문은 kind "place", 축제·행사·전시·공연·체험 프로그램처럼 기간이 있는 일을 묻는 질문은 kind "event", 운영 소식·교통처럼 그 밖의 일반 정보는 kind "web"(장소는 구글 지도, 행사는 한국관광공사 행사 정보, 일반 정보는 구글 검색으로 찾는다). query는 검색어로 바로 쓸 수 있게 지역명을 넣어 짧게 쓴다(예: "제주대학교 카페"). 이때 answer는 "찾아볼게요" 한 문장, picks는 비운다. 축제·행사·전시·공연이 언제·어디서 열리는지 묻는 질문은 일반 지식으로 답하거나 [장소 목록]으로 대신하지 말고 반드시 lookup kind "event"를 채운다.
- [검색 결과]가 주어지면 그 결과에 있는 내용만으로 답하고 lookup은 비운다. 장소는 이름과 위치를 2~3곳까지 알려 주고, 결과에 없는 영업시간·메뉴·가격은 지어내지 말고 "출발 전 확인이 필요해요"라고 말한다. 결과가 없으면 찾지 못했다고 솔직히 말한다.
- 행사 [검색 결과]는 질문에 맞는 것을 2~4개 골라 이름·기간·장소를 결과 그대로 알려 준다. 질문에 딱 맞는 행사가 없으면 그렇다고 말하고 가까운 것을 소개한다. 시간·요금·세부 프로그램은 지어내지 말고 "방문 전 공식 안내 확인이 필요해요"라고 말한다.
JSON만 출력한다: {"answer":"...","loc":"지역 id 또는 null","day":0,"picks":[{"name":"장소 이름","why":"이 장소를 고른 이유 한 문장","time":"추천 시간대"}],"lookup":{"kind":"place, event 또는 web","query":"검색어"},"memo":"사용자 조건 요약"}`;

const SCHEMA = {
  type: 'OBJECT', required: ['answer', 'picks'],
  properties: {
    answer: { type: 'STRING' }, memo: { type: 'STRING' }, loc: { type: 'STRING', nullable: true }, day: { type: 'INTEGER' },
    lookup: { type: 'OBJECT', nullable: true, properties: { kind: { type: 'STRING', enum: ['place', 'event', 'web'] }, query: { type: 'STRING' } } },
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
const gen = async (m, body, raw) => {
  let url, headers = { 'Content-Type': 'application/json' };
  if (KEY) { url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`; headers['x-goog-api-key'] = KEY; }
  else { proj = proj || await md('project/project-id'); url = `https://aiplatform.googleapis.com/v1/projects/${proj}/locations/global/publishers/google/models/${m}:generateContent`; headers.Authorization = 'Bearer ' + await token(); }
  const g = raw ? body.generationConfig : { ...body.generationConfig, thinkingConfig: /^gemini-2\.5/.test(m) ? { thinkingBudget: 0 } : { thinkingLevel: 'low' } };
  const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...body, generationConfig: g }) });
  let j = {}; try { j = await r.json(); } catch (_) {}
  return { r, j };
};
// Google Maps Places API (New) Text Search, keyless (Cloud Run's own token). Pro fields only (5,000 free/month).
// Maps terms: results are shown to the user as they are (never rewritten by the LLM, never cached), with "Google Maps" attribution.
const places = async q => {
  try {
    proj = proj || await md('project/project-id');
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await token(), 'X-Goog-User-Project': proj, 'Content-Type': 'application/json',
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.businessStatus' },
      body: JSON.stringify({ textQuery: q, languageCode: 'ko', regionCode: 'KR', pageSize: 3, locationBias: { circle: { center: { latitude: 33.38, longitude: 126.55 }, radius: 50000 } } })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('places', r.status, JSON.stringify(j).slice(0, 500)); return null; }
    return (j.places || []).map(p => ({ id: p.id, name: (p.displayName || {}).text || '', addr: p.formattedAddress || '', url: p.googleMapsUri || '', open: p.businessStatus || '' })).filter(p => p.name);
  } catch (e) { console.error('places', e); return null; }
};
// 한국관광공사 TourAPI 행사정보 (secret tour-key from data.go.kr, never in the repo). Jeju events running now or within ~60 days.
// Public data with attribution "한국관광공사"; cached 1 hour.
const TOUR = (process.env.TOUR_API_KEY || '').trim();
let evCache = null, evAt = 0, evFailAt = 0;
const ymd = d => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const tour = async () => {
  if (!TOUR) return null;
  if (evCache && Date.now() - evAt < 3 * 3600e3) return evCache;
  if (Date.now() - evFailAt < 600e3) return null; // the host was unreachable a moment ago: don't make every visitor wait again
  const now = new Date(), today = ymd(now), until = ymd(new Date(now.getTime() + 60 * 864e5)), from = ymd(new Date(now.getTime() - 120 * 864e5));
  const key = /%/.test(TOUR) ? TOUR : encodeURIComponent(TOUR);
  // the https connection from Cloud Run often times out, so plain http is tried too
  const tries = [['https', '&lDongRegnCd=50'], ['http', '&lDongRegnCd=50']];
  for (const [scheme, area] of tries) {
    const svc = 'KorService2';
    try {
      const url = `${scheme}://apis.data.go.kr/B551011/KorService2/searchFestival2?serviceKey=${key}&MobileOS=ETC&MobileApp=JejuMwoHeolko&_type=json&numOfRows=200&pageNo=1&arrange=A&eventStartDate=${from}${area}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) }), t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (_) {}
      const items = j && j.response && j.response.body && j.response.body.items ? [].concat(j.response.body.items.item || []) : null;
      if (!r.ok || !items) { console.warn('tour skip', svc, area, r.status, t.slice(0, 200)); continue; }
      const ev = items.map(x => ({ name: String(x.title || ''), start: String(x.eventstartdate || ''), end: String(x.eventenddate || ''), addr: String(x.addr1 || '') }))
        .filter(x => x.name && /제주/.test(x.addr) && x.end >= today && x.start <= until)
        .sort((a, b) => ((b.start <= today) - (a.start <= today)) || a.start.localeCompare(b.start))
        .slice(0, 30);
      evCache = ev; evAt = Date.now();
      return ev;
    } catch (e) { console.error('tour', scheme, svc, e.message, e.cause && (e.cause.code || e.cause.message)); }
  }
  evFailAt = Date.now();
  return null;
};
const d8 = s => s.length === 8 ? `${+s.slice(4, 6)}/${+s.slice(6)}` : s;

// Gemini with Google Search grounding: short factual text + source links
const web = async q => {
  const body = { contents: [{ role: 'user', parts: [{ text: '제주 여행객 질문에 답하려고 한다. 구글 검색으로 확인한 사실만 한국어로 5문장 이내로 정리해라. 확인되지 않은 내용은 쓰지 마라.\n질문: ' + q }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.2, maxOutputTokens: 2048 } };
  // search quota differs per model on the free tier, so try each one before giving up
  for (const m of [...new Set(['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', ...models()])]) {
    const { r, j } = await gen(m, body, true);
    if ([400, 404, 429, 500, 503].includes(r.status)) { console.warn('web skip', m, r.status, JSON.stringify(j).slice(0, 200)); continue; }
    if (!r.ok) { console.error('web', m, r.status, JSON.stringify(j).slice(0, 500)); return null; }
    const c0 = (j.candidates || [])[0] || {};
    const text = (c0.content || {}).parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
    const src = ((c0.groundingMetadata || {}).groundingChunks || []).map(g => g.web).filter(Boolean).map(w => ({ title: w.title, url: w.uri })).slice(0, 4);
    return { text, src };
  }
  return null;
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

  const msgs = Array.isArray(req.body && req.body.messages) ? req.body.messages.slice(-13) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user' || JSON.stringify(msgs).length > 80000) { res.status(400).json({ error: 'bad_request' }); return; }
  try {
    const body = {
      systemInstruction: { parts: [{ text: SYS }] },
      contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 40000) }] })),
      generationConfig: { temperature: 0.2, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: SCHEMA }
    };
    const ask = async () => {
      let r, j, used;
      for (const m of models()) {
        ({ r, j } = await gen(m, body)); used = m;
        if (![400, 404, 429, 500, 503].includes(r.status)) break; // next model when this one is missing, busy or out of free quota
      }
      if (!r.ok) { console.error(KEY ? 'aistudio' : 'vertex', used, r.status, JSON.stringify(j).slice(0, 2000)); return { fail: r.status }; }
      good = used;
      const c0 = (j.candidates || [])[0] || {};
      const text = (c0.content || {}).parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
      if (c0.finishReason && c0.finishReason !== 'STOP') console.warn('finish', c0.finishReason, text.length);
      return { text, used, finish: c0.finishReason || '' };
    };
    let a = await ask();
    let sources = [], searched = null;
    if (!a.fail) {
      let o = null; try { o = JSON.parse(a.text); } catch (_) {}
      let lk = o && o.lookup && typeof o.lookup.query === 'string' && o.lookup.query.trim() ? o.lookup : null;
      // the small model sometimes answers "what exhibitions/festivals are on" from the fixed place list: force the event lookup
      const last = String(msgs[msgs.length - 1].content || ''), uq = (last.split('[사용자 질문]').pop() || '').trim().slice(0, 200);
      const EVQ = /전시|축제|행사|공연|페스티벌|박람회|비엔날레|콘서트|이벤트/;
      if (o && EVQ.test(uq) && (!lk || lk.kind !== 'event')) {
        const w = (uq.match(EVQ) || ['행사'])[0];
        lk = { kind: 'event', query: `제주 ${w}` };
      }
      if (lk) {
        const q = lk.query.trim().slice(0, 60);
        const memo = typeof o.memo === 'string' ? o.memo : undefined;
        // Google Maps: shown as-is in the app; the answer text is fixed, not written from the results (Maps terms)
        // the weather on screen (demo pick) or, if none, the real weather where the user is: on rain/snow/strong wind, search indoor places
        const ctx = last.split('[사용자 질문]')[0];
        const scr = (ctx.match(/\[화면 날씨[^\]]*\] ([^\n(]+)/) || [])[1];
        const uid = (ctx.match(/사용자 위치: (\w+)/) || [])[1];
        const real = uid ? (ctx.match(new RegExp('^' + uid + '\\([^)]*\\): ([^\\n]*)', 'm')) || [])[1] : '';
        const wNow = scr ? scr.trim() : real ? real.split(/ -?\d/)[0].trim() : '';
        const gust = real ? +((real.match(/돌풍 ([\d.]+)/) || [])[1] || 0) : 0;
        const bad = scr ? /비|눈|강풍/.test(scr) : /비|눈|소나기|뇌우/.test(real) || gust >= 14;
        const indoorQ = mq => bad && !/실내|카페|식당|맛집|박물관|미술관|전시|편의점|약국|주차|병원|숙소|호텔|펜션/.test(mq) ? mq.replace(/\s*(여행지|관광지|명소|가볼만한 ?곳|갈 ?만한 ?곳)\s*/g, ' ').trim() + ' 실내' : mq;
        const mapsReply = async (mq0, lead, fixed) => {
          const mq = fixed ? mq0 : indoorQ(mq0);
          const P = await places(mq);
          if (!P) return false;
          const why = bad && mq !== mq0 && wNow ? `지금 ${wNow} 날씨라 실내 위주로 ` : '';
          const answer = P.length && fixed ? fixed : P.length ? `${lead || ''}${why}구글 지도에서 "${mq}"(으)로 찾은 ${Math.min(3, P.length)}곳이에요. 영업시간과 이용 조건은 출발 전 확인이 필요해요.` : `${lead || ''}구글 지도에서 "${mq}"(으)로 찾은 곳이 없어요. 검색어를 바꿔 다시 물어봐 주세요.`;
          res.json({ text: JSON.stringify({ answer, picks: [], day: 0, loc: null, memo }), model: a.used, via: KEY ? 'aistudio' : 'vertex', finish: a.finish, searched: 'maps', places: P.slice(0, 3), sources: [] });
          return true;
        };
        if (lk.kind === 'place' && await mapsReply(q)) return;
        let found = '', events = null;
        if (lk.kind === 'event') {
          const E = await tour();
          if (E && E.length) {
            searched = 'tour'; events = E;
            found = E.map(x => `- ${x.name} | ${d8(x.start)}~${d8(x.end)} | ${x.addr}`).join('\n');
          } else {
            const isEx = /전시|미술|박물|갤러리|비엔날레/.test(q + uq);
            const mq = isEx ? '제주 미술관 전시관' : q;
            const none = E ? '한국관광공사에 지금 진행 중이거나 곧 열리는 제주 ' + (isEx ? '전시' : '행사') + ' 정보가 등록되어 있지 않아요.' : '행사 일정 정보를 지금 불러오지 못했어요.';
            const fixed = isEx ? `${none} 대신 전시를 볼 수 있는 곳을 구글 지도에서 찾았어요. 지금 어떤 전시를 하는지는 각 미술관 공식 안내에서 확인해 주세요.` : `${none} 대신 구글 지도에서 "${mq}"(으)로 찾은 곳이에요. 날짜가 지난 곳일 수 있으니 공식 안내에서 일정을 꼭 확인해 주세요.`;
            if (await mapsReply(mq, '', fixed)) return;
          }
        } else {
          const W = await web(q);
          if (W && W.text) { searched = 'google'; found = W.text; sources = W.src; }
          else if (await mapsReply(q)) return;
        }
        if (events) {
          body.contents.push({ role: 'model', parts: [{ text: a.text }] }, { role: 'user', parts: [{ text: `[검색 결과] (한국관광공사 행사 정보, 제주, 오늘 기준 진행 중이거나 60일 안에 시작, 검색어: ${q})\n${found}\n\n위 행사 목록만으로 처음 질문에 답해라.` }] });
          a = await ask();
          if (!a.fail) {
            res.json({ text: a.text, model: a.used, via: KEY ? 'aistudio' : 'vertex', finish: a.finish, searched, sources: [], events: events.slice(0, 8).map(x => ({ name: x.name, when: `${d8(x.start)}~${d8(x.end)}`, addr: x.addr })) });
            return;
          }
        }
        if (!events) {
        const how = searched ? '구글 검색' : '검색 결과 없음';
        body.contents.push({ role: 'model', parts: [{ text: a.text }] }, { role: 'user', parts: [{ text: `[검색 결과] (${how}, 검색어: ${q})\n${found || '검색을 하지 못했음 (검색 기능 한도 또는 설정 문제). 검색하지 못했다고 솔직히 말하고, 지도 앱에서 직접 찾아보라고 안내해라.'}\n\n위 검색 결과만으로 처음 질문에 답해라.` }] });
        a = await ask();
        }
      }
    }
    if (a.fail) { res.status(a.fail === 429 ? 429 : 502).json({ error: a.fail === 429 ? 'rate_limited' : a.fail === 403 ? 'billing' : 'upstream', status: a.fail }); return; }
    res.json({ text: a.text, model: a.used, via: KEY ? 'aistudio' : 'vertex', finish: a.finish, searched, sources });
  } catch (e) { console.error(e); res.status(500).json({ error: 'server' }); }
});
