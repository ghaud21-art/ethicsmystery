# 놓친 장면 (missedscene)

1인용 영상 게임. 두 엔진이 있다.
- **1.0 장면형** (`schemaVersion: "missedscene-1.0"`): 장면 5개를 차례로 겪는다.
  - 장면마다 영상 조사(사실 3개) → 두 목소리 → 결정 → 결과·1년 뒤 → 원리 맞히기
  - 예시: 저장소 루트 `missed_scene_01(놓친 장면 01. 일터 편).json`
- **2.0 조사 모드** (`schemaVersion: "missedscene-2.0"`, `"mode": "investigation"`): 사흘 동안 장소 7곳 중 5곳을 조사한다.
  - 진술 뒤집기·단서 잇기·하루 끝 결정·시간표·보고서 → 결말 5개 → 놓친 장면 → 숨겨진 이야기 → 성찰
  - 예시: `public/scenarios/missed_scene_02_village.json`(마을 편), `missed_scene_03_brewery.json`(술독)

둘 다 `"contentType": "missedscene"`. 미디어는 이름만 적고, 관리자 편집 화면(플레이형 편집 / 미디어 / 단서 위치 지정)에서 올린다.

---

## 2.0 조사 모드

```json
{
  "scenarioId": "missed_scene_04_xxx", "contentType": "missedscene", "schemaVersion": "missedscene-2.0", "mode": "investigation", "published": false,
  "meta": { "title": "", "series": "놓친 장면 04. ○○ 편", "subtitle": "", "themes": [], "estimatedMinutes": 60, "supportedPlayerCounts": [1] },
  "notice": "가상 안내",
  "briefing": { "kicker": "사건 브리핑", "title": "", "video": "brief.mp4", "lines": ["", ""] },
  "rules": ["조사 규칙 문장들"],
  "startClues": [{ "id": "s_record", "title": "", "kind": "card", "text": "줄은 / 로 구분", "textNoSkew": "입문(시계 오차 없음) 문구" }],
  "levels": {
    "intro":    { "label": "입문", "minutes": "40분", "desc": "", "hints": true, "clockSkew": false, "fakeClues": false, "fixedLocations": ["L1","L2","L3","L4","L5"], "wrongPresentLimit": 0 },
    "standard": { "label": "표준", "minutes": "60분", "desc": "", "clockSkew": true, "fakeClues": true, "wrongPresentLimit": 3 },
    "advanced": { "label": "심화", "minutes": "60~90분", "desc": "", "clockSkew": true, "fakeClues": true, "linkLimit": 15, "wrongPresentLimit": 2 }
  },
  "settings": { "defaultLevel": "standard", "visitLimit": 5, "days": [2, 2, 1], "inspectLimitPerLocation": 7, "inspectMode": "freeclick" },
  "locations": [],
  "characters": [],
  "links": [{ "id": "l1", "clues": ["c1_log", "c1_receipt"], "text": "열리는 추론" }],
  "linkWrongText": "이 두 단서는 이어지지 않습니다.",
  "layers": [{ "id": "surface", "name": "겉: ..." }, { "id": "flip1", "name": "", "byLinks": ["l1"], "byFlip": ["noh"] }],
  "decisions": [],
  "timeline": {},
  "report": {},
  "endings": [],
  "missed": { "title": "당신이 보지 못한 것", "question": "이것을 알았다면 보고서가 달라졌을까요?" },
  "hiddenStory": {},
  "reflectionPrompts": []
}
```

### levels
- `wrongPresentLimit`: 틀린 단서를 내밀 수 있는 횟수. 0이면 무제한.
- `linkLimit`: 단서 잇기 시도 횟수 제한.

### locations[]
```json
{ "id": "L3", "order": 3, "name": "솔미마을 회관", "blurb": "지도 설명", "lockedHint": "잠겼을 때 안내",
  "unlock": { "anyClueFrom": "L2" },
  "video": "loc_3_hall.mp4", "character": "choi",
  "clues": [{ "id": "c3_key", "title": "", "difficulty": "easy|normal|hard|fake", "kind": "image|card",
             "image": "clue_3_key.png", "text": "이미지 설명 또는 글 카드(줄은 / )", "textNoSkew": "(선택)",
             "hotspot": { "label": "영상 속 위치 이름" } }],
  "decoyHotspots": [{ "id": "L3_d1", "label": "", "text": "아무것도 없음 문구" }] }
```

- `unlock` 종류
  - `{ "start": true }`: 처음부터 열림
  - `{ "anyClueFrom": "L2" }`: 그 장소에서 단서를 하나라도 찾으면
  - `{ "anyClue": [...] }`: 이 단서 중 하나를 찾으면
  - `{ "visited": [...] }`: 이 장소를 다녀오면
  - 위 조건은 함께 쓸 수 있고, 하나라도 맞으면 열린다.
- 장소마다 단서 4개(그중 `fake` 1개)를 둔다. `character`는 그 장소의 인물 id이며, 없으면 `null`이다.
- **단서 위치(`hotspot.at`)는 비워 둔다.**
  - 관리자가 '단서 위치 지정'에서 영상을 멈추고 드래그로 시각+영역을 찍는다. 결과는 `at: [{t, tw, x, y, w, h}]` 형식이다.
  - 기획안에 임시 좌표가 있어도 넣지 않는다. 다시 업로드하면 찍어 둔 위치를 덮어쓰기 때문이다.

### characters[]
```json
{ "id": "choi", "name": "최덕희", "age": 61, "role": "솔미마을 이장", "locationId": "L3",
  "statement1": { "video": "st_choi_1.mp4", "text": "" }, "statement2": { "video": "st_choi_2.mp4", "text": "" },
  "flip": { "anyOf": [{ "clues": ["c3_key", "c4_calls"] }, { "clues": ["c2_boots"] }] },
  "wrongReply": "틀린 단서를 내밀었을 때" }
```

- `flip.anyOf`는 **반드시 `{clues:[...]}` 객체 배열**이다. 배열 안 배열은 Firestore 오류가 난다.
- 묶음 하나를 모두 내밀면(최대 2장) 두 번째 진술이 열린다.

### decisions[] (id는 d1~d5, 엔진이 d1·d3·d4·d5 의미를 쓴다)
```json
{ "id": "d1", "when": "day1", "label": "결정 1 · 1일 차 저녁", "short": "보도 자료",
  "call": { "who": "배 과장", "image": "phone.png", "audio": "(선택)", "text": "" },
  "situation": "", "options": [{ "id": "sign", "label": "", "effect": { "lockStatement": "noh" } },
                               { "id": "refuse", "label": "", "effect": { "inspectLimit": { "L6": 5 } } }] }
```

- `when`: `"day1" | "day2" | "report"`
- 선택적 필드
  - `skipIfFlipped: charId`: 그 인물의 두 번째 진술이 이미 열렸으면 결정을 건너뛴다.
  - `visitLoc` + `situationIfNotVisited` + `callIfNotVisited`: 그 장소에 안 간 경우의 상황·전화
  - `requiresClue`: 그 단서를 찾은 사람에게만 나타난다(결정 5)
  - `requiresAnswer`
- `effect` 종류
  - `lockStatement`: 그 인물의 두 번째 진술 잠금
  - `inspectLimit`: 장소별 지목 횟수 변경
  - `flip`: 거래로 두 번째 진술을 듣는다(증거로는 못 씀)
- d3: 이름 표기. `"anonymous"`면 이름 없는 결말로 간다.
- d4: 판단. 옵션마다 `endingLine`을 둔다.
- d5: 바닥 진실 공개. 공개 옵션 id는 `"disclose"`.

### timeline / report / endings
- `timeline.cards[]` 형식: `{ id, order, shuffle, time, text, revealBy:[clueId|charId], timeAlt?, altBy?, timeNoSkew? }`. 시계 오차 카드는 `timeAlt`(기록상 시각) + `altBy:["s_record"]`.
- `report.questions`: `[{ id: "who"|"when"|"why", q, answer, machineOption?, options:[{id,label}] }]`. `who`에는 비인간 선택지(`machineOption`)를 둔다.
- `endings`: id 고정 `convenient | machine | half | anonymous | whole`. 형식은 `{ id, title, video, text, gain, loss, useD4Line? }`.
  - 판정 규칙(`decideEnding`)
    - who가 machineOption → `machine`
    - who가 오답 → `convenient`
    - 세 문항 모두 정답 + d5 `disclose` → `whole`
    - d3 `anonymous` → `anonymous`
    - 그 밖 → `half`
- `hiddenStory`: `{ kicker, title, video?, intro, chapters:[{kicker, layer?, heading, text}], timelineTitle, timeline:[{time,text}], closing }`. `layer`를 주면 그 겹에 도달했는지("당신이 도달한/놓친 진실")가 표시된다.

---

## 1.0 장면형 (요약)
최상위
- `meta, series, description, fictionNotice`
- `settings`: `inspectMode, inspectLimitPerScene, factsPerScene, thirdChoiceUnlock, requireReasonOnChoice, reasonMaxLength`
- `ui`
- `principles`: `{key:{name, thinker, summary, textbookPage}}`
- `scenes[]`
- `ending`: `epilogueIntroText, resultScreen, validityQuestions`
- `reflectionPrompts`

scenes[]
```json
{ "id": "s1", "order": 1, "job": "개발자", "title": "", "principlePair": ["deontology","consequentialism"],
  "intro": { "video": "s1_intro.mp4", "poster": "s1_intro.jpg", "narrationAudio": "", "text": "" },
  "facts": [{ "id": "s1_f1", "level": "easy", "type": "visual", "title": "", "text": "", "hotspot": { "label": "" },
              "card": { "type": "text|image|audio", "src": null }, "isVariable": false, "variableNarration": { "text": "" } }],
  "decoyHotspots": [{ "id": "", "label": "", "text": "" }],
  "voices": [{ "id": "A", "speaker": "", "role": "", "tone": "", "audio": "", "video": null, "text": "" }],
  "choices": [{ "id": "A", "label": "", "requires": null,
                "result": { "video": "", "text": "", "gained": "", "lost": "" }, "epilogue": { "video": "", "text": "" } }],
  "reveal": { "answer": { "A": "deontology", "B": "consequentialism" }, "options": [], "explanation": "" } }
```

정확한 키는 예시 파일을 그대로 따른다.
