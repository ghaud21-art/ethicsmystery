# 머더미스터리 (murder, schemaVersion "1.2")

모둠(3~5인) 역할극 추리. 방장이 방을 만들고, 각자 인물을 고른 뒤 다음 순서로 진행한다.
대기실 → 브리핑 → 1단계 현장 수색 → 2단계 심층 대질 → 해결(지목 · 도덕적 선택 또는 판결) → 결과·성찰.
`contentType`은 `"murder"`(생략해도 murder로 취급).

두 가지 방식이 있다.
- **기본형**: 4인 고정. 3인은 인물 1명을 빼거나 두 인물을 통합한다. 해결 단계는 지목 + 공개/은닉(moral_choice).
- **가면 회의형**: 3~5인 선택, 맡지 않은 배역은 NPC가 되어 심문한다. 해결 단계는 지목 → 진상 공개 → 렌즈 카드 → 3안 판결.
  - 예시: `public/scenarios/mask_ep1~4_*.json`
  - 이 방식은 **생성기 사용을 권장**한다: `scripts/build_mask.py` + 회차 데이터 파일. 예시 데이터는 `examples/mask_ep3.py`.
  - 실행: `cd scripts && python3 build_mask.py <json출력폴더> <docx출력폴더> <회차모듈이름...>`. 모듈은 `scripts/`에 두거나 `PYTHONPATH`로 지정한다.
  - 결과: JSON과 10개 항목 설계안 docx가 함께 나오고, 단서·NPC 열쇠·엔딩 참조 검증까지 해 준다.

## 공통 뼈대

```json
{
  "scenarioId": "mask_ep1_xxx",
  "schemaVersion": "1.2",
  "contentType": "murder",
  "published": false,
  "unit": "",
  "meta": {
    "title": "", "subtitle": "", "unit": "", "learningObjective": "", "themes": [],
    "supportedPlayerCounts": [4],
    "estimatedMinutes": 90,
    "language": "ko",
    "phaseDurationMinutes": { "phase1": 15, "phase2": 20 }
  },
  "prologue": { "sharedText": "세계관·사건 개요" },
  "introCases": [{ "title": "", "text": "", "concept": "" }],
  "narration": {
    "opening": [{ "speaker": "내레이터", "line": "" }],
    "phase1Intro": { "title": "1차 낭독 대본", "lines": [{ "speaker": "<characterId 또는 내레이터>", "line": "" }] },
    "phase2Intro": { "title": "2차 낭독 대본", "lines": [] }
  },
  "characters": [],
  "clues": { "phase1": {}, "phase2": {} },
  "resolutionPhase": { "steps": [] },
  "endings": [],
  "reflectionPrompts": ["", "", "", ""]
}
```

- `introCases`: 대기실에서 각자 넘겨 읽는 카드. 세계관, 두 사상의 목소리 등.
- `narration.*.lines[].speaker`: 인물 id면 이름으로 바뀌어 보이고, 그 외 문자열은 그대로 보인다.

## characters[]

```json
{
  "id": "doyun", "name": "도윤", "role": "청년회장", "isCulprit": true,
  "personalityDescription": "연기 톤",
  "publicInfo": "모두에게 보이는 소개",
  "detailInfo": "본인만 보는 상세",
  "secretLayers": [{ "layer": 1, "type": "action", "content": "" }, { "layer": 2, "type": "stake", "content": "" }],
  "cooperationIncentive": "", "competitionIncentive": "",
  "ownedPhase2Clues": ["p2_doyun_1", "p2_doyun_2"],
  "adlibIntro": "자기소개 낭독문(브리핑에 표시)",
  "adlibLines": [{ "trigger": "의심받을 때", "line": "" }],
  "epilogueCard": { "revealed": "비밀이 드러났을 때", "hidden": "끝까지 숨겼을 때" },
  "secretRevealClueId": "p2_doyun_2"
}
```

- 범인은 `isCulprit: true`로 정확히 1명이다. 결과 화면 '진상'에 범인의 `secretLayers`가 공개된다.
- 개인 에필로그는 세 방식 중 하나를 쓴다(`ResultsPage.jsx`).
  - `epilogueCard` + `secretRevealClueId`: 그 단서가 공개됐거나 공개를 선택했으면 revealed
  - `epilogueA`/`epilogueB`: 자기보고·자백형
  - `epilogueIdentified` + `identifyingClueId`
- **기본형 3인 변형**은 둘 중 하나다.
  - 인물별 `threePlayerVariant: { "included": false }`
  - 시나리오 `threePlayerVariant: { "integratedCharacter": {...}, "mergedFromCharacterIds": [...] }`
- **가면 회의형**은 위 대신 인물마다 `minPlayers`를 둔다(3=고정, 4=4인부터, 5=5인만).
  - 맡지 않은 인물에는 `npcCard`가 있어야 NPC로 등장한다.
  - 늘 NPC인 인물은 시나리오 최상위 `npcs[]`에 둔다.

### npcCard / npcs[]

```json
{
  "id": "jumak", "name": "주막 주인", "role": "마을 어귀 주막 주인",
  "publicStatement": "공개 진술(무료)",
  "evade": "회피 대사",
  "wrongLimit": 2,
  "investigationClueId": "npc_jumak_inv",
  "keys": [
    { "level": 1, "clueIds": ["p1_6"], "npcSecrets": [], "secret": "1차 열쇠로 열리는 비밀 L1" },
    { "level": 2, "clueIds": ["p2_yejun_1"], "npcSecrets": ["mujin:1"], "secret": "2차 열쇠로 열리는 비밀 L2 (+ L2 증거 내용)" }
  ]
}
```

- `npcCard`(인물 안)에는 `id/name/role`을 쓰지 않는다. 인물의 값을 쓴다.
- `wrongLimit`: 모둠 전체 오답 허용. 기본 2
- `investigationClueId`: 이 NPC의 조사 카드 단서 id
- 열쇠는 단서 id 또는 다른 NPC의 열린 비밀(`"npcId:1"`)이다. **대안 열쇠를 2개쯤** 두어 막힘을 줄인다.
- L2는 L1이 열려 있어야 열린다.
- 열린 비밀은 연 사람만 보고, "모둠에 공개하기"로 공유한다. 상태는 `players/{uid}/npc`에 저장되므로 보안 규칙을 바꿀 필요가 없다.

## clues

```json
"phase1": {
  "label": "1단계 · 현장 수색",
  "apPerPlayer": 2, "apBonusFor3Players": 1,
  "apByPlayerCount": { "3": 3, "4": 2, "5": 2 },
  "teamBonusByPlayerCount": { "4": 1 },
  "items": []
},
"phase2": { "label": "2단계 · 심층 대질", "apPerPlayer": 2, "ownerCanSelfReveal": true, "items": [] }
```

- `apByPlayerCount`가 있으면 `apPerPlayer`보다 우선한다.
- `teamBonusByPlayerCount`: 방장에게 더 주는 AP
- `ownerCanSelfReveal`: 소유자가 자기 단서를 무료로 스스로 공개할 수 있게 한다.

단서 항목:
```json
{ "id": "p1_3", "title": "", "location": "의창 앞길", "owner": null, "content": "", "implication": "", "apCost": 1, "unlockType": "auto" }
```

- **조합(특별시트)**: `"unlockType": "combo", "requiresClueIds": ["p1_3","p1_4"], "unlockNote": "..."`. 두 단서를 모두 볼 수 있어야 확보할 수 있다.
- **소유 단서**(2단계): `"owner": "<characterId>"`
  - 다른 사람은 AP로 캐묻는다.
  - `"revealPolicy": "ownerOnly"`면 소유자만 공개할 수 있다. 기획안의 `manual_reveal_by_player`가 이것이고, `unlockType`도 `"manual_reveal_by_player"`로 적는다.
- `isCriticalClue: true`: 결과 화면 '핵심 단서'에 표시된다.
- **NPC가 된 배역의 단서**(가면 회의형): `npcMode`
  - `"investigation"`: 소유자가 NPC면 1단계 조사 카드로 이동해 AP로 조사한다.
  - `"keyEvidence"`: 소유자가 NPC면 보드에서 빠지고 L2 비밀로만 드러난다.
  - 소유자가 플레이어면 둘 다 원래 단계의 일반 소유 단서다.
- 상시 NPC의 조사 카드는 1단계에 `"owner": "<npcId>", "npcMode": "investigation"`으로 둔다.
- `npcMode` 없이 소유자가 이번 판에 없는 단서는 자동 공개된다(기본형 3인 변형용).

## resolutionPhase.steps

- 지목(공통):
  ```json
  { "id": "accusation", "prompt": "범인을 지목하세요.", "hint": "...", "type": "single_select", "options": ["charId", "...", "unknown"] }
  ```
  - options에 `{ "id", "label", "isCorrect" }` 객체도 쓸 수 있다(정답이 인물이 아닌 객관식).
- 기본형 도덕적 선택:
  ```json
  { "id": "moral_choice", "prompt": "", "options": ["reveal_all", "conceal_some"] }
  ```
  - `[{id,label}]`로 라벨을 바꿀 수 있고, `"confess"`(자백) 값도 지원한다.
- 가면 회의형 판결(moral_choice 대신):
  ```json
  { "id": "verdict", "prompt": "판결 질문", "note": "", "options": [
    { "id": "v1", "short": "①", "label": "① ...", "detail": "처분 포함 내용", "lens": { "thinker": "순자", "text": "렌즈 카드 요약" } } ] }
  ```
  - 이 스텝이 있으면 해결 화면이 지목 → (방장) 지목 마감 → 진상(`truth`) 공개 → 렌즈 카드 → 판결 과반 순서가 된다.
  - 시나리오에 `"truth": "진상 요약"`을 꼭 둔다.
  - `"firstThought": { "question": "판결 질문", "options": [{id,label}] }`를 두면 대기실에서 처음 생각을 받고, 결과 화면에서 나중 생각과 비교한다.
- 그 밖에 `roleplay_questions` 스텝, `finalReflectionCheck`(자기보고), `judgingReference`(판정 기준 모달)를 지원한다.

## endings[] — `when`으로 판정 (위에서부터 첫 매치)

```json
{ "id": "made_rule", "title": "", "message": "", "insight": "", "themeTag": "",
  "when": { "accused": "doyun", "cluesFound": ["p1_A"], "revealed": ["p2_yejun_1|jumak:2"], "verdict": "v3" } }
```

- 조건 키
  - 지목: `accused`, `accusedIn`, `accusedOptionCorrect`
  - 단서: `cluesFound`, `cluesNotFound`
  - 도덕적 선택: `moralChoiceMajority`(reveal_all/conceal_some)
  - 자백: `confessedCharacterIds`, `notConfessedCharacterIds`, `minConfessCount`, `maxConfessCount`
  - 증거 부족: `minCriticalCluesFound`
  - 판결(가면 회의): `verdict`, `verdictIn`
  - 밝혀짐: `revealed`. 각 항목은 `|`로 나눈 대안 중 하나라도 밝혀지면(단서 확보 또는 `npcId:level` 비밀이 열림) 충족된다.
- **`"when": {"fallback": true}` 결말이 정확히 1개** 있어야 한다. 없으면 결과 화면이 깨진다.
- **옛 형식 `"condition": "accused == ..."` 문자열은 엔진이 읽지 않는다.** 반드시 `when`으로 옮긴다.
- 구체적인 조건부터 앞에 놓는다. 가면 회의형은 보통 다음 순서다.
  1. 종합안 + 추가 증거
  2. 범인 + 특별시트 A + 안①
  3. 범인 + A + 안②
  4. 범인만(절반의 결말)
  5. 레드헤링 인물
  6. fallback
- 엔딩 이미지는 관리자 편집 화면에서 올린다(`imageDataUrl`).
