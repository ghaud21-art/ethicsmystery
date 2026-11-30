# 탐문 수사 (tanmun-1.0)

1인 예/아니오 문답 추리. AI 기록관(Gemini)이 `truth` + `canonicalFacts` + `fewShots`만 보고 판정하고, 최종 추리는 `slots`로 채점한다.
예시: `public/scenarios/tanmun_rescue_01.json`, `public/scenarios/tanmun_blank_01.json`

## 뼈대

```json
{
  "scenarioId": "tanmun_xxx_01",
  "contentType": "tanmun",
  "schemaVersion": "tanmun-1.0",
  "published": false,
  "guestAllowed": true,          // 기획안 aiOpenAccess: true → true (학교 인증 없이 플레이)
  "aiEnabled": true,
  "unit": "윤리와 사상 — ...",
  "difficulty": "★★★☆ (중상)",
  "meta": { "title": "", "subtitle": "", "learningObjective": "", "themes": [], "estimatedMinutes": 30 },
  "publicInfo": "공개 정보 전문 (플레이어에게 처음 보이는 전부)",
  "publicKeywordCount": 4,
  "initialCaseFiles": [{ "title": "① 무전 기록 발췌", "content": "..." }],
  "truth": "진상 전문 (문단 사이 \n\n)",
  "canonicalFacts": ["확정 사실 1", "..."],
  "fewShots": [{ "question": "...", "verdict": "네|아니오|그럴수도|중요하지않음|반려" }],
  "rejectionNote": "기록관은 사실만 판정합니다. 가치 판단은 사건이 끝난 뒤 당신의 몫입니다. (예/아니오로 답할 수 없는 질문도 반려됩니다)",
  "clueInterval": 10,            // 단서 공개 간격(문). 기본 15
  "questionCap": 50,             // 질문 마감(문). 기본 50
  "clues": [{ "title": "", "image": "clue_1_xxx.png", "content": "이미지 설명 겸 글 단서" }],
  "slots": [{ "name": "① 철수의 이유", "criteria": "인정 기준 (미적중 조건 포함)" }],
  "bonusRule": "보너스 −1문 기준",
  "epilogue": {
    "kicker": "에필로그 — 당신이 ○○입니다",
    "prompt": "상황 (줄바꿈 \n)",
    "options": [{ "id": "share", "label": "[A] ..." }, { "id": "conceal", "label": "[B] ..." }],
    "note": "어느 쪽도 정답은 아닙니다..."
  },
  "endings": [
    { "id": "E5", "code": "E5", "title": "", "when": { "noSubmit": true }, "text": "" },
    { "id": "E1", "code": "E1", "title": "", "when": { "minHits": 3, "choice": "share" }, "text": "" },
    { "id": "E2", "code": "E2", "title": "", "when": { "minHits": 3, "choice": "conceal" }, "text": "" },
    { "id": "E3", "code": "E3", "title": "", "when": { "maxHits": 2, "choice": "share" }, "text": "" },
    { "id": "E4", "code": "E4", "title": "", "when": { "maxHits": 2, "choice": "conceal" }, "text": "" }
  ],
  "reflectionPrompts": ["[경험 되짚기] ...", "...", "...", "..."]
}
```

(위 `//` 주석은 설명용이다. 실제 JSON에는 넣지 않는다.)

## 기획안 → 필드 옮기기

| 기획안 | 필드 |
|---|---|
| 공개 정보 인용문 | `publicInfo` (한 문단으로 이어 쓰기) |
| 공개 키워드 n개 | `publicKeywordCount` |
| 초동 수사 파일 | `initialCaseFiles` |
| 진상 전문 | `truth` |
| 확정 사실 목록 | `canonicalFacts` |
| **판정 특칙** | `canonicalFacts`에 사실 문장으로 **녹여 넣는다**(아래) |
| Few-shot 예시 표 | `fewShots`. 함정·반려·중요하지않음 예시를 2~4개 더하면 판정이 안정된다 |
| 가치 판단 반려 고정 문구 | `rejectionNote` |
| 단서 이미지 (n문 간격) | `clueInterval`, `clues[].image`/`content` |
| 정답 슬롯 표 | `slots[].name`, `slots[].criteria` (적중 기준을 그대로, 미적중 조건도 함께) |
| 보너스 | `bonusRule` |
| 문 수 마감 | `questionCap` |
| 에필로그 선택 화면 | `epilogue` |
| 엔딩 판정표 | `endings[].when` |
| 성찰 프롬프트 | `reflectionPrompts` |

### 판정 특칙 넣는 법 (중요)
AI 판정 프롬프트는 `truth`, `canonicalFacts`, `fewShots`만 받는다(`functions/tanmun.js`). 특칙을 따로 둘 자리가 없으므로, 특칙을 사실 문장 + 괄호 안내로 `canonicalFacts`에 넣는다. 예:
- `"일지를 찢은 목적은 증거 인멸이 아니다. 다만 규정 위반이고 기록이 사라진 것은 맞다. (그래서 '증거를 없애려고'라는 질문은 '그럴수도')"`
- `"눈사태 위험은 실제로 있었다. 그러나 눈사태가 실제로 일어났는지는 정해져 있지 않다. (\"눈사태가 일어났습니까?\"는 '그럴수도')"`
- 이름을 먼저 알려 주지 않는 규칙, 시점에 따라 갈리는 사실, "진상에 없는 구체 정보는 추측으로 '네' 금지"도 같은 방식으로 넣는다.

### 엔딩 조건(`endings[].when`)
- 위에서부터 처음 맞는 결말을 고른다. `noSubmit` 결말(최종 추리를 한 번도 안 내고 포기)은 **맨 앞**에 둔다. 이때는 에필로그 선택 없이 바로 그 결말이 나온다.
- `minHits`/`maxHits`: 적중한 슬롯 수(사건 해결이면 슬롯 전체)
- `choice`: `epilogue.options[].id`
- 에필로그·엔딩이 없는 기획안이면 두 필드를 빼면 된다(등급만 나온다).

### 엔진 공통값 (기획안이 "공통 스펙 준용"이면 건드리지 않음)
- 오답 제출 +5문, 긴급 단서 +10문, 최종 추리 3회
- 미해결 +25문(슬롯 1개당 −4, 최소 +10)
- 등급 S≤15 / A≤25 / B≤35 / C≤45 / D. 다르게 하려면 `grades: [{grade, max, title}]`

## 미디어
`clues[].image` 파일은 관리자 탐문 편집 화면의 단서 칸 아래 업로드 자리에 올린다. 표지 일러스트는 관리자 목록의 썸네일 기능으로 따로 올린다.

## 지원하지 않는 것
- 게스트용 사전 제작 질문 카드: 탐문 페이지에 자리가 없다. 기획안에 있으면 "엔진에 자리가 없어 넣지 않았다"고 알린다.
- AI 판정 결과의 `reason_short`: 엔진이 verdict만 쓴다.
