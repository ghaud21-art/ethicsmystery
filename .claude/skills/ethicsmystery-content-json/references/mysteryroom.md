# 미스터리룸 (room-2.0)

모둠(1~5인) 방탈출형 수업 콘텐츠. 프롤로그 → 방 3개(퍼즐마다 단서 1개) → 최종 문(토론 또는 양식) → TRUE/GOOD/BAD/TIMEOUT 엔딩 → 성찰 4개 순서로 진행한다.

**형식의 정답은 검사기 `src/mysteryroom/schema.js`다.** 관리자 업로드도 이 검사기를 통과해야 저장된다. 이 스킬의 `scripts/validate.mjs`가 같은 검사기를 불러 쓴다. 퍼즐 모듈의 config 형식은 `src/mysteryroom/puzzles/evaluate.js`와 `src/mysteryroom/components/*`를 확인한다.

예시(복잡도 순)
- `room_ai_health_01.json`, `room_ai_career_01.json`: 기본
- `room_identify_newtech_01.json`: 퀴즈 문, 진로 연계
- `room_compose_giljabi_01.json`: 미궁형
- `room_compose_hearing_01.json`: 탐문·단서 보드·대질·체크포인트·함정 선택이 다 들어간 4차시 공개수업용

## 꼭 지킬 것 (검사기 기준)
- **기본 필드**
  - `scenarioId`: `room_`으로 시작
  - `contentType: "mysteryroom"`, `schemaVersion: "room-2.0"`
  - `meta.estimatedMinutes`: 10~60 정수
  - `meta.supportedPlayerCounts`: 1~5
- **역할**
  - `roles[]`: 1~5명, 각각 `id, name, job, perspective`
  - 최대 인원이 역할 수보다 많으면 안 된다.
  - 인원이 적을 때 역할을 합치려면 `variants.{n}.merge`.
- **방과 단서**
  - `rooms`: **정확히 3개**, 각각 `id, name, clue`
  - 각 방의 `clue`를 주는 퍼즐(`puzzle.clue`)은 정확히 1개여야 한다.
- **장면**
  - `scenes`: id → 장면 객체. `start`는 있는 장면이어야 한다.
  - 모든 장면에는 출구가 있어야 한다: `choices | next | gate | puzzle | end | type:debate | type:form`
- **엔딩**
  - `end.kind`는 `true | good | bad | timeout`
  - TRUE·BAD·TIMEOUT 엔딩이 각각 1개 이상 필요하다.
  - BAD에는 `end.retry`를 두어 다시 도전할 수 있게 한다.
- **최종 문**
  - `type: "debate"`라면 최상위 `debate` 설정과 `next`가 필요하다.
  - `type: "form"`이라면 `form.fields`와 `next`가 필요하다.
- **성찰**: `reflection`은 정확히 4개다.
- **참조**: 자료(`materials`), 개념(`concepts[].k`), 역할 owner는 모두 실제로 있는 id를 가리켜야 한다.

## 퍼즐 모듈
`classify, scale, verify(diagnose 포함), test, order, quiz, idea, lock, tanmun, clueboard, hearing, blame, select` 등이다. `PUZZLE_MODULES`를 확인하고, 모듈별 필수 config는 검사기의 `validatePuzzleConfig`를 따른다.
- `tanmun` 퍼즐: `facts`와 예비 질문 카드 `fallback`이 필요하다.
- `lock`: 정답 외에 `nearMiss: [{answer:[], hint}]`를 둘 수 있다.

## 수업 운영 기능
- 체크포인트 장면: `checkpoint: {id, title, show, task}` + `next`. 교사가 '다음 단계 열기'를 눌러야 넘어간다.
- `meta.endingHold`: 기본 켜짐. 엔딩 뒤 "선생님의 다음 안내를 기다려주세요" 화면이 나오고, 학생이 직접 '안내를 들었습니다'로 넘길 수 있다.
- 등급: `computeGrade`. `meta.ssInsight`, `meta.ssFacts` 기준을 둘 수 있다.

## 만드는 법
기획안을 받으면 가장 비슷한 예시 파일을 복사해 장면 그래프를 먼저 짜고, 퍼즐 config를 채운 뒤 `validate.mjs`로 오류 0개를 만든다. 로컬에서 `?local=1`(카드 모드), `?test=1`(교사 테스트)로 직접 플레이해 확인할 수 있다.
