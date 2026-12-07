import Link from 'next/link';
import { SITE } from '@/lib/site';

export const metadata = { title: '개인정보 처리 안내 · 제임스' };

export default function Privacy() {
  return (
    <div className="doc">
      <h1>개인정보 처리 안내</h1>
      <div className="draft">
        초안입니다. 공개 전에 운영자 정보와 보유 기간을 채우고, 국외 이전 고지를 포함해 법률 검토를 받으세요.
      </div>
      <h2>운영자</h2>
      <p>{SITE.operator} · 문의 {SITE.contact}</p>
      <h2>저장하는 정보</h2>
      <p>저장에 동의한 경우에만 대화 내용, 대화로 정리된 커리어 프로필, 대화 시각을 저장해요. 이름, 연락처, 접속 주소는 저장하지 않아요. 이력서를 올리면 파일은 보관하지 않고, 이름과 연락처를 뺀 경력 요약만 대화와 함께 저장해요.</p>
      <h2>쓰는 목적</h2>
      <p>서비스 개선과 이용 분석에 써요. 제3자에게 팔거나 채용 기업에 넘기지 않아요.</p>
      <h2>보유 기간</h2>
      <p>{SITE.retention}. 그 전에도 화면 위쪽의 내 기록 삭제를 누르면 바로 지워져요.</p>
      <h2>처리를 맡기는 곳</h2>
      <ul>
        <li>Anthropic (답변 생성을 위해 대화 내용과 올린 이력서 전달, 국외)</li>
        <li>Supabase (동의한 대화 기록 저장)</li>
        <li>Vercel (웹사이트 호스팅)</li>
      </ul>
      <h2>동의하지 않아도 돼요</h2>
      <p>저장하지 않고 써보기를 고르면 대화는 서버에 저장되지 않고 쓰시는 브라우저에만 남아요. 이 경우에도 답변을 만들기 위해 대화가 Anthropic으로 전달돼요.</p>
      <p><Link href="/">대화로 돌아가기</Link></p>
    </div>
  );
}
