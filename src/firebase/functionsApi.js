import { httpsCallable } from 'firebase/functions'
import { functions } from './firebaseConfig'

const verifySchoolCodeCallable = httpsCallable(functions, 'verifySchoolCode')
const getMyResultsCallable = httpsCallable(functions, 'getMyResults')
const getAiFeedbackCallable = httpsCallable(functions, 'getAiFeedback')
// 파싱 응답이 크고(전체 시나리오 JSON) Gemini 처리 시간도 걸릴 수 있어 타임아웃을 넉넉히 둔다.
const parseScenarioDocCallable = httpsCallable(functions, 'parseScenarioDoc', { timeout: 180000 })

export async function verifySchoolCode(code, name, studentId) {
  const result = await verifySchoolCodeCallable({ code, name, studentId })
  return result.data
}

export async function getMyResults(code, name, studentId) {
  const result = await getMyResultsCallable({ code, name, studentId })
  return result.data
}

export async function getAiFeedback({ reflectionLogId, nickname, scenarioTitle, endingTitle, endingMessage, qaPairs }) {
  const result = await getAiFeedbackCallable({ reflectionLogId, nickname, scenarioTitle, endingTitle, endingMessage, qaPairs })
  return result.data
}

export async function parseScenarioDoc({ fileBase64, mimeType }) {
  const result = await parseScenarioDocCallable({ fileBase64, mimeType })
  return result.data
}

const judgeTanmunQuestionCallable = httpsCallable(functions, 'judgeTanmunQuestion')
const gradeTanmunDeductionCallable = httpsCallable(functions, 'gradeTanmunDeduction')

export async function judgeTanmunQuestion(scenarioId, question) {
  const result = await judgeTanmunQuestionCallable({ scenarioId, question })
  return result.data // { verdict }
}

export async function gradeTanmunDeduction(scenarioId, deduction) {
  const result = await gradeTanmunDeductionCallable({ scenarioId, deduction })
  return result.data // { slotHits: bool[], bonusHit: bool }
}

// TRPG 개인 에필로그 — 엔딩 화면에서 자동으로 한 번 부른다. 입력은 저장하지 않고 문단만 돌려준다.
const generateTrpgEpilogueCallable = httpsCallable(functions, 'generateTrpgEpilogue', { timeout: 60000 })
export async function generateTrpgEpilogue(payload) {
  const result = await generateTrpgEpilogueCallable(payload)
  return result.data // { paragraph }
}

// 탐문 수사 2.0 용의자 심문 — 판정·규칙·연기 세 단계라 시간이 조금 걸린다.
const interrogateTanmunSuspectCallable = httpsCallable(functions, 'interrogateTanmunSuspect', { timeout: 60000 })
export async function interrogateTanmunSuspect(payload) {
  const result = await interrogateTanmunSuspectCallable(payload)
  return result.data // { reply, intent, trust, trustDelta, refused, brokenLieId, revealedSecretId, revealedSecretText }
}
