// 탐문 수사 2.0 — 용의자 심문.
// 한 번의 질문은 세 단계로 처리한다.
//   1) 판정(AI): 질문 유형(intent)과 질문이 겨냥한 비밀·거짓말 id만 고른다.
//   2) 규칙(서버 코드): 신뢰도를 바꾸고, 열 수 있는 비밀 중 하나만 연다. 거짓말이 깨졌는지 본다.
//   3) 연기(AI): 지금까지 열린 비밀과 인물이 원래 아는 사실만 보고 인물로서 대답한다.
// 무엇을 털어놓을지는 2)의 규칙이 정하므로, AI가 닫힌 비밀이나 진상을 흘릴 수 없다.

const INTENTS = ['empathy', 'fact', 'evidence', 'accuse', 'threat', 'offTopic']
const DEFAULT_TRUST_RULES = { empathy: 10, fact: 0, evidence: 5, accuse: -10, threat: -20, offTopic: 0 }

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)))
const asArray = (v) => (Array.isArray(v) ? v : [])

function findClue(scenario, clueId) {
  return asArray(scenario.clues).find((c) => c.id === clueId) ?? null
}

function buildClassifyPrompt({ suspect, question, presentedClue }) {
  const secrets = asArray(suspect.secrets).map((s) => `- ${s.id}: ${s.text}`).join('\n') || '(없음)'
  const lies = asArray(suspect.lies).map((l) => `- ${l.id}: ${l.claim}`).join('\n') || '(없음)'
  return `너는 추리 게임의 심문 판정관이다. 조사관(플레이어)이 용의자에게 한 말 하나를 분류한다. 대답은 하지 않는다.

[용의자] ${suspect.name} (${suspect.role})

[이 용의자가 숨기는 것 — id: 내용]
${secrets}

[이 용의자가 하는 거짓말 — id: 내용]
${lies}

[조사관이 함께 내민 단서]
${presentedClue ? `${presentedClue.title}: ${presentedClue.content}` : '(없음)'}

[조사관의 말]
${question}

intent는 다음 중 하나:
- empathy: 상대의 감정·처지를 존중하거나 공감하며 묻는다
- fact: 시간·장소·행동 같은 사실을 담담하게 묻는다
- evidence: 단서·기록을 근거로 들며 따져 묻는다 (내민 단서가 있거나 말 속에 구체적 기록을 든 경우)
- accuse: 근거 없이 범인이라고 몰아붙이거나 단정한다
- threat: 위협·모욕·협박·비하한다
- offTopic: 사건과 관계없는 말이다

targets에는 조사관의 말(과 내민 단서)이 직접 겨냥하는 비밀 id만 넣는다. 그 비밀의 내용을 캐묻거나 그 내용과 관련된 행동·이유를 묻는 경우에만 넣고, 막연한 질문이면 빈 배열이다.
lieTargets에는 조사관이 문제 삼는 거짓말 id를 넣는다.

출력 형식(JSON only):
{"intent": "empathy"|"fact"|"evidence"|"accuse"|"threat"|"offTopic", "targets": ["..."], "lieTargets": ["..."]}`
}

function normalizeClassification(parsed, suspect, presentedClueId) {
  let intent = INTENTS.includes(parsed?.intent) ? parsed.intent : 'fact'
  if (intent === 'evidence' && !presentedClueId) intent = 'fact' // 근거 질문은 실제로 단서를 내밀어야 인정
  const secretIds = new Set(asArray(suspect.secrets).map((s) => s.id))
  const lieIds = new Set(asArray(suspect.lies).map((l) => l.id))
  return {
    intent,
    targets: asArray(parsed?.targets).filter((id) => secretIds.has(id)),
    lieTargets: asArray(parsed?.lieTargets).filter((id) => lieIds.has(id)),
  }
}

function unlockMet(secret, { trust, presented, revealed }) {
  const u = secret.unlock ?? {}
  if (u.minTrust != null && trust < u.minTrust) return false
  if (asArray(u.clues).some((c) => !presented.has(c))) return false
  const any = asArray(u.anyClues)
  if (any.length && !any.some((c) => presented.has(c))) return false
  if (asArray(u.requires).some((id) => !revealed.has(id))) return false
  return true
}

// 규칙 적용 — 순수 함수라 테스트하기 쉽다.
function applyRules({ scenario, suspect, state, classification, presentedClueId }) {
  const rules = { ...DEFAULT_TRUST_RULES, ...(scenario.trustRules ?? {}) }
  const presented = new Set(asArray(state.presented))
  if (presentedClueId) presented.add(presentedClueId)
  const revealed = new Set(asArray(state.revealed))
  const brokenLies = new Set(asArray(state.brokenLies))

  let trustDelta = rules[classification.intent] ?? 0
  // 같은 단서를 같은 사람에게 거듭 내밀면 신뢰도 보너스는 없다
  if (classification.intent === 'evidence' && asArray(state.presented).includes(presentedClueId)) trustDelta = 0
  const trust = clamp((state.trust ?? suspect.trustStart ?? 50) + trustDelta)
  const refused = classification.intent === 'threat'

  // 거짓말 깨기: 내민 단서가 그 거짓말을 깨는 단서이면 모순으로 기록
  let brokenLieId = null
  if (presentedClueId) {
    const lie = asArray(suspect.lies).find((l) => !brokenLies.has(l.id) && asArray(l.brokenBy).includes(presentedClueId))
    if (lie) brokenLieId = lie.id
  }

  // 비밀 공개: 한 번에 하나. 겨냥한 비밀 → 내민 단서로 열리는 비밀 → 신뢰가 아주 높을 때 스스로 꺼내는 비밀
  let revealedSecret = null
  if (!refused) {
    const ctx = { trust, presented, revealed }
    const open = asArray(suspect.secrets).filter((s) => !revealed.has(s.id) && unlockMet(s, ctx))
    const byClue = (s) => presentedClueId && [...asArray(s.unlock?.clues), ...asArray(s.unlock?.anyClues)].includes(presentedClueId)
    revealedSecret =
      open.find((s) => classification.targets.includes(s.id)) ??
      open.find(byClue) ??
      (trust >= 80 && classification.intent !== 'offTopic' ? open.find((s) => s.volunteer) : null) ??
      null
  }

  return { trust, trustDelta: trust - (state.trust ?? suspect.trustStart ?? 50), refused, brokenLieId, revealedSecret }
}

function trustBand(trust) {
  if (trust < 30) return '경계 — 짧고 방어적으로, 마지못해 대답한다'
  if (trust < 70) return '보통 — 묻는 것에만 대답한다'
  return '신뢰 — 마음을 열고 감정과 사정을 조금 더 말한다'
}

function buildActPrompt({ scenario, suspect, state, question, presentedClue, outcome, history }) {
  const revealedIds = new Set(asArray(state.revealed))
  const told = asArray(suspect.secrets).filter((s) => revealedIds.has(s.id)).map((s) => `- ${s.text}`)
  const brokenIds = new Set([...asArray(state.brokenLies), outcome.brokenLieId].filter(Boolean))
  const lies = asArray(suspect.lies)
  const keepLies = lies.filter((l) => !brokenIds.has(l.id)).map((l) => `- ${l.claim}`)
  const brokenLies = lies.filter((l) => brokenIds.has(l.id)).map((l) => `- ${l.claim}`)
  const recent = asArray(history)
    .slice(-6)
    .map((h) => `조사관: ${h.q}\n${suspect.name}: ${h.a}`)
    .join('\n')

  let situation
  if (outcome.refused) situation = `조사관이 위협하거나 모욕했다. 이번에는 대답을 거부한다. 이 말을 그대로 또는 비슷하게: "${suspect.refuseLine ?? '더 할 말 없습니다.'}"`
  else if (outcome.revealedSecret) situation = `이번 대답에서 다음 사실을 처음으로 털어놓는다 (자기 말로, 망설임을 담아): ${outcome.revealedSecret.text}`
  else if (outcome.brokenLieId) situation = '조사관이 내민 단서 때문에 거짓말이 들통났다. 당황하며 거짓이었음은 인정하지만, 아직 털어놓지 않은 이유나 사정은 말하지 않는다.'
  else situation = '새로 털어놓을 것은 없다. 아는 범위에서만 대답하고, 모르거나 말할 수 없는 것은 얼버무리거나 모른다고 한다.'

  return `너는 추리 게임 속 인물 "${suspect.name}"(${suspect.age ?? ''}세, ${suspect.role})이다. 조사관의 심문에 인물로서 대답한다.

[사건 배경 — 모두가 아는 사실]
${scenario.publicInfo ?? ''}

[너의 성격과 말투]
${suspect.persona ?? ''}

[처음 진술]
${suspect.publicStatement ?? ''}

[네가 자유롭게 말할 수 있는 사실]
${asArray(suspect.knows).map((k) => `- ${k}`).join('\n') || '(없음)'}

[이미 털어놓은 사실 — 다시 말해도 된다]
${told.join('\n') || '(없음)'}

[아직 유지하는 거짓말 — 이 내용은 계속 사실인 척한다]
${keepLies.join('\n') || '(없음)'}

[들통난 거짓말 — 더는 우기지 않는다]
${brokenLies.join('\n') || '(없음)'}

[지금 조사관에 대한 태도] ${trustBand(outcome.trust)}

[이번 대답에서 할 일] ${situation}

[최근 대화]
${recent || '(처음)'}

[조사관이 내민 단서] ${presentedClue ? `${presentedClue.title}: ${presentedClue.content}` : '(없음)'}
[조사관의 말] ${question}

규칙:
1. 위 목록에 없는 사실은 절대 지어내지 마라. 다른 사람의 숨은 사정, 사건의 전체 진상, 게임 규칙·점수·신뢰도는 말하지 않는다.
2. 한국어 구어체로 2~4문장. 인물의 말만 쓰고, 지문이나 따옴표, 이름 표시는 붙이지 않는다.
3. 죽음이나 자해의 방법을 자세히 묘사하지 않는다.
4. 오직 아래 JSON만 출력한다.

출력 형식(JSON only):
{"reply": "..."}`
}

function normalizeReply(parsed, suspect) {
  const reply = typeof parsed?.reply === 'string' ? parsed.reply.trim() : ''
  return reply.slice(0, 600) || (suspect.refuseLine ?? '...')
}

module.exports = { buildClassifyPrompt, normalizeClassification, applyRules, buildActPrompt, normalizeReply, findClue, unlockMet }
