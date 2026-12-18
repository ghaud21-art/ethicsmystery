// 탐문 수사 2.0(현장 조사 · 퍼즐 · 심문)의 진행 상태. 1.0과 같은 이유로 localStorage에 둔다.
// 점수는 1.0처럼 "문" — 심문 질문 1개 +1, 퍼즐 힌트 +hintCost, 최종 추리 오답 +wrongAttemptPenalty,
// 미해결 종료 시 감면된 페널티. 낮을수록 좋다.
const KEY_PREFIX = 'ethicsmystery.tanmunCaseRun.'

export const MAX_CASE_ATTEMPTS = 3

export function newCaseRun(scenario, playerName = '') {
  const suspects = {}
  for (const s of scenario.suspects ?? []) {
    suspects[s.id] = { trust: s.trustStart ?? 50, presented: [], revealed: [], brokenLies: [], chat: [] }
  }
  return {
    scenarioId: scenario.scenarioId,
    playerName,
    step: 'play', // play -> ended
    found: [], // 찾은 단서 id (찾은 순서)
    visited: [], // 눌러 본 핫스팟 id
    solvedPuzzles: [],
    puzzleHints: [], // 힌트를 연 퍼즐 id
    suspects,
    attempts: [], // { text, slotHits, bonusHit }
    bestSlotHits: 0,
    solved: false,
    bonusHit: false,
    finalScore: null,
    startedAt: Date.now(),
  }
}

export const saveCaseRun = (id, run) => localStorage.setItem(KEY_PREFIX + id, JSON.stringify(run))
export function getCaseRun(id) {
  try {
    const run = JSON.parse(localStorage.getItem(KEY_PREFIX + id))
    return run?.suspects ? run : null
  } catch {
    return null
  }
}
export const clearCaseRun = (id) => localStorage.removeItem(KEY_PREFIX + id)

export const perSuspectLimit = (scenario, suspect) => suspect?.questionLimit ?? scenario.questionLimitPerSuspect ?? 8
export const totalCap = (scenario) => scenario.questionCap ?? 24
export const hintCost = (scenario) => scenario.hintCost ?? 2
export const wrongPenalty = (scenario) => scenario.wrongAttemptPenalty ?? 4

export function askedCount(run, suspectId) {
  return run.suspects[suspectId]?.chat?.length ?? 0
}
export function totalAsked(run) {
  return Object.values(run.suspects).reduce((n, s) => n + (s.chat?.length ?? 0), 0)
}

export function currentScore(scenario, run) {
  return totalAsked(run) + run.puzzleHints.length * hintCost(scenario) + run.attempts.length * wrongPenalty(scenario)
}

// 미해결 종료 페널티 — 슬롯 1개 적중당 2문 감면, 최소 +4문
export function caseUnresolvedPenalty(bestSlotHits) {
  return Math.max(4, 10 - 2 * bestSlotHits)
}

export function finishCaseRun(scenario, run, { solved, bonusHit }) {
  const base = currentScore(scenario, run)
  const finalScore = solved ? base - (bonusHit ? 1 : 0) : base + caseUnresolvedPenalty(run.bestSlotHits)
  return { ...run, step: 'ended', solved, bonusHit: solved ? bonusHit : false, finalScore: Math.max(0, finalScore) }
}

// 잠긴 장소: unlock.clues(모두)·anyClues(하나 이상)를 찾았는지 본다
export function locationOpen(location, found) {
  const u = location.unlock
  if (!u) return true
  const have = new Set(found)
  if ((u.clues ?? []).some((c) => !have.has(c))) return false
  if ((u.anyClues ?? []).length && !(u.anyClues ?? []).some((c) => have.has(c))) return false
  return true
}

export function hotspotDone(hotspot, run) {
  if (hotspot.puzzleId) return run.solvedPuzzles.includes(hotspot.puzzleId)
  return run.visited.includes(hotspot.id)
}

export function normalizeCode(v) {
  return String(v ?? '').replace(/\s+/g, '').toLowerCase()
}

// 심문 태도 요약 — 결과 화면의 성찰 자료
export function interrogationStats(run) {
  const counts = { empathy: 0, fact: 0, evidence: 0, accuse: 0, threat: 0, offTopic: 0 }
  let revealed = 0
  let contradictions = 0
  for (const s of Object.values(run.suspects)) {
    for (const c of s.chat ?? []) counts[c.intent] = (counts[c.intent] ?? 0) + 1
    revealed += s.revealed?.length ?? 0
    contradictions += s.brokenLies?.length ?? 0
  }
  return { counts, revealed, contradictions }
}

export const INTENT_LABELS = {
  empathy: '공감·존중',
  fact: '사실 확인',
  evidence: '근거 제시',
  accuse: '근거 없는 추궁',
  threat: '위협·모욕',
  offTopic: '사건과 무관',
}

export function blurModeOf(scenario) {
  return ['always', 'tap', 'off'].includes(scenario.blurMode) ? scenario.blurMode : 'always'
}
