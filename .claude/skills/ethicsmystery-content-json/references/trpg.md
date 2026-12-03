# TRPG (`contentType: "trpg"`, `schemaVersion: "trpg-1.0"`)

5~7인 모둠 탁상 역할극. 각자 캐릭터 1명을 맡아 대본을 돌아가며 낭독하고, 결정권자의 선택·주사위 판정·고백으로 이야기가 갈린다.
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

## 체크리스트
1. 배열 안에 배열 금지(Firestore). options/beats는 객체 배열로.
2. 모든 `media`/`portrait`/`sheetMedia`/`common.tick.media`/엔딩 media id가 `media` 표에 있어야 업로드 슬롯이 생긴다(`byLight` 쓰면 `a/b/c` 접미 슬롯도).
3. 인원별로 장면 decider가 실제 활성 캐릭터인지(`minPlayers` ≤ 인원).
4. `node scripts/validate.mjs <파일>`로 검사한 뒤, 가능하면 `scratchpad`의 헤드리스 시뮬레이션(엔진 reduce로 5·6·7인 끝까지)으로 엔딩 도달을 확인.
5. 학생 글은 기기에만 저장된다. 대본에 학생 실명·학번을 요구하는 입력을 넣지 않는다.
