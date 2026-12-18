---
name: ethicsmystery-content-json
description: 윤리미스터리(ethicsmystery) 사이트에 올릴 콘텐츠 기획안·설계 문서(PDF, md, hwp 텍스트, 채팅으로 붙여 넣은 글)를 관리자 페이지에 바로 업로드할 수 있는 시나리오 JSON으로 만든다. 탐문 수사(tanmun), 머더미스터리(murder, 가면 회의 3~5인 NPC 확장 포함), 놓친 장면(missedscene 1.0 장면형 / 2.0 조사 모드), 미스터리룸(room-2.0)을 지원한다. 사용자가 "기획안 줄게 JSON 만들어 줘", "업로드할 json", "시나리오 파일로 만들어 줘", "설계 문서를 json으로"처럼 말하거나 기획안 파일을 주며 콘텐츠를 올리고 싶다고 할 때 사용한다.
---

# 윤리미스터리 콘텐츠 JSON 만들기

기획안을 받아 **그 콘텐츠 유형의 엔진이 그대로 읽을 수 있는 JSON**을 만든다. 엔진은 이미 있으므로, 기획안을 엔진 형식에 정확히 맞추는 것이 일이다.

## 순서

1. **기획안 읽기**
   - PDF는 `pdftotext -layout`으로 글을 뽑아 전부 읽는다.
   - md·글은 그대로 읽는다. 표·판정 특칙·엔딩 조건을 하나도 빠뜨리지 않는다.
2. **유형 정하기**
   - 아래 표를 보고 정한다. 애매하면 기획안의 "콘텐츠 유형"·"시나리오 ID(안)" 줄을 본다.
3. **그 유형의 참고 문서와 예시 JSON을 읽는다** (둘 다 읽어야 한다).
   - 참고 문서에 없는 필드가 기획안에 있으면, 엔진 코드를 확인해 지원 여부를 판단한다.
   - 지원하지 않는 기능이 꼭 필요하면 엔진 확장을 제안한다. 조용히 빼지 않는다.
4. **JSON 작성**
   - 1회성 손작업 대신 `scratchpad`에 작은 Python 생성 스크립트(`mk<name>.py`)를 두고 그걸로 쓴다.
   - 그렇게 하면 수정 요청이 와도 다시 만들기 쉽고, 생성 스크립트 안에 자체 검증도 넣을 수 있다.
5. **검사**
   - `node .claude/skills/ethicsmystery-content-json/scripts/validate.mjs <파일.json>` 을 돌려 오류가 0개가 될 때까지 고친다.
6. **저장**
   - `public/scenarios/<scenarioId>.json`(로컬 샘플)과 `docs/<scenarioId>(<한글 제목>).json`(사용자 전달용) 두 곳에 둔다.
   - 커밋·푸시한다(main 배포. 푸시 전 `git fetch` + `git rebase origin/main`).
7. **전달**
   - docs 사본을 사용자에게 보낸다. 답변에는 다음을 짧게 적는다.
     - 업로드 방법
     - 기획안에서 바꾸거나 해석한 부분
     - 올려야 할 미디어 파일 이름
     - 확인하지 못한 것(예: 실제 AI 판정)

## 유형 고르기

| 기획안의 특징 | 유형 | 참고 문서 | 예시 |
|---|---|---|---|
| 1인 예/아니오 문답, AI 기록관 판정, 확정 사실·슬롯·문 수 | 탐문 수사 `tanmun` | [references/tanmun.md](references/tanmun.md) | `public/scenarios/tanmun_rescue_01.json` |
| 1인 현장 조사(장소 그림·핫스팟), 잠금 퍼즐, 용의자 심문(신뢰도·단서 제시) | 탐문 수사 2.0 `tanmun` / `tanmun-2.0` | [references/tanmun.md](references/tanmun.md) 아래쪽 | `public/scenarios/tanmun2_signature_01.json` |
| 3~5인 역할극, 범인 지목, 1·2단계 단서, AP, 낭독 대본 | 머더미스터리 `murder` | [references/murder.md](references/murder.md) | `public/scenarios/mask_ep3_plato_aristotle.json` |
| 1인 영상 게임. 장면 5개가 차례로(직업인의 하루 등) | 놓친 장면 1.0 | [references/missedscene.md](references/missedscene.md) | `missed_scene_01(놓친 장면 01. 일터 편).json` (저장소 루트) |
| 1인 영상 조사. 장소 7곳 중 5곳, 진술 뒤집기, 단서 잇기, 보고서 | 놓친 장면 2.0 조사 모드 | [references/missedscene.md](references/missedscene.md) | `public/scenarios/missed_scene_02_village.json` |
| 탁상 역할극(5~7인 모둠 또는 1~2인 + 대본 동반자), 캐릭터 비밀 시트, 개인 프롤로그, 주사위 판정, 고백, 비밀 투표, 개인 에필로그 | TRPG `trpg-1.0` | [references/trpg.md](references/trpg.md) | 모둠: `public/scenarios/trpg_school_01.json` (생성: `examples/trpg_school.py`) · 1~2인: `public/scenarios/trpg_broadcast_01.json` (생성: `examples/trpg_broadcast.py`) |
| 모둠 방탈출, 방 3개 퍼즐, 최종 문(토론/양식), 25분 | 미스터리룸 `room-2.0` | [references/mysteryroom.md](references/mysteryroom.md) | `public/scenarios/room_compose_hearing_01.json` |

## 모든 유형 공통 규칙 (꼭 지킨다)

- **배열 안에 배열 금지** (미스터리룸 제외). Firestore가 저장을 거부한다("Nested arrays are not supported"). `[[a],[b,c]]` 대신 `[{"clues":[a]},{"clues":[b,c]}]`처럼 객체로 감싼다. 미스터리룸은 저장할 때 `firestoreCodec`이 자동으로 감싸 주므로 표(`rows`)를 배열 안 배열로 써도 된다.
- **필수 필드**
  - `scenarioId`: 영문 소문자·숫자·_
  - `contentType`
  - `schemaVersion`
  - `published: false`: 관리자가 확인 후 공개
  - 이 중 하나라도 없으면 업로드가 실패한다.
- **사상가 이름은 기획안이 정한 곳에만** 넣는다. 보통 판결 렌즈 카드와 성찰 질문이다. 인물 대사·단서·게임 중 화면에는 넣지 않는다.
- **문장**
  - 한국어 존댓말과 반말을 기획안 톤 그대로 살린다.
  - 진술·대사 속 숫자는 기획안이 한글 표기("두 시 칠 분")를 쓰면 그대로 둔다. 영상 대사와 맞아야 하기 때문이다.
- **기획안 수치는 그대로 쓴다.** 인원, AP, 문 수 마감, 지목 횟수, 오답 허용, 단서 공개 간격 같은 숫자다.
- **미디어 파일 이름**은 영어 소문자로 규칙 있게 짓는다(`loc_1_gatehouse.mp4`, `clue_2_map.png`). 업로드는 관리자 편집 화면의 미디어 자리에서 하므로 JSON에는 이름만 둔다.
- **다시 올리기**: 같은 `scenarioId`로 다시 업로드하면 공개 상태·썸네일·AI 설정·숨김은 유지된다. 다만 편집 화면에서 따로 찍은 값(예: 놓친 장면의 단서 위치)은 덮어써질 수 있으니 사용자에게 알린다.
- 기획안과 이미 올라간 시나리오가 다르면(사용자가 화면에서 고친 글 등), 사용자가 준 최신본을 바탕으로 한다.

## 엔진 코드 위치 (형식이 궁금할 때 확인)

| 유형 | 엔진 |
|---|---|
| 탐문 | `src/pages/TanmunPlayPage.jsx`, `src/utils/tanmunRun.js`, `functions/tanmun.js` (AI 판정·채점 프롬프트) |
| 머더 | `src/pages/{WaitingRoom,Game,Resolution,Results}Page.jsx`, `src/engine/*`, `src/components/NpcPanel.jsx` |
| 놓친 장면 | `src/pages/MissedScenePlayPage.jsx`(1.0), `src/pages/MissedInvestigationPage.jsx` + `src/utils/missedInvestigation.js`(2.0) |
| 미스터리룸 | `src/mysteryroom/schema.js`(검사기), `src/mysteryroom/puzzles/evaluate.js`, `src/mysteryroom/components/*` |
| 로더·지원 버전 | `src/engine/scenarioLoader.js` (`SUPPORTED_SCHEMA_VERSIONS`) |
