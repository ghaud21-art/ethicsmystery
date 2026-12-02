import { Link } from 'react-router-dom'

// 이름·학번 입력란 아래에 두는 짧은 수집 안내
export default function PrivacyNotice() {
  return (
    <p className="dim" style={{ fontSize: 11, lineHeight: 1.6, margin: '4px 0 0' }}>
      입력한 이름·학번은 성찰 기록 저장과 본인 기록 다시 보기에만 쓰이며, 수업한 학년도 말에 삭제됩니다.
      만 14세 미만은 학교를 통해 보호자 동의를 받은 경우에만 인증해 주세요. 원하지 않으면 게스트로 플레이할 수 있어요.{' '}
      <Link to="/privacy" target="_blank" style={{ color: 'var(--gold-light)' }}>개인정보처리방침</Link>
    </p>
  )
}
