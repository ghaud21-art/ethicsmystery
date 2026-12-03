import { useEffect, useState } from 'react'
import { ref, onValue } from 'firebase/database'
import { db } from '../firebase/firebaseConfig'
import { loadScenario } from '../engine/scenarioLoader.js'
import { norm, charName } from './engine.js'
import { setAttention, deleteRoom } from './store.js'

// 교사용 TRPG 진행 현황. 최근 6시간 안에 만든 TRPG 방을 실시간으로 보여 준다.
// 모둠별 장면·시계·불빛·유대, 참가자와 캐릭터, 고백한 수, 엔딩. 학생이 쓴 글은 보이지 않는다(기기에만 저장).
const RECENT_MS = 6 * 60 * 60 * 1000

export default function TrpgLiveBoard() {
  const [rooms, setRooms] = useState(null)
  const [defs, setDefs] = useState({})
  const [error, setError] = useState(null)
  useEffect(() => onValue(ref(db, 'mysteryRooms'), (s) => setRooms(s.val() ?? {}), (e) => setError(e.message)), [])
  const now = Date.now()
  const list = Object.entries(rooms ?? {})
    .filter(([, r]) => r?.meta?.kind === 'trpg' && now - (r.meta.createdAt ?? 0) < RECENT_MS)
    .sort((a, b) => (b[1].meta.createdAt ?? 0) - (a[1].meta.createdAt ?? 0))
  useEffect(() => {
    const ids = [...new Set(list.map(([, r]) => r.meta.scenarioId))].filter((id) => !(id in defs))
    ids.forEach((id) => loadScenario(id).then((d) => setDefs((x) => ({ ...x, [id]: d }))).catch(() => setDefs((x) => ({ ...x, [id]: null }))))
  }, [list, defs])
  if (error) return null
  if (!list.length) return null
  const anyAtt = list.some(([, r]) => r.attention)
  return (
    <div className="col">
      <h2 className="page-title" style={{ fontSize: 19 }}>TRPG 진행 현황</h2>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>최근 6시간 안에 만든 TRPG 방입니다. 학생이 개인 화면에 쓴 글은 여기에 보이지 않습니다.</p>
      <div className="row" style={{ gap: 8 }}>
        <button className={anyAtt ? '' : 'primary'} onClick={() => list.forEach(([c]) => setAttention(c, !anyAtt))}>
          {anyAtt ? '전체 주목 해제' : `전체 주목 (${list.length}개 모둠 화면 덮기)`}
        </button>
      </div>
      <div className="scenario-grid">
        {list.map(([code, r]) => {
          const S = defs[r.meta.scenarioId]
          const st = r.trpg ? norm(r.trpg) : null
          const players = Object.values(r.players ?? {})
          const confessed = st ? Object.values(st.chars).filter((c) => c.confessed).length : 0
          const ending = st?.ended && S ? S.endings.find((e) => e.id === st.ended.endingId) : null
          return (
            <div key={code} className="card col" style={{ gap: 6 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>방 {code}{r.meta.test && <span className="pill pill-muted" style={{ marginLeft: 6 }}>테스트</span>}</strong>
                <span className="pill pill-outline">{r.meta.playerCount}인 · {r.meta.status === 'waiting' ? '캐릭터 고르는 중' : ending ? '엔딩' : '진행 중'}</span>
              </div>
              <span className="dim" style={{ fontSize: 12 }}>{S?.meta?.title ?? r.meta.scenarioId}</span>
              {st && S && (
                <>
                  <span style={{ fontSize: 13 }}>{ending ? `〈${ending.title}〉` : S.scenes[st.sceneIdx]?.title}</span>
                  <span className="dim" style={{ fontSize: 12 }}>{S.meters.filter((m) => !m.hidden).map((m) => `${m.name} ${st.meters[m.id]}`).join(' · ')} · 고백 {confessed}/{Object.keys(st.chars).length}</span>
                </>
              )}
              <span style={{ fontSize: 12 }}>
                {players.map((p) => `${p.name}${p.charId && S ? `(${charName(S, p.charId)})` : ''}`).join(', ')}
              </span>
              <div className="row" style={{ gap: 6 }}>
                <button style={{ fontSize: 12 }} onClick={() => setAttention(code, !r.attention)}>{r.attention ? '주목 해제' : '주목'}</button>
                <a href={`${window.location.pathname}#/trpg/${r.meta.scenarioId}/${code}?screen=1`} target="_blank" rel="noopener noreferrer"><button style={{ fontSize: 12 }}>공용 화면 보기</button></a>
                <button style={{ fontSize: 12, color: 'var(--blood-light)' }} onClick={() => confirm(`방 ${code}을 지울까요?`) && deleteRoom(code)}>방 지우기</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
