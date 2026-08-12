# 웨민소: 진리 신호 수호대

GitHub Pages: https://imdopremierepro-byte.github.io/weminso/

낮은울타리의 웨민소 캐릭터와 웨스트민스터 소요리문답 1–3문을 연결한 미디어 액션 로그라이트입니다. 유튜브·인스타그램·틱톡 피드 속 왜곡을 해독하고 신앙의 기억과 웨민소 진리 신호를 전 세계로 다시 연결합니다.

![오프닝 키아트](./public/art/weminso-opening-signal-recovery.png)

## 실행

```powershell
npm.cmd install
npm.cmd run dev
```

## 조작

- `WASD` / 방향키: 이동
- 마우스: 조준, 좌클릭 유지: 기본 공격
- `J`: 기본 공격
- `Q`: 클래스 특수기
- `Space` / `Shift`: 슬라이드
- `Esc`: 일시 정지

모바일에서는 좌측 스틱과 우측 A/Q/대시 버튼을 사용합니다.

결과 화면에서는 일일 시드 챌린지 문구를 공유하거나 Shorts/Reels/TikTok용 1080×1920 결과 카드를 저장할 수 있습니다. 설계 원리와 미디어 운영안은 [DESIGN_BIBLE.md](./DESIGN_BIBLE.md), 캐릭터 모델링 규칙과 프롬프트는 [ART_DIRECTION.md](./ART_DIRECTION.md)에 정리되어 있습니다.

## 검토용 상태

- `?seed=42`: 결정적 난수 시드
- `?seed=42&debug=boss`: 즉시 보스전
- `?seed=42&debug=reward`: 즉시 보상 선택
- `?seed=42&debug=lowhp`: 저체력 전투
- `?seed=42&debug=result`: 완주 결과와 공유 기능
- `?motion=reduce`: 모션 감소
- `?touch=1`: 터치 조작 검토 모드

## 검증

```powershell
npm.cmd test
npm.cmd run build
```
