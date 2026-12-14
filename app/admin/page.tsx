'use client';

import { useState } from 'react';

type Row = {
  id: string;
  started_at: string | null;
  updated_at: string;
  turns: number;
  done: boolean;
  covered: string[];
  job: string | null;
  years: number | null;
  company_type: string | null;
  target_role: string | null;
  confidential: boolean | null;
  facts: Record<string, unknown>;
  profile: Record<string, unknown>;
  msgs: { role: string; content: string; at?: string | null }[];
  model: string | null;
};

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(v: unknown): string {
  let t = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // 스프레드시트 수식 실행 방지
  return '"' + t.replace(/"/g, '""') + '"';
}

export default function Admin() {
  const [key, setKey] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState('');
  const [collectMsg, setCollectMsg] = useState('');
  const [funnel, setFunnel] = useState<any>(null);

  async function collect() {
    setCollectMsg('공고를 모으는 중이에요. 1~2분 걸릴 수 있어요.');
    try {
      const res = await fetch('/api/cron/collect', { headers: { 'x-admin-key': key } });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setCollectMsg(res.status === 403 ? '운영자 키가 맞지 않아요.' : `수집에 실패했어요. (${res.status}${d.detail ? ': ' + d.detail : ''})`);
      const parts = Object.entries(d.report || {}).map(([k, v]) => `${k} ${v}`);
      setCollectMsg(`저장 ${d.saved}건, 내린 공고 ${d.closed}건, 현재 공개 중 ${d.active ?? '?'}건 (${parts.join(', ')})`);
    } catch {
      setCollectMsg('수집에 실패했어요. 연결을 확인해 주세요.');
    }
  }

  async function load(e: React.FormEvent) {
    e.preventDefault();
    setMsg('불러오는 중이에요.');
    try {
      const res = await fetch('/api/admin/export', { headers: { 'x-admin-key': key } });
      if (res.status === 403) return setMsg('운영자 키가 맞지 않아요.');
      if (res.status === 503) return setMsg('데이터베이스가 연결되어 있지 않아요. SUPABASE 환경 변수를 확인해 주세요.');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        return setMsg(`불러오지 못했어요. (${res.status}${d.detail ? ': ' + d.detail : ''})`);
      }
      const d = await res.json();
      setRows(d.sessions as Row[]);
      setFunnel(d.funnel ?? null);
      setMsg('');
    } catch {
      setMsg('불러오지 못했어요. 연결을 확인해 주세요.');
    }
  }

  const n = rows?.length ?? 0;
  const done = rows?.filter((r) => r.done).length ?? 0;
  const avg = n ? (rows!.reduce((a, r) => a + r.turns, 0) / n).toFixed(1) : '0';
  const stamp = new Date().toISOString().slice(0, 10);

  function csv() {
    if (!rows) return;
    const cols = ['id', 'started_at', 'updated_at', 'turns', 'done', 'covered', 'job', 'years', 'level', 'industry', 'company_type', 'target_role', 'target_company', 'location', 'work_mode', 'timing', 'comp', 'confidential', 'model', 'headline', 'intro', 'avoid', 'liked', 'disliked'];
    const lines = [cols.join(',')];
    for (const r of rows) {
      const f = r.facts || {};
      const fb: any[] = (r as any).feedback || [];
      const v: Record<string, unknown> = {
        ...f,
        ...r,
        covered: (r.covered || []).join('|'),
        headline: r.profile?.headline,
        intro: r.profile?.intro,
        avoid: Array.isArray(r.profile?.avoid) ? r.profile.avoid.join(' | ') : '',
        liked: fb.filter((x) => x.verdict === 'like').map((x) => `${x.company} ${x.title}`).join(' | '),
        disliked: fb.filter((x) => x.verdict === 'dislike').map((x) => `${x.company} ${x.title}${x.reason ? ` (${x.reason})` : ''}`).join(' | '),
      };
      lines.push(cols.map((c) => csvCell(v[c])).join(','));
    }
    download(`james-sessions-${stamp}.csv`, '﻿' + lines.join('\n'), 'text/csv;charset=utf-8');
  }

  return (
    <div className="doc">
      <h1>제임스 운영자 화면</h1>
      <form onSubmit={load} className="actions">
        <label htmlFor="admin-key">운영자 키</label>
        <input id="admin-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
        <button type="submit" className="send" disabled={!key}>기록 불러오기</button>
        <span role="status">{msg}</span>
      </form>

      <div className="actions">
        <button type="button" className="ghost" disabled={!key} onClick={collect}>공고 지금 수집하기</button>
        <span role="status">{collectMsg}</span>
      </div>

      {rows && (
        <>
          {funnel && (() => {
            const pct = (a: number, b: number) => (b ? ` (${Math.round((a / b) * 100)}%)` : '');
            const nv = funnel.novelYes + funnel.novelNo;
            return (
              <div className="sec">
                <h3>퍼널 (동의 여부와 무관한 익명 집계)</h3>
                <p>
                  시작 {funnel.start}명 → 첫 답변 {funnel.answer}명{pct(funnel.answer, funnel.start)} → 추천 확인 {funnel.recs}명{pct(funnel.recs, funnel.start)} → 원문·채용 페이지 클릭 {funnel.click}명{pct(funnel.click, funnel.recs)}
                </p>
                <p>
                  관심 있어요 1개 이상 {funnel.like}명{pct(funnel.like, funnel.recs)} · 몰랐던 공고 있었어요 {funnel.novelYes}명 / 다 아는 공고 {funnel.novelNo}명{nv ? ` (응답 ${nv}명 중 ${Math.round((funnel.novelYes / nv) * 100)}%)` : ''} · 총 클릭 {funnel.clicksTotal}회
                </p>
                <p>
                  유입별:{' '}
                  {Object.entries(funnel.byRef as Record<string, { start: number; recs: number; click: number }>)
                    .map(([r, v]) => `${r} 시작 ${v.start}·추천 ${v.recs}·클릭 ${v.click}`)
                    .join(' / ') || '아직 없어요'}
                </p>
              </div>
            );
          })()}
          <p>
            저장에 동의한 대화 {n}건, 세 주제 완료 {done}건({n ? Math.round((done / n) * 100) : 0}%), 대화당 평균 {avg}턴
          </p>
          <div className="actions">
            <button type="button" className="ghost" onClick={() => download(`james-sessions-${stamp}.json`, JSON.stringify(rows, null, 2), 'application/json')}>
              전체 JSON 내려받기
            </button>
            <button type="button" className="ghost" onClick={csv}>요약 CSV 내려받기</button>
          </div>
          {n === 0 ? (
            <p className="empty">아직 저장된 대화가 없어요.</p>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>마지막 대화</th><th>턴</th><th>완료</th><th>직무</th><th>연차</th><th>회사 유형</th><th>희망 역할</th><th>비공개 구직</th><th>한 줄 소개와 대화</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{new Date(r.updated_at).toLocaleString('ko-KR')}</td>
                      <td>{r.turns}</td>
                      <td>{r.done ? '완료' : `${r.covered?.length ?? 0}/6`}</td>
                      <td>{r.job ?? ''}</td>
                      <td>{r.years ?? ''}</td>
                      <td>{r.company_type ?? ''}</td>
                      <td>{r.target_role ?? ''}</td>
                      <td>{r.confidential === null ? '' : r.confidential ? '예' : '아니요'}</td>
                      <td className="wide">
                        <details className="transcript">
                          <summary>{typeof r.profile?.headline === 'string' && r.profile.headline ? r.profile.headline : '대화 보기'}</summary>
                          <pre>{(r.msgs || []).map((m) => `${m.role === 'user' ? '사용자' : '제임스'}: ${m.content}`).join('\n\n')}</pre>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
