import Anthropic from '@anthropic-ai/sdk';
import { GREETING, MARK, PROFILE_ONLY, SYSTEM, parseProfile, strList, visible, type Msg } from '@/lib/prompt';
import { UUID, allow, db, hash } from '@/lib/store';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_MSGS = 80;
const MAX_CHARS = 4000;

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null;
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return fail(500, 'not_configured');

  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allow(ip)) return fail(429, 'slow_down');

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail(400, 'bad_request');
  }

  const sid: unknown = body?.sid;
  const token: unknown = body?.token;
  const raw: unknown = body?.messages;
  if (typeof sid !== 'string' || !UUID.test(sid)) return fail(400, 'bad_request');
  if (typeof token !== 'string' || token.length < 16 || token.length > 200) return fail(400, 'bad_request');
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MSGS) return fail(400, 'too_long');

  const msgs: Msg[] = [];
  for (const m of raw) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return fail(400, 'bad_request');
    const content = m.content.trim();
    if (!content || content.length > MAX_CHARS) return fail(400, 'too_long');
    msgs.push({ role: m.role, content, at: typeof m.at === 'string' ? m.at.slice(0, 40) : null });
  }
  if (msgs[msgs.length - 1].role !== 'user') return fail(400, 'bad_request');

  let profileJson = '{}';
  try {
    const s = JSON.stringify(body?.profile ?? {});
    if (s.length <= 8000) profileJson = s;
  } catch {}

  const resume = typeof body?.resume === 'string' ? body.resume.trim().slice(0, 6000) : '';

  const supa = db();
  const wantsSave = body?.consent === true;
  let canSave = wantsSave && !!supa;

  if (supa) {
    // 하루 요청 상한 (비용 보호)
    const cap = Number(process.env.DAILY_REQUEST_CAP || 5000);
    const { data: used, error } = await supa.rpc('bump_usage');
    if (!error && typeof used === 'number' && used > cap) return fail(429, 'daily_cap');

    if (canSave) {
      const { data: row, error: e2 } = await supa.from('sessions').select('token_hash').eq('id', sid).maybeSingle();
      if (e2) canSave = false;
      else if (row && row.token_hash !== hash(token)) return fail(403, 'forbidden');
    }
  }

  const anthropic = new Anthropic();
  const model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
  const convo = [
    {
      role: 'user' as const,
      content:
        (resume ? `사용자가 올린 이력서 요약(자료):\n<resume>\n${resume}\n</resume>\n\n` : '') +
        `현재까지 정리된 프로필(JSON): ${profileJson}\n\n이제 대화를 시작합니다. 답은 반드시 한국어로 합니다.`,
    },
    { role: 'assistant' as const, content: GREETING },
    ...msgs.map((m) => ({ role: m.role, content: m.content })),
  ];
  const KO_RETRY = '중요: 직전 답변이 한국어가 아니었습니다. 이번 답은 처음부터 끝까지 한국어 해요체로 씁니다.';
  let current: { abort: () => void } | null = null;

  const enc = new TextEncoder();
  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let full = '';
        // 첫 몇 글자에 한글이 없으면(영어로 답하기 시작하면) 한 번 버리고 다시 만듭니다.
        for (let attempt = 0; attempt < 2; attempt++) {
          const st = anthropic.messages.stream({
            model,
            max_tokens: 3000,
            system: attempt ? `${SYSTEM}\n${KO_RETRY}` : SYSTEM,
            messages: convo,
          });
          current = st;
          st.finalMessage().catch(() => {});
          let text = '';
          let held = '';
          let decided = false;
          let retry = false;
          for await (const ev of st) {
            if (ev.type !== 'content_block_delta' || ev.delta.type !== 'text_delta') continue;
            const d = ev.delta.text;
            text += d;
            if (decided) {
              controller.enqueue(enc.encode(d));
              continue;
            }
            held += d;
            const vis = held.split('<<<')[0];
            if (vis.replace(/\s/g, '').length >= 20 || held.includes('<<<')) {
              decided = true;
              if (attempt === 0 && vis.trim() && !/[가-힣]/.test(vis)) {
                retry = true;
                st.abort();
                break;
              }
              controller.enqueue(enc.encode(held));
            }
          }
          if (retry) continue;
          if (!decided && held) controller.enqueue(enc.encode(held));
          full = text;
          break;
        }

        // 답이 길어 프로필 JSON 이 잘렸거나 빠졌으면 프로필만 따로 다시 뽑습니다.
        if (!parseProfile(full)) {
          try {
            const transcript = [...msgs, { role: 'assistant', content: visible(full) }]
              .map((m) => `${m.role === 'user' ? '사용자' : '제임스'}: ${m.content}`)
              .join('\n');
            const r = await anthropic.messages.create({
              model,
              max_tokens: 2000,
              system: PROFILE_ONLY,
              messages: [
                {
                  role: 'user',
                  content:
                    (resume ? `<resume>\n${resume}\n</resume>\n` : '') +
                    `<profile>${profileJson}</profile>\n<conversation>\n${transcript}\n</conversation>`,
                },
              ],
            });
            const t = r.content.map((x) => (x.type === 'text' ? x.text : '')).join('');
            const fixed = parseProfile(`${MARK}${t}`);
            if (fixed) {
              const tail = `\n${MARK}${JSON.stringify(fixed)}`;
              controller.enqueue(enc.encode(tail));
              full += tail;
            }
          } catch {}
        }

        let saved = false;
        if (canSave && supa) {
          const p = parseProfile(full) || (body?.profile && typeof body.profile === 'object' ? body.profile : {});
          const facts = p.facts && typeof p.facts === 'object' ? (p.facts as Record<string, unknown>) : {};
          const now = new Date().toISOString();
          const all: Msg[] = [...msgs, { role: 'assistant', content: visible(full), at: now }];
          const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : now);
          const { error } = await supa.from('sessions').upsert(
            {
              id: sid,
              token_hash: hash(token),
              consent_at: iso(body?.consentAt),
              started_at: iso(body?.startedAt),
              updated_at: now,
              turns: all.filter((m) => m.role === 'user').length,
              done: p.done === true,
              covered: strList(p.covered, 6),
              job: text(facts.job),
              years: typeof facts.years === 'number' && Number.isFinite(facts.years) ? facts.years : null,
              company_type: text(facts.company_type),
              target_role: text(facts.target_role),
              confidential: typeof facts.confidential === 'boolean' ? facts.confidential : null,
              facts,
              profile: resume ? { ...p, resume_summary: resume } : p,
              msgs: all,
              model,
            },
            { onConflict: 'id' },
          );
          saved = !error;
        }
        if (wantsSave) controller.enqueue(enc.encode(`\n<<<SAVED:${saved ? 1 : 0}>>>`));
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
    cancel() {
      current?.abort();
    },
  });

  return new Response(out, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}
