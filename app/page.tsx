'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { EXAMPLES, GREETING, TOPICS, parseProfile, strList, visible, type Msg, type Profile, type RecItem, type CoItem } from '@/lib/prompt';

type Consent = 'save' | 'local' | null;
type Saved = {
  v: 1;
  sid: string;
  token: string;
  startedAt: string;
  consent: Consent;
  consentAt: string | null;
  asked?: boolean;
  msgs: Msg[];
  profile: Profile | null;
  savedSids: string[];
  resume?: string | null;
  resumeStep?: 'ask' | 'done';
  recs?: Rec[] | null;
  recsAt?: string | null;
  ref?: string | null;
  feedback?: Record<string, { v: 'like' | 'dislike'; reason?: string; company?: string; title?: string }>;
};
type Rec = RecItem;
const LOADING_LINES = [
  '모아 둔 공고를 살펴보고 있어요',
  '원하시는 직군 공고만 추리고 있어요',
  '조건에 맞게 좁히고 있어요',
  '피하고 싶은 곳은 걸러내고 있어요',
  '경력과 맞는 레벨인지 보고 있어요',
  '추천 이유를 정리하고 있어요',
];

/** 추천 묶음 메시지를 모델이 읽을 수 있는 짧은 글로 바꾸고, 같은 역할이 이어지면 합칩니다. */
function forModel(msgs: Msg[]): Msg[] {
  const out: Msg[] = [];
  for (const m of msgs) {
    const content = m.recs
      ? (m.recs.length
          ? '[추천한 포지션] ' + m.recs.map((r) => `${r.company} - ${r.title}`).join(' / ')
          : '[추천한 포지션] 맞는 공고가 없었어요') +
        (m.companies?.length ? ` [추천한 회사] ${m.companies.map((c) => c.name).join(' / ')}` : '')
      : m.content;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n${content}`.slice(0, 3900);
    else out.push({ role: m.role, content: content.slice(0, 3900), at: m.at ?? null });
  }
  return out;
}

/** 내용 없는 익명 이용 기록. 실패해도 무시합니다. */
function track(name: 'start' | 'answer' | 'recs' | 'novel', sid: string, ref?: string | null, value?: string) {
  try {
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, sid, ref: ref ?? null, value }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

/** 캡처 이미지를 긴 변 1600px JPEG로 줄입니다(전송 용량을 줄이기 위해). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', 0.82));
}

const DISLIKE_REASONS = ['회사 규모·단계가 안 맞아요', '업종·도메인이 안 맞아요', '직무가 달라요', '레벨·연차가 안 맞아요', '근무지·근무 형태가 안 맞아요', '회사 자체가 끌리지 않아요'];
type SaveState = 'ok' | 'local' | 'fail';

const KEY = 'james-app-v1';
const LISTS: { k: string; label: string }[] = [
  { k: 'strengths', label: '강점' },
  { k: 'achievements', label: '대표 성과' },
  { k: 'next', label: '원하는 다음 자리' },
  { k: 'conditions', label: '조건' },
  { k: 'avoid', label: '피하고 싶은 것' },
  { k: 'open', label: '아직 확인하지 못한 것' },
];
const ERRORS: Record<string, string> = {
  slow_down: '요청이 많아 잠시 쉬어야 해요. 조금 뒤에 다시 보내 주세요.',
  daily_cap: '오늘 받을 수 있는 대화가 모두 찼어요. 내일 다시 찾아와 주세요.',
  too_long: '대화가 너무 길어졌어요. 처음부터 다시를 눌러 새로 시작해 주세요.',
  forbidden: '이 대화는 다른 브라우저에서 시작된 기록이에요. 처음부터 다시를 눌러 주세요.',
  not_configured: '서버 설정이 끝나지 않았어요. 운영자에게 알려 주세요.',
  too_big: '파일이 너무 커요. PDF는 4MB 이하, 이미지는 6장까지 올릴 수 있어요.',
  not_pdf: 'PDF 한 개 또는 이미지(캡처)만 읽을 수 있어요.',
  not_resume: '이력서로 보이지 않는 파일이에요. 다른 파일을 올리거나 이력서 없이 시작해 주세요.',
  read_failed: '이력서를 읽지 못했어요. 다시 올리거나 이력서 없이 시작해 주세요.',
};

function uuid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
}
function fresh(prev?: Saved): Saved {
  return {
    v: 1,
    sid: uuid(),
    token: prev?.token ?? uuid() + uuid(),
    startedAt: new Date().toISOString(),
    consent: prev?.consent ?? null,
    consentAt: prev?.consentAt ?? null,
    msgs: [],
    profile: null,
    savedSids: prev?.savedSids ?? [],
    resume: null,
    resumeStep: 'ask',
    recs: null,
    recsAt: null,
    ref: prev?.ref ?? null,
  };
}
function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export default function Page() {
  const [s, setS] = useState<Saved | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('local');
  const [view, setView] = useState<'chat' | 'profile'>('chat');
  const [copyMsg, setCopyMsg] = useState('');
  const [armed, setArmed] = useState<'reset' | 'wipe' | null>(null);
  const [canListen, setCanListen] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [recState, setRecState] = useState<'idle' | 'loading' | 'empty' | 'nopool' | 'error'>('idle');
  const [recErr, setRecErr] = useState('');
  const [exOpen, setExOpen] = useState(false);
  const [loadLine, setLoadLine] = useState(0);
  useEffect(() => {
    if (recState !== 'loading') return;
    setLoadLine(0);
    const t = setInterval(() => setLoadLine((i) => Math.min(i + 1, LOADING_LINES.length - 1)), 1600);
    return () => clearInterval(t);
  }, [recState]);
  const fileRef = useRef<HTMLInputElement>(null);

  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recRef = useRef<any>(null);
  const baseRef = useRef('');
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 저장된 대화 불러오기 (이 브라우저에만 있는 사본)
  useEffect(() => {
    let loaded: Saved | null = null;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.v === 1 && typeof raw.sid === 'string' && Array.isArray(raw.msgs)) loaded = raw as Saved;
    } catch {}
    if (loaded && loaded.recs?.length && !loaded.msgs.some((m) => m.recs)) {
      loaded = { ...loaded, msgs: [...loaded.msgs, { role: 'assistant', content: '', recs: loaded.recs, at: loaded.recsAt ?? null }] };
    }
    let init = loaded ?? fresh();
    // ?ref=이름 으로 들어오면 유입 경로로 기억합니다(처음 한 번).
    try {
      const r = new URLSearchParams(window.location.search).get('ref') || '';
      if (!init.ref && /^[\w가-힣-]{1,40}$/.test(r)) {
        init = { ...init, ref: r };
        localStorage.setItem(KEY, JSON.stringify(init));
      }
    } catch {}
    setS(init);
    setSaveState(init.consent === 'save' ? 'ok' : 'local');
    const w = window as any;
    setCanListen(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    setCanSpeak('speechSynthesis' in window);
  }, []);

  const commit = useCallback((next: Saved) => {
    setS(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }, []);

  // 기본은 맨 아래로. 방금 추천이 붙었으면 그 묶음의 맨 위(자기소개, 첫 카드)부터 보이게 합니다.
  const lastIsRecs = !!s?.msgs.length && !!s.msgs[s.msgs.length - 1].recs;
  const lastIsRecsRef = useRef(false);
  lastIsRecsRef.current = lastIsRecs && recState !== 'loading' && streaming === null;
  function settle() {
    const el = logRef.current;
    if (!el) return;
    if (lastIsRecsRef.current) {
      const blocks = el.querySelectorAll<HTMLElement>('.recs:not(.loading)');
      const last = blocks[blocks.length - 1];
      if (last) {
        el.scrollTop += last.getBoundingClientRect().top - el.getBoundingClientRect().top - 12;
        return;
      }
    }
    el.scrollTop = el.scrollHeight;
  }
  useEffect(() => {
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.msgs.length, streaming, notice, recState]);

  // 키보드가 올라오면 앱 높이를 실제로 보이는 영역에 맞추고, 마지막 질문이 입력창 바로 위에 보이게 합니다.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const fit = () => {
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
      requestAnimationFrame(settle);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, []);

  const grow = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 140) + 'px';
  };
  useEffect(grow, [input]);

  function speak(text: string) {
    if (!voiceOn || !canSpeak) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      window.speechSynthesis.speak(u);
    } catch {}
  }

  async function send(raw: string, base?: Saved) {
    const textIn = raw.trim();
    const cur = base ?? s;
    if (!cur || busy || !textIn) return;
    stopListening();
    setBusy(true);
    setNotice('');
    setInput('');
    const withUser: Saved = { ...cur, resumeStep: 'done', msgs: [...cur.msgs, { role: 'user', content: textIn, at: new Date().toISOString() }] };
    commit(withUser);
    setExOpen(false);
    if (!cur.msgs.some((m) => m.role === 'user')) track('answer', cur.sid, cur.ref);
    setStreaming('');
    const rollback = (code?: string) => {
      commit(cur);
      setInput(textIn);
      setNotice((code && ERRORS[code]) || '답을 받지 못했어요. 연결을 확인하고 다시 보내 주세요.');
    };
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sid: withUser.sid,
          token: withUser.token,
          consent: withUser.consent === 'save',
          consentAt: withUser.consentAt,
          startedAt: withUser.startedAt,
          messages: forModel(withUser.msgs),
          profile: withUser.profile ?? {},
          resume: withUser.resume ?? null,
        }),
      });
      if (!res.ok || !res.body) {
        let code: string | undefined;
        try {
          code = (await res.json()).error;
        } catch {}
        rollback(code);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = '';
      // 받은 글자를 한꺼번에 뿌리지 않고 읽을 수 있는 속도로 천천히 보여줍니다.
      let shown = 0;
      const pace = setInterval(() => {
        const vis = visible(full);
        if (shown >= vis.length) return;
        const backlog = vis.length - shown;
        shown = Math.min(vis.length, shown + (backlog > 400 ? 3 : backlog > 200 ? 2 : 1));
        setStreaming(vis.slice(0, shown));
      }, 45);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          full += dec.decode(value, { stream: true });
        }
        full += dec.decode();
        while (shown < visible(full).length) await new Promise((r) => setTimeout(r, 60));
      } finally {
        clearInterval(pace);
      }
      const reply = visible(full) || '죄송해요, 방금 답을 만들지 못했어요. 한 번만 다시 말씀해 주시겠어요?';
      const profile = parseProfile(full) ?? withUser.profile;
      const saved = full.includes('<<<SAVED:1>>>');
      const next: Saved = {
        ...withUser,
        msgs: [...withUser.msgs, { role: 'assistant', content: reply, at: new Date().toISOString() }],
        profile,
        savedSids: saved && !withUser.savedSids.includes(withUser.sid) ? [...withUser.savedSids, withUser.sid] : withUser.savedSids,
      };
      commit(next);
      if (withUser.consent === 'save') setSaveState(saved ? 'ok' : 'fail');
      speak(reply);
      // 세 주제가 처음 다 채워지면(도중에 미리 본 추천이 있어도) 완성된 프로필로 다시 추천합니다.
      if (profile && ((profile.done === true && withUser.profile?.done !== true) || profile.rerec === true)) recommend(next);
    } catch {
      rollback();
    } finally {
      setStreaming(null);
      setBusy(false);
    }
  }

  async function recommend(base?: Saved) {
    const cur = base ?? s;
    if (!cur || (!cur.profile && !cur.resume) || recState === 'loading') return;
    setRecState('loading');
    try {
      const res = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sid: cur.sid,
          token: cur.token,
          consent: cur.consent === 'save',
          profile: cur.profile ?? {},
          resume: cur.resume ?? null,
          feedback: Object.entries(cur.feedback ?? {}).map(([id, f]) => ({ id, ...f })),
          shown: cur.msgs.flatMap((m) => (m.recs ?? []).map((r) => r.id)).slice(-30),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.recs)) {
        setRecErr([res.status, data.error, data.detail].filter(Boolean).join(' · '));
        setRecState(data.error === 'no_jobs' ? 'nopool' : 'error');
        return;
      }
      const list = data.recs as Rec[];
      const cos = (Array.isArray(data.companies) ? data.companies : []) as CoItem[];
      if (list.length === 0 && cos.length === 0 && data.pool === 0) {
        setRecState('nopool');
        return;
      }
      setS((prev) => {
        if (!prev || prev.sid !== cur.sid) return prev;
        const now = new Date().toISOString();
        const next: Saved = {
          ...prev,
          msgs: [...prev.msgs, { role: 'assistant', content: '', recs: list, companies: cos, at: now }],
          recs: list.length ? list : prev.recs,
          recsAt: list.length ? now : prev.recsAt,
        };
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      track('recs', cur.sid, cur.ref, String(list.length));
      setRecState('idle');
    } catch (e) {
      setRecErr(e instanceof Error ? e.message.slice(0, 80) : 'network');
      setRecState('error');
    }
  }

  function react(r: Rec, v: 'like' | 'dislike', reason?: string) {
    if (!s) return;
    const fb = { ...(s.feedback ?? {}), [r.id]: { v, reason, company: r.company, title: r.title } };
    commit({ ...s, feedback: fb });
    if (v === 'dislike' && !reason) return; // 이유를 고르면 그때 서버에 남깁니다
    fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sid: s.sid, token: s.token, consent: s.consent === 'save', jobId: r.id, verdict: v, reason, company: r.company, title: r.title }),
    }).catch(() => {});
  }

  function answerNovel(i: number, v: 'yes' | 'no') {
    if (!s) return;
    commit({ ...s, msgs: s.msgs.map((m, k) => (k === i ? { ...m, novel: v } : m)) });
    track('novel', s.sid, s.ref, v);
  }

  async function copyText(t: string) {
    try {
      await navigator.clipboard.writeText(t);
      setCopyMsg('복사했어요.');
    } catch {
      setCopyMsg('복사하지 못했어요. 직접 선택해 복사해 주세요.');
    }
  }

  async function uploadResume(list: FileList | null | undefined) {
    const files = list ? Array.from(list) : [];
    if (!s || !files.length || uploading) return;
    setNotice('');
    const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if ((pdfs.length && (pdfs.length > 1 || imgs.length)) || (!pdfs.length && !imgs.length)) return setNotice(ERRORS.not_pdf);
    if (imgs.length > 6 || (pdfs[0] && pdfs[0].size > 4 * 1024 * 1024)) return setNotice(ERRORS.too_big);
    setUploading(true);
    try {
      const form = new FormData();
      if (pdfs[0]) form.append('file', pdfs[0]);
      else for (const [i, f] of imgs.entries()) form.append('file', await shrink(f), `capture-${i + 1}.jpg`);
      const res = await fetch('/api/resume', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.text !== 'string') {
        setNotice(ERRORS[data.error] || ERRORS.read_failed);
        return;
      }
      // 첫 화면에서 바로 올린 경우: 저장하지 않는 상태로 시작합니다.
      track('start', s.sid, s.ref);
      const next: Saved = { ...s, consent: s.consent ?? 'local', asked: s.asked ?? !!s.consent, resume: data.text, resumeStep: 'done' };
      commit(next);
      await send(pdfs[0] ? '이력서를 올렸어요.' : '프로필 캡처를 올렸어요.', next);
    } catch {
      setNotice(ERRORS.read_failed);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }
  function skipResume() {
    if (!s) return;
    commit({ ...s, resume: null, resumeStep: 'done' });
    focusIfDesktop();
  }

  // 시작할 때는 저장하지 않고, 첫 답변 뒤에 저장 여부를 한 번만 묻습니다.
  // 폰에서는 자동으로 입력창에 초점을 주지 않습니다(키보드가 올라와 질문을 가립니다).
  function focusIfDesktop() {
    try {
      if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    } catch {
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function start() {
    if (!s) return;
    // 예전에 저장에 동의해 둔 경우는 그대로 두고, 처음이면 저장하지 않는 상태로 시작합니다.
    commit({ ...s, consent: s.consent ?? 'local', consentAt: s.consent ? s.consentAt : null, asked: s.asked ?? !!s.consent, resume: null, resumeStep: 'done' });
    track('start', s.sid, s.ref);
    setSaveState(s.consent === 'save' ? 'ok' : 'local');
    focusIfDesktop();
  }
  function answerSave(yes: boolean) {
    if (!s) return;
    commit({ ...s, asked: true, consent: yes ? 'save' : 'local', consentAt: yes ? new Date().toISOString() : null });
    setSaveState(yes ? 'ok' : 'local');
    focusIfDesktop();
  }

  function choose(c: 'save' | 'local') {
    if (!s) return;
    commit({ ...s, consent: c, consentAt: c === 'save' ? new Date().toISOString() : null, asked: true });
    track('start', s.sid, s.ref);
    setSaveState(c === 'save' ? 'ok' : 'local');
    focusIfDesktop();
  }

  function arm(kind: 'reset' | 'wipe'): boolean {
    if (armed === kind) {
      if (armTimer.current) clearTimeout(armTimer.current);
      setArmed(null);
      return true;
    }
    setArmed(kind);
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed(null), 4000);
    return false;
  }
  function reset() {
    if (!s || busy) return;
    commit(fresh(s));
    setInput('');
    setView('chat');
    setNotice('');
    setRecState('idle');
  }
  async function wipe() {
    if (!s || busy || !arm('wipe')) return;
    try {
      if (s.savedSids.length) {
        const res = await fetch('/api/session', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sids: s.savedSids, token: s.token }),
        });
        if (!res.ok) throw new Error('failed');
      }
      commit({ ...fresh(), token: s.token, ref: s.ref ?? null });
      setSaveState('local');
      setNotice('저장된 기록을 지웠어요. 다시 시작하려면 저장 여부를 골라 주세요.');
    } catch {
      setNotice('기록을 지우지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  function stopListening() {
    try {
      recRef.current?.stop();
    } catch {}
  }
  function toggleMic() {
    if (listening) return stopListening();
    const w = window as any;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return;
    try {
      window.speechSynthesis?.cancel();
      const rec = new Rec();
      rec.lang = 'ko-KR';
      rec.interimResults = true;
      rec.continuous = true;
      baseRef.current = input ? input.replace(/\s*$/, ' ') : '';
      rec.onresult = (e: any) => {
        let fin = '';
        let interim = '';
        for (let i = 0; i < e.results.length; i++) {
          if (e.results[i].isFinal) fin += e.results[i][0].transcript;
          else interim += e.results[i][0].transcript;
        }
        setInput(baseRef.current + fin + interim);
      };
      rec.onend = () => setListening(false);
      rec.onerror = (e: any) => {
        setListening(false);
        if (e?.error === 'not-allowed') setNotice('마이크 사용이 막혀 있어요. 브라우저 주소창에서 마이크를 허용해 주세요.');
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  function copyProfile() {
    const p = s?.profile || {};
    const out: string[] = [];
    if (str(p.headline)) out.push(str(p.headline));
    if (p.done === true && str(p.intro)) out.push(`\n[면접용 자기소개]\n${str(p.intro)}`);
    if (str(p.summary)) out.push(str(p.summary));
    for (const { k, label } of LISTS) {
      const a = strList(p[k]);
      if (a.length) out.push(`\n[${label}]\n` + a.map((x) => '- ' + x).join('\n'));
    }
    const text = out.join('\n');
    if (!text) return setCopyMsg('아직 복사할 내용이 없어요.');
    navigator.clipboard.writeText(text).then(
      () => setCopyMsg('복사했어요.'),
      () => setCopyMsg('복사하지 못했어요. 프로필을 직접 선택해 복사해 주세요.'),
    );
  }

  const p = s?.profile || {};
  const covered = strList(p.covered).filter((k) => TOPICS.some((t) => t.k === k));
  const chosen = s?.consent === 'save' || s?.consent === 'local';
  const needsResume = false; // 이력서 올리기는 첫 화면에서 고릅니다
  const nextTopic = p.done === true ? null : TOPICS.find((t) => !covered.includes(t.k));
  // 이력서를 올렸으면 이력서로 만든 답변 초안을, 아니면 일반 예시를 보여줍니다.
  const drafts = s?.resume && p.done !== true ? strList(p.suggest, 2) : [];
  const examples = !busy && !input && streaming === null ? (drafts.length ? drafts : nextTopic ? EXAMPLES[nextTopic.k] : null) : null;
  const firstRec = s?.msgs.findIndex((x) => x.recs) ?? -1;
  const hasRecs = firstRec >= 0;
  const canRecommend = !!s && (covered.length >= 1 || !!s.resume) && !busy;
  const left = TOPICS.length - covered.length;
  const saveText =
    saveState === 'ok'
      ? '저장에 동의하셨어요. 대화가 운영자에게 저장돼요.'
      : saveState === 'fail'
        ? '지금은 서버에 저장되지 않고 있어요. 대화는 이 브라우저에만 남아요.'
        : '대화는 운영자에게 저장되지 않고 이 브라우저에만 남아요.';

  // 아직 아무것도 시작하지 않았으면(예전에 동의해 둔 브라우저, '처음부터 다시' 직후 포함) 첫 화면을 보여줍니다.
  const showHero = !!s && s.msgs.length === 0 && (s.resumeStep ?? 'ask') === 'ask';

  return (
    <div className="app" data-view={view}>
      <header className="top">
        <div className="brand">
          <h1>제임스</h1>
          <span>3분 대화로 찾는 다음 포지션</span>
        </div>
        {s?.consent === 'save' && (
          <button type="button" className="ghost" onClick={wipe}>
            {armed === 'wipe' ? '저장된 기록을 모두 지울까요? 한 번 더 누르세요' : '내 기록 삭제'}
          </button>
        )}
        <button type="button" className="ghost" onClick={reset}>
          처음부터 다시
        </button>
      </header>

      {showHero && (
        <main className="hero">
          <div className="hero-in">
            <div className="hero-copy">
              <h2>3분이면 맞는 포지션을 골라 드려요</h2>
              <div className="hero-choices">
                <button type="button" className="hero-choice primary" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  <strong>{uploading ? '읽고 있어요…' : '이력서나 LinkedIn 캡처 올리기'}</strong>
                  <span>PDF 한 개 또는 캡처 이미지 6장까지. 파일은 보관하지 않아요.</span>
                </button>
                <button type="button" className="hero-choice" disabled={uploading} onClick={start}>
                  <strong>제임스와 대화하며 포지션 찾기</strong>
                  <span>올릴 게 없어도 돼요. 질문 서너 개에 답하면 돼요.</span>
                </button>
              </div>
              {notice && <div className="notice" role="status">{notice}</div>}
              <p className="hero-fine">
                대화는 동의하기 전까지 저장하지 않아요. 답변을 만들기 위해 내용이 AI 모델 제공사(Anthropic)로 전달돼요.{' '}
                <Link href="/privacy">개인정보 처리 안내</Link>
              </p>
            </div>
          </div>
        </main>
      )}
      <main className="split" style={showHero ? { display: 'none' } : undefined}>
        <section className="chat" aria-label="제임스와의 대화">
          <ul className="topics" aria-label="제임스가 파악한 주제">
            {TOPICS.map((t) => (
              <li key={t.k} className={covered.includes(t.k) ? 'on' : undefined}>{t.label}</li>
            ))}
          </ul>
          <button type="button" className="peek" onClick={() => setView('profile')}>
            <span className="peek-text">
              <strong>내 커리어 프로필</strong>
              <span>
                {p.done === true
                  ? '정리가 끝났어요. 아래에서 추천 포지션을 확인하세요'
                  : covered.length === 0
                    ? `질문 ${TOPICS.length}개면 포지션을 추천해요`
                    : `추천까지 질문 ${left}개 남았어요. 지금 바로 볼 수도 있어요`}
              </span>
            </span>
            <span className="peek-go">프로필 보기 ›</span>
            <span className="peek-bar" aria-hidden="true">
              <i style={{ width: `${p.done === true ? 100 : Math.round((covered.length / TOPICS.length) * 100)}%` }} />
            </span>
          </button>
          <div className="log" ref={logRef} aria-live="polite">
            <div className="msg a"><span className="who">제임스</span>{GREETING}</div>
            {s?.msgs.map((m, i) =>
              m.recs ? (
                <div key={i} className="recs">
                {i === firstRec && p.done === true && str(p.intro) && (
                  <div className="intro">
                    <div className="intro-head">
                      <strong>면접에서 쓸 자기소개</strong>
                      <button type="button" className="ghost" onClick={() => copyText(str(p.intro))}>복사</button>
                    </div>
                    <p>{str(p.intro)}</p>
                    <span className="rec-note">말씀하신 사실로만 썼어요. 내 말투로 고쳐서 쓰세요.{copyMsg ? ` ${copyMsg}` : ''}</span>
                  </div>
                )}
                  {m.recs.length > 0 ? (
                    <>
                      <strong>제임스가 고른 포지션 {m.recs.length}개</strong>
                    {m.recs.map((r) => (
                      <div key={r.id} className="rec">
                        <div className="rec-meta">
                          {r.company}
                          {r.location ? ` · ${r.location}` : ''}
                          {r.employment ? ` · ${r.employment}` : ''}
                        </div>
                        <div className="rec-title">{r.title}</div>
                        {r.reason && <p>{r.reason}</p>}
                        {r.tradeoff && <p className="rec-trade">확인할 점: {r.tradeoff}</p>}
                        <div className="rec-fb">
                          {(() => {
                            const f = s?.feedback?.[r.id];
                            if (f?.v === 'like') return <span className="rec-note">관심 있다고 남겼어요. 비슷한 자리를 더 찾아볼게요.</span>;
                            if (f?.v === 'dislike' && f.reason) return <span className="rec-note">“{f.reason}” 다음 추천에서 걸러요.</span>;
                            if (f?.v === 'dislike')
                              return (
                                <div className="chips">
                                  <span className="rec-note">어떤 점이 안 맞나요? 다음 추천에서 걸러요.</span>
                                  {DISLIKE_REASONS.map((x) => (
                                    <button key={x} type="button" onClick={() => react(r, 'dislike', x)}>{x}</button>
                                  ))}
                                </div>
                              );
                            return (
                              <>
                                <button type="button" onClick={() => react(r, 'like')}>관심 있어요</button>
                                <button type="button" onClick={() => react(r, 'dislike')}>별로예요</button>
                              </>
                            );
                          })()}
                        </div>
                        <a
                          className="rec-link"
                          href={`/api/go?j=${encodeURIComponent(r.id)}&s=${s?.sid ?? ''}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          공고 원문 보기
                        </a>
                      </div>
                    ))}
                      <span className="rec-note">회사 채용 페이지에 공개된 공고 중에서 골랐어요. 마감 여부는 원문에서 확인해 주세요.</span>
                      <div className="rec-fb novel">
                        {m.novel ? (
                          <span className="rec-note">알려주셔서 고마워요.</span>
                        ) : (
                          <div className="chips">
                            <span className="rec-note">이 중에 몰랐던 공고가 있었나요?</span>
                            <button type="button" onClick={() => answerNovel(i, 'yes')}>있었어요</button>
                            <button type="button" onClick={() => answerNovel(i, 'no')}>다 아는 공고예요</button>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="rec-note">지금 모아 둔 공고 중에는 딱 맞는 자리가 없어요. 조건을 더 이야기해 주시면 다시 찾아볼게요.</span>
                  )}
                  {m.companies && m.companies.length > 0 && (
                    <>
                      <strong className="co-head">{m.recs.length ? '이런 회사도 잘 맞아요' : '대신 이런 회사가 잘 맞아요'}</strong>
                      {m.companies.map((c) => (
                        <div key={c.id} className="rec co">
                          <div className="rec-meta">{c.stage} · {c.industry}</div>
                          <div className="rec-title">{c.name}</div>
                          {c.reason && <p>{c.reason}</p>}
                          <a
                            className="rec-link"
                            href={`/api/go?c=${encodeURIComponent(c.id)}&s=${s?.sid ?? ''}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            채용 페이지 보기
                          </a>
                        </div>
                      ))}
                      <span className="rec-note">지금 열린 공고가 없을 수도 있어요. 채용 페이지에서 관심 등록을 해 두면 좋아요.</span>
                    </>
                  )}
                </div>
              ) : (
                <div key={i} className={'msg ' + (m.role === 'user' ? 'u' : 'a')}>
                  {m.role !== 'user' && <span className="who">제임스</span>}
                  {m.content}
                </div>
              ),
            )}
            {streaming !== null && (
              <div className={'msg a' + (streaming ? '' : ' wait')}>
                <span className="who">제임스</span>
                {streaming || '생각하고 있어요…'}
              </div>
            )}
            {recState === 'loading' && (
              <div className="recs loading" aria-live="polite">
                <span className="load-line" key={loadLine}>{LOADING_LINES[loadLine]}</span>
                <div className="skel" />
                <div className="skel" />
              </div>
            )}
            {recState === 'nopool' && <span className="rec-note">추천할 공고를 아직 모으는 중이에요. 조금 뒤에 다시 눌러 주세요.</span>}
            {recState === 'error' && <span className="rec-note">포지션을 불러오지 못했어요. 다시 눌러 주세요.{recErr ? ` (${recErr})` : ''}</span>}
            {canRecommend && recState !== 'loading' && streaming === null && (
              <button type="button" className="ghost rec-btn" onClick={() => recommend()}>
                {hasRecs ? '다른 포지션 다시 추천받기' : '지금까지 이야기로 포지션 추천받기'}
              </button>
            )}
            {notice && <div className="notice" role="status">{notice}</div>}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            {s && !chosen && (
              <div className="consent">
                <strong>시작하기 전에 대화 저장 여부를 골라 주세요</strong>
                <p>
                  저장에 동의하면 대화 내용과 정리된 프로필이 운영자에게 저장되고, 서비스 개선과 분석에 쓰여요. 이름이나 연락처는
                  받지 않아요. 이력서를 올리면 파일은 저장하지 않고 이름과 연락처를 뺀 경력 요약만 남겨요. 주민등록번호, 연락처, 계좌 같은 정보는 적지 말아 주세요. 저장한 기록은 위쪽의 내 기록 삭제로 언제든
                  지울 수 있어요. 어느 쪽을 고르든 답변을 만들기 위해 대화가 AI 모델 제공사(Anthropic)로 전달돼요. 자세한 내용은{' '}
                  <Link href="/privacy">개인정보 처리 안내</Link>에 있어요.
                </p>
                <div className="consent-btns">
                  <button type="button" className="send" onClick={() => choose('save')}>동의하고 시작</button>
                  <button type="button" className="ghost" onClick={() => choose('local')}>저장하지 않고 써보기</button>
                </div>
              </div>
            )}
            {needsResume && (
              <div className="consent">
                <strong>이력서가 있으면 올려 주세요</strong>
                <p>
                  제임스가 먼저 읽고, 거기에 없는 것만 물어봐요. PDF 이력서도 되고, LinkedIn 프로필 화면을 캡처한 이미지(최대 6장)도 돼요. 파일은
                  보관하지 않아요.
                </p>
                <div className="consent-btns">
                  <input
                    ref={fileRef}
                    id="resume-file"
                    type="file"
                    accept="application/pdf,.pdf,image/*"
                    multiple
                    hidden
                    onChange={(e) => uploadResume(e.target.files)}
                  />
                  <button type="button" className="send" disabled={uploading || busy} onClick={() => fileRef.current?.click()}>
                    {uploading ? '읽고 있어요…' : '이력서·캡처 올리기'}
                  </button>
                  <button type="button" className="ghost" disabled={uploading || busy} onClick={skipResume}>
                    없이 시작
                  </button>
                </div>
              </div>
            )}
            {chosen && !needsResume && (
              <>
                {s?.consent === 'local' && s.asked === false && s.msgs.some((m) => m.role === 'user') && !busy && (
                  <div className="ask-save">
                    <span>
                      이 대화를 저장해 서비스 개선에 써도 될까요? 이름과 연락처는 받지 않고, 언제든 지울 수 있어요.{' '}
                      <Link href="/privacy">자세히</Link>
                    </span>
                    <span className="ask-save-btns">
                      <button type="button" onClick={() => answerSave(true)}>좋아요</button>
                      <button type="button" onClick={() => answerSave(false)}>저장 안 함</button>
                    </span>
                  </div>
                )}
                {canRecommend && p.done !== true && !hasRecs && recState !== 'loading' && (
                  <button
                    type="button"
                    className="early"
                    onClick={() => {
                      recommend();
                      setTimeout(() => logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' }), 50);
                    }}
                  >
                    <span>바쁘시면 지금까지 이야기로 먼저 볼 수 있어요</span>
                    <strong>포지션 보기 ›</strong>
                  </button>
                )}
                {examples && (
                  <div className="examples">
                    <button type="button" className="ex-toggle" aria-expanded={exOpen} onClick={() => setExOpen((v) => !v)}>
                      {drafts.length ? '이력서로 만든 답변 초안 보기' : '답변 예시 보기'} <span aria-hidden="true">{exOpen ? '▴' : '▾'}</span>
                    </button>
                    {exOpen && <span>{drafts.length ? '이력서를 바탕으로 만든 답변 초안이에요. 누르면 입력창에 들어가요. 내 말로 고쳐서 보내세요.' : '이 정도 길이면 충분해요. 누르면 입력창에 들어가고, 고쳐서 보낼 수 있어요.'}</span>}
                    {exOpen && examples.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setInput(ex);
                          setExOpen(false);
                          inputRef.current?.focus();
                        }}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                )}
                <div className="row">
                  <textarea
                    id="input"
                    ref={inputRef}
                    rows={1}
                    value={input}
                    maxLength={4000}
                    placeholder="두세 문장이면 충분해요"
                    aria-label="제임스에게 보낼 말"
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        send(input);
                      }
                    }}
                  />
                  {canListen && (
                    <button
                      type="button"
                      className={'mic' + (listening ? ' live' : '')}
                      onClick={toggleMic}
                      aria-pressed={listening}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {listening ? (
                          <rect x="7" y="7" width="10" height="10" rx="2" />
                        ) : (
                          <>
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                          </>
                        )}
                      </svg>
                      <span className="mic-label">{listening ? '듣는 중 · 멈추기' : '말로 하기'}</span>
                    </button>
                  )}
                  <button type="submit" className="send" disabled={busy || !input.trim()}>보내기</button>
                </div>
                <div className="hint">
                  {input.length > 0 && (
                    <span className={'count' + (input.length > 300 ? ' over' : '')}>
                      {input.length > 300 ? `${input.length}자 · 핵심만 짧게 써도 충분해요` : `${input.length}자 · 300자 안쪽이면 좋아요`}
                    </span>
                  )}
                  <span className="keys">Enter로 보내고, Shift+Enter로 줄을 바꿔요.</span>
                  {canSpeak && (
                    <label>
                      <input
                        type="checkbox"
                        id="voice"
                        checked={voiceOn}
                        onChange={(e) => {
                          setVoiceOn(e.target.checked);
                          if (!e.target.checked) window.speechSynthesis.cancel();
                        }}
                      />{' '}
                      제임스 답변을 소리로 듣기
                    </label>
                  )}
                  <span>{saveText}</span>
                </div>
              </>
            )}
          </form>
        </section>

        <aside className="profile" aria-label="제임스가 정리한 커리어 프로필">
          <button type="button" className="back" onClick={() => setView('chat')}>‹ 대화로 돌아가기</button>
          <div className="card">
            <div>
              <div className="eyebrow">
                제임스가 정리한 커리어 프로필 · {p.done === true ? '세 주제 모두 파악' : `${TOPICS.length}개 주제 중 ${covered.length}개 파악`}
              </div>
              <h2 className={str(p.headline) ? undefined : 'empty'}>
                {str(p.headline) || '이야기를 시작하면 여기에 한 줄 소개가 생겨요'}
              </h2>
            </div>
            {p.done === true && str(p.intro) && (
              <div className="sec">
                <h3>면접용 자기소개</h3>
                <p>{str(p.intro)}</p>
              </div>
            )}
            <p className={str(p.summary) ? undefined : 'empty'}>
              {str(p.summary) || '말씀하신 내용만 적어요. 제임스가 짐작한 내용은 넣지 않아요.'}
            </p>
            {LISTS.map(({ k, label }) => {
              const items = strList(p[k]);
              if (k === 'open' && !items.length) return null;
              return (
                <div key={k} className={'sec' + (k === 'open' ? ' open' : '')}>
                  <h3>{label}</h3>
                  {items.length ? (
                    <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  ) : (
                    <div className="empty">아직 이야기 전이에요</div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="actions">
            <button type="button" className="send" onClick={copyProfile}>프로필 복사</button>
            <span role="status">{copyMsg}</span>
          </div>
        </aside>
      </main>
    </div>
  );
}
