import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import PrivacyNotice from './PrivacyNotice.jsx'

// 탐문 수사 1.0·2.0이 함께 쓰는 부품.
export const KAKAO_LINK = 'https://open.kakao.com/me/dalpjh'

// 학교 인증 게이트 — 탐문 수사는 AI 기록관이 필수라 게스트로는 플레이할 수 없다.
export function SchoolAuthGate() {
  const { verifySchoolCode } = useAuth()
  const [schoolCode, setSchoolCode] = useState('')
  const [studentName, setStudentName] = useState('')
  const [studentId, setStudentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const handleVerify = async () => {
    if (!studentName.trim() || !studentId.trim()) return setError('이름과 학번을 입력해주세요')
    setBusy(true)
    setError(null)
    try {
      await verifySchoolCode(schoolCode, studentName, studentId)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card col" style={{ borderColor: 'var(--gold)' }}>
      <strong style={{ fontFamily: 'var(--font-head)' }}>학교 인증이 필요합니다</strong>
      <p className="dim" style={{ fontSize: 12, margin: 0, lineHeight: 1.6 }}>
        탐문 수사는 AI 기록관이 모든 질문을 실시간으로 판정하는 콘텐츠라, 학교 인증을 마친 학생만 플레이할 수 있어요.
      </p>
      <label className="dim" style={{ fontSize: 12 }}>이름</label>
      <input placeholder="예: 홍길동" value={studentName} onChange={(e) => setStudentName(e.target.value)} />
      <label className="dim" style={{ fontSize: 12 }}>학번</label>
      <input placeholder="예: 30215" value={studentId} onChange={(e) => setStudentId(e.target.value)} />
      <label className="dim" style={{ fontSize: 12 }}>학교 코드</label>
      <div className="row">
        <input placeholder="학교에서 안내받은 코드" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} style={{ flex: 1 }} />
        <button className="primary" onClick={handleVerify} disabled={busy || !schoolCode}>
          {busy ? '인증 중...' : '인증하기'}
        </button>
      </div>
      <PrivacyNotice />
      {error && <p style={{ color: 'var(--blood-light)', fontSize: 12, margin: 0 }}>{error}</p>}
      <p className="dim" style={{ fontSize: 11, margin: 0 }}>
        학교 코드가 없거나 게임 사용 문의가 필요하신가요?{' '}
        <a href={KAKAO_LINK} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--gold-light)' }}>
          카카오톡 오픈채팅으로 문의하기 →
        </a>
      </p>
    </div>
  )
}

// window.confirm()은 홈 화면에 설치한 PWA(standalone)에서 브라우저가 조용히
// 차단하는 경우가 있어(버튼이 "안 먹히는" 것처럼 보임) 앱 자체 확인 모달을 쓴다.
export function ConfirmModal({ request, onCancel }) {
  if (!request) return null
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7 }}>{request.message}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button onClick={onCancel}>취소</button>
          <button
            className="primary"
            onClick={() => {
              request.action()
              onCancel()
            }}
          >
            확인
          </button>
        </div>
      </div>
    </div>
  )
}

