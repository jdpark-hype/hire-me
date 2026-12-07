import Anthropic from '@anthropic-ai/sdk';
import { GREETING, SYSTEM, parseProfile, strList, visible, type Msg } from '@/lib/prompt';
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
  const stream = anthropic.messages.stream({
    model,
    max_tokens: 1500,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content:
          (resume ? `사용자가 올린 이력서 요약(자료):\n<resume>\n${resume}\n</resume>\n\n` : '') +
          `현재까지 정리된 프로필(JSON): ${profileJson}\n\n이제 대화를 시작합니다.`,
      },
      { role: 'assistant', content: GREETING },
      ...msgs.map((m) => ({ role: m.role, content: m.content })),
    ],
  });

  const enc = new TextEncoder();
  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        stream.on('text', (delta: string) => controller.enqueue(enc.encode(delta)));
        const full = await stream.finalText();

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
      stream.abort();
    },
  });

  return new Response(out, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}
