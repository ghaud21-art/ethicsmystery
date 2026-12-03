# TRPG (`contentType: "trpg"`, `schemaVersion: "trpg-1.0"`)

5~7인 모둠 탁상 역할극(1~2인 시나리오도 가능 — 아래 '1~2인 시나리오'). 각자 캐릭터 1명을 맡아 대본을 돌아가며 낭독하고, 결정권자의 선택·주사위 판정·고백으로 이야기가 갈린다.
엔진: `src/trpg/engine.js` (순수 reducer), 동기화: `src/trpg/store.js` (RTDB `mysteryRooms/{code}`, `meta.kind='trpg'`).
견본: `public/scenarios/trpg_school_01.json` — 생성 스크립트 `examples/trpg_school.py` (헬퍼 R/G/M/FX/CHECK/CHOICE/OPT/CONFESS). **새 시나리오는 이 스크립트를 복사해 내용만 바꾸는 것이 가장 안전하다.**

## 최상위
| 필드 | 설명 |
|---|---|
| `scenarioId`, `contentType:"trpg"`, `schemaVersion:"trpg-1.0"`, `published:false` | |
| `guestAllowed` (기본 true), `aiEnabled` (기본 true) | 관리자 스위치. aiEnabled면 엔딩에서 AI 개인 에필로그를 자동 생성(함수 `generateTrpgEpilogue`) |
| `meta` | `title, subtitle, themes[], estimatedMinutes, supportedPlayerCounts:[5,6,7], audience` |
| `rules[3]` | 대기실·소개에 보이는 규칙 세 줄 |
| `dice` | `{sides:6, normal:5, hard:6, helpBond:3}` — 유대 ≥ helpBond면 도움 +1 가능 |
| `stats[]` | `{id,name,desc}` 3개 (견본: courage/care/grit) |
| `meters[]` | `{id,name,min,max,start,desc}` — 엔진은 `clock`, `light`, `bond` id를 쓴다 |
| `statuses` | `{tired, swallowed, half}` 이름·설명 (판정/고백 보정) |
| `confession` | `{stat, target, bondEase:{bond,target}, roofBonus, firstAfter, secondAfter, roofTwoPlus, guide}` |
| `common.tick` | `{text, media}` — 시계가 오를 때 자동 로그 |
| `secretFooter`, `commonGoal`, `answerAll` | 비밀 시트 하단 문구, 공동 목표, 전원 지목 시 기록·엔딩에 쓰는 이름(버튼으로 노출 안 됨) |
| `characters[]` | 아래 |
| `scenes[]` | 아래 (prologue … final) |
| `endings[]` | 순서대로 검사, 첫 일치가 엔딩 (아래) |
| `world` | 엔딩 뒤 세계 문단: `light[6]`(불빛 0~5별 문장), `unsolved`, `broadcast`, `broadcastTail`, `score`, `gateTitle`, `gateMedia`(예 `M-80` → `M-80a/b/c`), `gateCarry`, `gateHidden`, `gateEnd` |
| `epilogue` | 개인 에필로그 틀: `media, head, headE5, book("{name}"), leave, take, end("{name}"), endE5` |
| `reflectionPrompts[4]`, `futureLine` | 성찰 질문 4개(4번째는 두고 갈/가지고 갈 것을 보여 줌), 1년 뒤의 나에게 |
| `media` | `{ "M-00": {kind:"video"|"image", label} … }` — 관리자 편집기의 업로드 슬롯 목록. URL은 `mediaUrls[slotId]`에 저장됨 |

## 캐릭터
`id, name, minPlayers(5|6|7), portrait("P-0x"), sheetMedia, epilogueMedia("M-81-{id}" — 캐릭터별 개인 에필로그 배경, 안 올리면 epilogue.media 공통 배경), intro, catchphrase, stats{…}, leads, fit, look, at427, hidden, lose, keep, coop, saw, confessLine, roofLine, roofLineIf?, epilogue:[고백했을 때, 안 했을 때]`
- `mask` (고백 전 특기) / `face` (고백 후 특기): `{name, text, effect, per:"scene"|"game", uses}` — `per`·`uses` 없으면 무제한.
- `faceChoice: [face, face]` 이면 고백 뒤 둘 중 하나를 고른다.
- `variants: {"5": {...}, "6": {...}}` — 인원수별 덮어쓰기(at427, hidden, saw, faceChoice, epilogueTail 등).
- effect 코드(엔진 구현됨): `proxyRoll doubleHelp autoInvestigate rerollOther setSix blockLightLoss cancelFail confessPlus2 immuneStatus autoConfess borrowStat objectDecision skipQuestion revote`. 새 효과가 필요하면 엔진을 고쳐야 한다.

## 개인 프롤로그 (선택)
캐릭터를 고른 뒤 본편 전에 학생이 자기 화면에서 혼자 한 장씩 넘겨 읽는 이야기(캐릭터당 약 8분). 비밀 시트 내용을 이야기로 풀어 쓴 것.
- 최상위 `prologueEnabled`(기본 true, 관리자 스위치).
- 캐릭터 `prologue: { title, pages:[{title, blocks:[…]}], lines:{…} }`. 블록: `{t:'p', text, em?}` · `{t:'choice', key, prompt, options:[{id:'A', text}…]}` · `{t:'input', key, max, prompt, placeholder, default, note?}`.
- 고른 것·쓴 것은 대본 어디서든 `{pro.<캐릭터id>.<key>}`로 쓴다. 쓰기는 그 글, 고르기는 고른 보기의 글. `lines.<이름> = {by:'c1', A:'…', B:'…', C:'…'}`를 두면 `{pro.id.이름}`이 고른 답에 맞는 문장이 된다(문장 안에 다른 `{pro…}`를 넣어도 됨).
- 쓰인 곳: roofLine·confessLine·`confessTail`(고백 뒤에 붙는 한 줄)·epilogue·epilogueTail·read/private 문단. `private`에 `for:'<캐릭터id>'`를 주면 그 캐릭터 화면에만 보인다. input beat의 `defaultFor:{<id>:'{pro.…}'}`는 입력칸을 미리 채운다. 조건 `if:{has:'<id>'}`(그 캐릭터가 있는 인원일 때), `if:{pro:[id,key,값]}`.
- 인원에 따라 다른 캐릭터를 겸하면 `variants["5"].prologue`로 판을 따로 둔다(다른 캐릭터를 목격하는 장면, 없는 캐릭터 언급을 꼭 맞출 것).
- 프롤로그 선택은 대사의 결만 바꾸고 판정·엔딩 조건에는 쓰지 않는다. 입력 글은 조사(을/를)를 붙이지 말고 「」『』〈〉 '…' 따옴표로 감싼다.

## 장면
`{id, title, place?, minutes, decider:{"7":charId,"6":…,"5":…}, beats:[…]}` — decider는 `"scene"` 결정권자. 텍스트의 `{N}`(인원), `{target}`(지목된 캐릭터)는 치환된다.

### beat 종류 (`t`)
자동 진행: `read{text}`, `guide{text}`, `media{id, byLight?}`, `private{text,note}`(각자 화면), `common{id:"tick"}`, `effect{fx:[…]}`, `setRoofMode{mode:"first"|"all"|"volunteer"}`, `roofEnd`, `ending`.
멈춤(상호작용): 
- `pause{label}` — 아무나 다음.
- `choice{id, decider:"scene"|charId, prompt, options:[{id,label,beats,pick?:"character", fx?}]}` — 결정권자가 제안→확정. `pick:"character"`면 대상 캐릭터를 골라 `{target}`이 된다.
- `check{id, who:"one"|"all"|"target"|"char:ID", stat|[stat…], target, investigate?, majority?, retryUntilSuccess?, success[], fail[], successEach[], failEach[], note}`.
- `input{key, prompt, placeholder, default, shared?}` — 각자 기기에 저장(`bookTitle` 등). `shared`면 모두에게 방송 문장으로 쓰임.
- `skippable{who:"target", skipAbility, guide, read[], skip[]}`.
- `confess{id, place, roof?}` — 고백 기회. 옥상(`roof:true`)은 `setRoofMode`를 따른다.
- `designate{prompt, guide}` — 답안 작성자가 캐릭터를 한 명 이상 골라 제출. [우리 모두] 버튼은 없음(힌트가 되므로) — 전원을 고르면 `all`로 처리. guide에 [우리 모두]를 언급하지 말 것.
- `vote{prompt}` — 비밀 투표(과반).
- `finalInput{guide, fields:[{key:"leave",…},{key:"take",…}]}` — 나로서 쓰는 마지막 글, 공유 여부 선택.
모든 beat는 `if` 조건을 가질 수 있다(견본 참고: `{flag}`, `{meter, gte}` 등 — `engine.js`의 `cond`).

### fx (효과)
`{v:"light"|"clock"|"bond", d:±n}`, `{flag:"unsolved", add:"장소명"}`, `{flag, set:"{target}"}`, `{status:"tired"}`(판정 대상에게), `{broadcast:"target"|"self"}`.

## 엔딩
`{id, title, media, when:{…}, paras[]}` — 순서대로 검사. 견본: E5 `{vote:"no"}` → E4 고백 비율 low → E3 지목 틀림 → E1 [우리 모두]+전원 고백 → E2 [우리 모두]. 고백 비율: 전원 `all`, 과반 `half`, 그 외 `low`.

## 1~2인 시나리오 (견본 `public/scenarios/trpg_broadcast_01.json`, 생성 `examples/trpg_broadcast.py`)
《백 번째 방송》이 쓰는 확장. 위의 모둠형 필드와 섞어 써도 된다.
- **동반자(npc)**: `supportedPlayerCounts:[1,2]`, 캐릭터 `minPlayers:1`. 사람이 맡지 않은 캐릭터는 `st.npc`가 되어 대본 규칙으로 움직인다.
  - choice/poll에 `npc:[{if:{…}, opt:'A'}, {opt:'B'}]` (위에서부터 처음 맞는 것, poll은 `opt:'$follow'`로 사람의 답을 따름). 규칙이 없으면 동반자 몫의 선택을 사람이 대신 고른다.
  - check의 `who:'char:ID'`가 동반자면 자동으로 굴린다. input은 `npcText:{id:'…'}`. 고백은 최상위 `npcConfess`(조건식)가 맞으면 동반자가 고백한다.
  - 엔딩 뒤 동반자의 개인 프롤로그를 읽기 전용으로 연다(`epilogue.partnerKicker`, `partnerNote`).
- **조건식 확장**(`engine.js` `cond`): `m:{지표:[최소,최대]}`, `eq:[flag,값]`, `not/any/all`, `n`(인원), `npc:'id'|true|false`, `self:'id'|'all'|'$me'`(스스로 고백), `known:'id'|'all'`(고백 또는 들킴), `humanSelf:true`, `input:'키'`(그 글이 있을 때), `poll:[id,답]`, `split:id`, `final:[id,답]`(모두 그 답), `mutual:id`(서로를 지목), `flag`, `pro:[id,key,값]`, `has`.
- **새 beat**: `read{style:'broadcast'|'radio'}`(방송 원고·수신 목소리 상자) · `poll{id, prompt, options, private?, agree?, leaveOpt?, leaveDefault?, npc?, note, doneText, againText, resultLabel}` — 각자 고르는 질문. `agree`면 갈릴 때 한 번 더, 그래도 갈리면 `split`. `leaveOpt`를 고른 사람이 `flags.leaver`. · `answerInputs{key, cats:[{id, kw:[낱말…], text}], other, intro("{name}·{q}"), style}` — 함께 남긴 글을 낱말로 분류해 답 문단을 붙인다.
- **input 확장**: `store:true`(함께 남기는 글 → 대본·엔딩에서 `{in.키}` / `{in.키.캐릭터}`), `max`(60 넘으면 여러 줄), `writer:'id'`(그 캐릭터만 씀, 동반자면 사람이 대신), `optional`, `defaultFor`.
- **check 확장**: `bonus:[{if, d, label}]`. 특기 effect `autoStat`(+`stat`: 그 능력치 판정·고백을 굴리지 않고 성공), `plus2Other`(상대 판정 +2).
- **fx 확장**: `{expose:'id', text?}`(들킴 — 고백한 것으로 치되 `exposed`로 기록, 특기는 맨얼굴로), `{confess:'id'}`(판정 없이 스스로 고백), `{spendMask:'id'}`, `{v:'아무 지표', d}`.
- **지표**: `meters[].hidden:true`면 화면에 안 보임(엔딩·조건에만). 신뢰·유대는 id를 꼭 `bond`로(고백 난이도·도와주기).
- **엔딩 `if`**: 엔딩에 `if`(조건식)를 쓰면 위에서부터 처음 맞는 것. 마지막 하나는 `if` 없이(그 밖의 경우). `paras`에 `{if, text, style}` 객체 가능. 최상위 `endingTails:[{if, text}]`는 엔딩 끝에 덧붙고, 엔딩에 `noTail:true`면 빠진다.
- **개인 에필로그**: `epilogue.heads:{엔딩id: 머리말}`, `finalPoll`(마지막 질문 poll id) + `finalLines:{both, one, none, me}`, `futureLabel`. `book/leave/take`는 없으면 생략.
- **화면 문구**: `contentNote`(시작 전 내용 안내), `introNote`, `howTo`, `labels.sceneEnd`, `cardLeads:false`, `sheetLabels:{look, hidden, lose, keep, coop, saw}`, `sheetRules[]`, `submitNote`, 장면 `tab`(짧은 장면 이름), `confession.panelNote`.
- **미디어 배치**: 캐릭터 `prologue.media:{"장 번호(0부터)": id 또는 [id…]}`(프롤로그 장마다 이미지·영상), 엔딩 `paras`에 `{media:id, if?}`(엔딩 중간·조건부 미디어), 최상위 `titleMedia`(소개 화면, 기본 M-00). `sheetMedia`는 없어도 된다.
- **조사 자동**: `{pro.mujin.gen:가}`처럼 쓰면 학생이 지은 이름 받침에 맞춰 이/가·은/는·을/를·과/와·으로/로 등을 붙인다.
- `aiEnabled:false`로 두면 개인 에필로그는 캐릭터 `epilogue[스스로 고백, 아님]` 문단을 쓴다(AI 함수의 배경 설명은 학교 시나리오용).

## 체크리스트
1. 배열 안에 배열 금지(Firestore). options/beats는 객체 배열로.
2. 모든 `media`/`portrait`/`sheetMedia`/`common.tick.media`/엔딩 media id가 `media` 표에 있어야 업로드 슬롯이 생긴다(`byLight` 쓰면 `a/b/c` 접미 슬롯도).
3. 인원별로 장면 decider가 실제 활성 캐릭터인지(`minPlayers` ≤ 인원).
4. `node scripts/validate.mjs <파일>`로 검사한 뒤, 가능하면 `scratchpad`의 헤드리스 시뮬레이션(엔진 reduce로 지원 인원마다 끝까지, 1인이면 캐릭터별로)으로 모든 엔딩 도달과 남은 `{…}` 토큰이 없는지 확인.
5. 학생 글은 기기에만 저장된다. 대본에 학생 실명·학번을 요구하는 입력을 넣지 않는다.
