import { Link } from 'react-router-dom'

// 모든 화면 하단에 표시되는 법정 고지 링크 — 개인정보처리방침은 눈에 띄게(굵게) 둔다.
export default function SiteFooter() {
  return (
    <footer style={{ textAlign: 'center', padding: '28px 16px 36px', fontSize: 12, borderTop: '1px solid var(--line)', marginTop: 40 }}>
      <Link to="/privacy" style={{ color: 'var(--gold-light)', fontWeight: 800, textDecoration: 'none' }}>개인정보처리방침</Link>
      <span className="dim" style={{ margin: '0 10px' }}>·</span>
      <a href="https://open.kakao.com/me/dalpjh" target="_blank" rel="noopener noreferrer" className="dim" style={{ textDecoration: 'none' }}>문의(카카오톡 오픈채팅)</a>
      <p className="dim" style={{ margin: '8px 0 0', fontSize: 11 }}>윤리미스터리 · 교사 개인이 운영하는 도덕·윤리 수업용 콘텐츠</p>
    </footer>
  )
}
