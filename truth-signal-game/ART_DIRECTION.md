# 웨민소: 진리 신호 수호대 — 아트 디렉션과 캐릭터 모델 규칙

## 최종 비주얼 프레임

- 장르: 탑다운/아이소메트릭 액션 로그라이트
- 표현: 고급 애니메이션 장편 수준의 조형을 2.5D 게임 렌더로 사용
- 세계: 마법 도서관과 정원이 이어지고, 기억한 진리가 빛의 울타리를 복원하는 모험
- 핵심 대비: 울타리 안의 금색·산호색 온기와 바깥의 남색·보라색 위협
- 반복 모티프: 양피지, 금박 기하학, 스테인드글라스 빛, 기타 공명 고리, 잉크 그림자
- 원칙: 설교 화면처럼 보이지 않되 웨스트민스터 소요리문답의 의미가 플레이 능력과 세계 변화로 체감되게 한다.

## 캐릭터 불변 규칙

### 피터

주황색 옆가르마와 수염, 검은 둥근 안경, 큰 눈, 빨간 나비넥타이, 흰색 롤업 셔츠, 버건디·갈색·회색 아가일 조끼, 파란 바지, 주황 운동화를 유지한다. 현명하고 친근한 성인 인도자이며 근접 광역 영웅이다.

### 큐맨

불꽃 모양 주황 머리, 검은 날개형 마스크, 금색 Q 한 글자가 정확히 들어간 남색 티셔츠, 핫핑크 어깨 장식과 긴 망토, 짙은 바지, 흰 신발을 유지한다. 빠르고 장난기 있는 원거리 영웅이다.

### 기타맨

짙은 갈색 뾰족머리, 매우 큰 둥근 눈, 양 볼의 주근깨, 빨간 반팔, 보라 바지, 검은 끈 표시가 있는 빨간 신발과 따뜻한 목재색 어쿠스틱 기타를 유지한다. 기타는 유일한 소품이며 연쇄 공격의 시각적 중심이다.

## 최종 생성 프롬프트 세트

세 캐릭터는 각각 별도 생성했다. 공통 프롬프트 골격은 다음과 같다.

> Create a premium stylized 2.5D game-character model-sheet render from the attached reference. Treat the image as a strict identity, face, outfit, palette, hairstyle, body-proportion, and prop reference. Preserve every named signature element. Use an original high-end animated-feature-quality stylized 3D sculpt rendered as 2.5D game art: soft tactile materials, clean sculpted planes, subtle fabric detail, warm rim light, readable face, slightly enlarged head and hands, strong silhouette, full-body three-quarter ready stance, entire feet visible, generous padding. Use a perfectly flat #00FF00 background with no floor, shadow, reflection, scenery, gradient, text, watermark, duplicate character, extra limbs, or unrequested props.

캐릭터별로 위 불변 규칙을 `Preserve` 항목에 명시했고, 피터는 친근한 인도자 자세, 큐맨은 대시 직전 자세, 기타맨은 기타 연주 자세를 지정했다. 생성 후 공식 `imagegen` 크로마 제거 도구로 soft matte, edge contract, spill cleanup을 적용해 투명 PNG로 정리했다.

메인 키아트 프롬프트의 핵심은 다음과 같다.

> Create cinematic 16:9 key art using the three attached modeled characters as strict identity references. Leave the left 38% calm and dark for title and buttons; group exactly the three heroes at center-right. Show a magical library-garden at twilight where manuscript pages become paths and a circular golden fence protects a hopeful garden and open book. Peter guards from behind, Q-man dashes forward, and Guitar Man strikes a luminous chord. Use warm gold/coral inside, deep navy/indigo/violet outside, cinematic volumetric light, layered depth, precise silhouettes, and no generated text, logo, border, extra person, gore, firearm, or cheap mobile-ad styling.

## 납품 에셋

- `public/characters/modeled/peter-2_5d.png`
- `public/characters/modeled/qman-2_5d.png`
- `public/characters/modeled/guitarman-2_5d.png`
- `public/art/lightfence-key-art.png`

원본 PNG는 비교와 권리 추적을 위해 `public/characters/`에 그대로 보존되어 있다. 실제 상용 배포 전에는 캐릭터·영상·채널 명칭의 사용 권한을 최종 확인해야 한다.
