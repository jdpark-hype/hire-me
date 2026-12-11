// 공고가 없어도 추천할 수 있는 회사 목록(초안).
// 회사 정보와 채용 페이지 주소만 담습니다. 공고를 긁어오지 않습니다.
// stage: 빅테크 | 스케일업 | 성장 스타트업 | 초기 스타트업 | 외국계
// 운영자 검토 전 초안입니다. 단계·설명은 시간이 지나면 바뀌니 주기적으로 고쳐 주세요.

export type Company = {
  id: string;
  name: string;
  stage: '빅테크' | '스케일업' | '성장 스타트업' | '초기 스타트업' | '외국계';
  industry: string;
  about: string;
  careers: string;
};

export const COMPANIES: Company[] = [
  // 빅테크·대형 플랫폼
  { id: 'naver', name: '네이버', stage: '빅테크', industry: '검색·커머스·콘텐츠', about: '검색, 쇼핑, 웹툰, 클라우드까지 넓은 서비스를 운영', careers: 'https://recruit.navercorp.com' },
  { id: 'kakao', name: '카카오', stage: '빅테크', industry: '메신저·플랫폼', about: '카카오톡 중심의 플랫폼과 여러 계열사', careers: 'https://careers.kakao.com' },
  { id: 'line', name: '라인플러스', stage: '빅테크', industry: '메신저·글로벌 서비스', about: '일본·대만·태국 등 글로벌 LINE 서비스 개발 거점', careers: 'https://careers.linecorp.com' },
  { id: 'coupang', name: '쿠팡', stage: '빅테크', industry: '커머스·물류', about: '로켓배송, 쿠팡이츠, 쿠팡플레이 등 커머스 생태계', careers: 'https://www.coupang.jobs' },
  { id: 'toss', name: '토스(비바리퍼블리카)', stage: '빅테크', industry: '핀테크', about: '토스 앱과 토스뱅크·토스증권·토스플레이스 등 계열사', careers: 'https://toss.im/career' },
  { id: 'woowa', name: '우아한형제들', stage: '빅테크', industry: '배달·커머스', about: '배달의민족, 배민B마트 운영', careers: 'https://career.woowahan.com' },
  { id: 'daangn', name: '당근', stage: '빅테크', industry: '지역 커뮤니티·중고거래', about: '동네 기반 중고거래와 지역 서비스', careers: 'https://about.daangn.com/jobs' },
  { id: 'krafton', name: '크래프톤', stage: '빅테크', industry: '게임', about: '배틀그라운드 등 글로벌 게임 개발·퍼블리싱', careers: 'https://www.krafton.com/careers' },
  { id: 'nexon', name: '넥슨', stage: '빅테크', industry: '게임', about: '메이플스토리, 던전앤파이터 등 온라인 게임', careers: 'https://career.nexon.com' },
  { id: 'ncsoft', name: '엔씨소프트', stage: '빅테크', industry: '게임', about: '리니지 등 MMORPG와 AI 연구', careers: 'https://careers.ncsoft.com' },
  { id: 'netmarble', name: '넷마블', stage: '빅테크', industry: '게임', about: '모바일 게임 개발·퍼블리싱', careers: 'https://career.netmarble.com' },
  { id: 'kakaopay', name: '카카오페이', stage: '빅테크', industry: '핀테크', about: '간편결제, 송금, 금융 서비스', careers: 'https://kakaopay.career.greetinghr.com' },
  { id: 'kakaobank', name: '카카오뱅크', stage: '빅테크', industry: '인터넷은행', about: '모바일 중심 인터넷전문은행', careers: 'https://recruit.kakaobank.com' },
  { id: 'dunamu', name: '두나무', stage: '빅테크', industry: '핀테크·가상자산', about: '업비트, 증권플러스 운영', careers: 'https://www.dunamu.com/careers' },

  // 스케일업
  { id: 'musinsa', name: '무신사', stage: '스케일업', industry: '패션 커머스', about: '패션 플랫폼 무신사, 29CM 운영', careers: 'https://corp.musinsa.com/ko/career' },
  { id: 'yanolja', name: '야놀자', stage: '스케일업', industry: '여행·숙박 테크', about: '숙박·여가 예약과 호텔 솔루션', careers: 'https://careers.yanolja.co' },
  { id: 'kurly', name: '컬리', stage: '스케일업', industry: '식품 커머스', about: '새벽배송 마켓컬리, 뷰티컬리', careers: 'https://kurly.career.greetinghr.com' },
  { id: 'bucketplace', name: '오늘의집(버킷플레이스)', stage: '스케일업', industry: '라이프스타일 커머스', about: '인테리어 콘텐츠와 커머스, 시공 서비스', careers: 'https://www.bucketplace.com/careers' },
  { id: 'socar', name: '쏘카', stage: '스케일업', industry: '모빌리티', about: '카셰어링과 모빌리티 플랫폼', careers: 'https://www.socarcorp.kr/careers' },
  { id: 'hyperconnect', name: '하이퍼커넥트', stage: '스케일업', industry: '소셜·영상 AI', about: '아자르 등 글로벌 영상 소셜 서비스(매치그룹)', careers: 'https://career.hyperconnect.com' },
  { id: 'banksalad', name: '뱅크샐러드', stage: '스케일업', industry: '핀테크·마이데이터', about: '자산관리와 건강 데이터 서비스', careers: 'https://corp.banksalad.com/jobs' },
  { id: 'ably', name: '에이블리', stage: '스케일업', industry: '패션 커머스', about: '개인화 추천 기반 패션 커머스', careers: 'https://www.a-bly.com' },
  { id: 'myrealtrip', name: '마이리얼트립', stage: '스케일업', industry: '여행', about: '항공·숙박·투어 여행 플랫폼', careers: 'https://www.myrealtrip.com' },
  { id: 'devsisters', name: '데브시스터즈', stage: '스케일업', industry: '게임', about: '쿠키런 시리즈 개발', careers: 'https://careers.devsisters.com' },
  { id: 'sendbird', name: '센드버드', stage: '외국계', industry: 'B2B SaaS·AI', about: '채팅·AI 에이전트 API, 미국 본사·서울 개발 조직', careers: 'https://sendbird.com/careers' },
  { id: 'moloco', name: '몰로코', stage: '외국계', industry: '애드테크·ML', about: '머신러닝 기반 광고 플랫폼, 미국 본사·서울 조직', careers: 'https://www.moloco.com/open-positions' },
  { id: 'channelcorp', name: '채널코퍼레이션', stage: '스케일업', industry: 'B2B SaaS', about: '고객 상담 메신저 채널톡', careers: 'https://channel.io/ko/careers' },
  { id: 'zigbang', name: '직방', stage: '스케일업', industry: '프롭테크', about: '부동산 정보 플랫폼과 스마트홈', careers: 'https://www.zigbang.com' },
  { id: 'ridi', name: '리디', stage: '스케일업', industry: '콘텐츠', about: '전자책·웹툰·웹소설 플랫폼', careers: 'https://ridicorp.com/career' },
  { id: 'watcha', name: '왓챠', stage: '스케일업', industry: '콘텐츠·OTT', about: '영화·드라마 추천과 OTT', careers: 'https://team.watcha.com' },

  // AI·딥테크
  { id: 'upstage', name: '업스테이지', stage: '성장 스타트업', industry: 'AI(LLM)', about: '문서 AI와 자체 LLM Solar', careers: 'https://www.upstage.ai/careers' },
  { id: 'twelvelabs', name: '트웰브랩스', stage: '성장 스타트업', industry: 'AI(영상 이해)', about: '영상 이해 파운데이션 모델, 서울·샌프란시스코', careers: 'https://www.twelvelabs.io/careers' },
  { id: 'rebellions', name: '리벨리온', stage: '성장 스타트업', industry: 'AI 반도체', about: 'AI 추론용 반도체 설계', careers: 'https://rebellions.ai/careers' },
  { id: 'furiosa', name: '퓨리오사AI', stage: '성장 스타트업', industry: 'AI 반도체', about: 'AI 추론 가속기 칩 개발', careers: 'https://furiosa.ai/careers' },
  { id: 'lunit', name: '루닛', stage: '스케일업', industry: '의료 AI', about: '암 진단 보조 AI, 코스닥 상장', careers: 'https://www.lunit.io/ko/careers' },
  { id: 'wrtn', name: '뤼튼테크놀로지스', stage: '성장 스타트업', industry: 'AI 서비스', about: '생성형 AI 서비스 뤼튼', careers: 'https://wrtn.io' },
  { id: 'liner', name: '라이너', stage: '성장 스타트업', industry: 'AI 검색', about: '리서치용 AI 검색 서비스, 글로벌 사용자', careers: 'https://getliner.com/careers' },
  { id: 'scatterlab', name: '스캐터랩', stage: '성장 스타트업', industry: 'AI 서비스', about: '대화형 AI 이루다, 제타', careers: 'https://www.scatterlab.co.kr' },
  { id: '42dot', name: '포티투닷', stage: '스케일업', industry: '모빌리티·자율주행', about: '현대차그룹 소프트웨어 중심 자동차(SDV) 개발', careers: 'https://42dot.ai/careers' },
  { id: 'nota', name: '노타', stage: '성장 스타트업', industry: 'AI 경량화', about: '온디바이스 AI 모델 최적화', careers: 'https://www.nota.ai' },
  { id: 'makinarocks', name: '마키나락스', stage: '성장 스타트업', industry: '산업 AI', about: '제조·국방 산업용 AI 플랫폼', careers: 'https://www.makinarocks.ai' },

  // 핀테크·커머스 성장 스타트업
  { id: 'kream', name: '크림', stage: '성장 스타트업', industry: '리셀 커머스', about: '한정판 거래 플랫폼(네이버 계열)', careers: 'https://kream.co.kr' },
  { id: 'class101', name: '클래스101', stage: '성장 스타트업', industry: '에듀테크', about: '온라인 클래스 구독 서비스', careers: 'https://class101.net' },
  { id: 'riiid', name: '뤼이드', stage: '성장 스타트업', industry: '에듀테크·AI', about: 'AI 학습 서비스 산타토익', careers: 'https://riiid.com' },
  { id: 'spoonlabs', name: '스푼랩스', stage: '성장 스타트업', industry: '오디오·소셜', about: '오디오 라이브 스푼, 웹툰·드라마 비글루', careers: 'https://www.spoonlabs.com' },
  { id: 'fastfive', name: '패스트파이브', stage: '성장 스타트업', industry: '공간·B2B', about: '공유오피스와 오피스 솔루션', careers: 'https://www.fastfive.co.kr' },
  { id: 'flex', name: '플렉스', stage: '성장 스타트업', industry: 'B2B SaaS(HR)', about: '인사·급여 관리 SaaS', careers: 'https://flex.team' },
  { id: 'kakaostyle', name: '카카오스타일', stage: '스케일업', industry: '패션 커머스', about: '지그재그, 포스티 운영', careers: 'https://kakaostyle.career.greetinghr.com' },
  { id: 'payhere', name: '페이히어', stage: '성장 스타트업', industry: '핀테크·POS', about: '소상공인 POS·결제 서비스', careers: 'https://www.payhere.in' },
  { id: 'korbit', name: '코빗', stage: '성장 스타트업', industry: '가상자산', about: '가상자산 거래소', careers: 'https://www.korbit.co.kr' },
  { id: 'aitrics', name: '에이아이트릭스', stage: '성장 스타트업', industry: '의료 AI', about: '병원용 예측 AI', careers: 'https://www.aitrics.com' },
  { id: 'vuno', name: '뷰노', stage: '스케일업', industry: '의료 AI', about: '의료 영상·생체신호 AI, 코스닥 상장', careers: 'https://www.vuno.co' },

  // 외국계 서울 조직
  { id: 'airwallex', name: '에어월렉스', stage: '외국계', industry: '핀테크(글로벌 결제)', about: '글로벌 결제·자금관리 플랫폼, 서울 조직', careers: 'https://www.airwallex.com/careers' },
  { id: 'openai', name: 'OpenAI', stage: '외국계', industry: 'AI', about: 'ChatGPT를 만드는 AI 회사, 서울 오피스', careers: 'https://openai.com/careers' },
  { id: 'google', name: '구글', stage: '외국계', industry: '빅테크', about: '검색·유튜브·클라우드·AI, 서울 오피스는 주로 영업·파트너십', careers: 'https://www.google.com/about/careers/applications/jobs/results/?location=Seoul' },
  { id: 'anthropic', name: '앤트로픽', stage: '외국계', industry: 'AI', about: 'Claude를 만드는 AI 연구·제품 회사', careers: 'https://www.anthropic.com/careers' },
  { id: 'meta', name: '메타', stage: '외국계', industry: '빅테크', about: '페이스북·인스타그램·왓츠앱, 한국 오피스는 주로 광고 영업·파트너십', careers: 'https://www.metacareers.com' },
  { id: 'xai', name: 'xAI', stage: '외국계', industry: 'AI', about: 'Grok을 만드는 AI 회사', careers: 'https://x.ai/careers' },
  { id: 'mckinsey', name: '맥킨지', stage: '외국계', industry: '전략 컨설팅', about: '글로벌 전략 컨설팅, 서울 오피스', careers: 'https://www.mckinsey.com/careers' },
  { id: 'bcg', name: 'BCG', stage: '외국계', industry: '전략 컨설팅', about: '보스턴컨설팅그룹, 서울 오피스', careers: 'https://careers.bcg.com' },
  { id: 'bain', name: '베인앤드컴퍼니', stage: '외국계', industry: '전략 컨설팅', about: '글로벌 전략 컨설팅, 서울 오피스', careers: 'https://www.bain.com/careers' },
  { id: 'microsoft', name: '한국마이크로소프트', stage: '외국계', industry: '빅테크', about: '마이크로소프트 한국 법인', careers: 'https://careers.microsoft.com' },
  { id: 'amazon', name: 'AWS 코리아', stage: '외국계', industry: '클라우드', about: 'AWS 한국 법인', careers: 'https://www.amazon.jobs/en/locations/seoul-area' },
  { id: 'agoda', name: '아고다', stage: '외국계', industry: '여행 테크', about: '글로벌 숙박 예약(부킹홀딩스), 서울 오피스', careers: 'https://careersatagoda.com' },
  { id: 'nvidia', name: '엔비디아코리아', stage: '외국계', industry: '반도체·AI', about: '엔비디아 한국 법인', careers: 'https://www.nvidia.com/en-us/about-nvidia/careers' },
];

export const COMPANY_BY_ID = new Map(COMPANIES.map((c) => [c.id, c]));
