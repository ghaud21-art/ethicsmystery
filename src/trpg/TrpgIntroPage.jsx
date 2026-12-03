import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Masthead from '../components/Masthead.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { loadScenario } from '../engine/scenarioLoader.js'
import { createTrpgRoom, joinTrpgRoom, peekTrpgRoom, createTestRoom } from './store.js'
import { TrpgMedia } from './TrpgRoomPage.jsx'
import PrivacyNotice from '../components/PrivacyNotice.jsx'
import './trpg.css'

const NICK_KEY = 'ethicsmystery.trpg.nickname'

export default function TrpgIntroPage() {
  const { scenarioId } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { uid, isAdmin, tier } = useAuth()
  const [S, setS] = useState(null)
  const [loadErr, setLoadErr] = useState(null)
  const [name, setName] = useState(() => localStorage.getItem(NICK_KEY) ?? '')
  const [count, setCount] = useState(5)
  const [code, setCode] = useState((params.get('join') ?? '').toUpperCase())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadScenario(scenarioId)
      .then((s) => {
        setS(s)
        setCount(s.meta.supportedPlayerCounts[0])
      })
      .catch((e) => setLoadErr(e.message))
  }, [scenarioId])

  if (loadErr) return <div className="page"><Masthead showBack /><div className="card">불러오지 못했습니다: {loadErr}</div></div>
  if (!S) return <div className="page dim">불러오는 중...</div>

  const playable = isAdmin || S.published
  const guestBlocked = S.guestAllowed === false && tier === 'guest' && !isAdmin

  const run = async (fn) => {
    if (!name.trim()) return setError('닉네임을 입력해 주세요')
    if (!uid) return setError('접속 준비 중입니다. 잠시 후 다시 눌러 주세요')
    setBusy(true)
    setError(null)
    try {
      localStorage.setItem(NICK_KEY, name.trim())
      const c = await fn()
      navigate(`/trpg/${scenarioId}/${c}`)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const openScreen = async () => {
    if (code.length !== 4) return setError('공용 화면으로 볼 방 코드를 입력해 주세요')
    try {
      await peekTrpgRoom(code)
      navigate(`/trpg/${scenarioId}/${code}?screen=1`)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="page trpg-page">
      <Masthead showBack />
      {isAdmin && !S.published && <div className="card" style={{ fontSize: 12 }}>관리자 미리보기: 아직 학생에게 공개되지 않은 시나리오입니다.</div>}
      <div className="kicker">TRPG · 탁상 역할극</div>
      <h1 className="page-title">{S.meta.title}</h1>
      <div className="page-title-rule" />
      <TrpgMedia S={S} id={S.titleMedia ?? 'M-00'} big />
      <div className="card col">
        <p style={{ margin: 0, lineHeight: 1.8 }}>{S.meta.subtitle}</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="stat-chip">{S.meta.estimatedMinutes}분</span>
          <span className="stat-chip">{S.meta.supportedPlayerCounts.join('·')}인{Math.max(...S.meta.supportedPlayerCounts) > 2 ? ' 모둠' : ''}</span>
          {S.difficulty && <span className="stat-chip">난이도 {S.difficulty}</span>}
          {S.meta.audience && <span className="stat-chip">{S.meta.audience}</span>}
        </div>
        {S.contentNote && <div className="trpg-content-note"><b>시작하기 전에</b><br />{S.contentNote}</div>}
        {S.introNote && <p className="dim" style={{ fontSize: 12.5, margin: 0, lineHeight: 1.7 }}>{S.introNote}</p>}
        <strong style={{ fontSize: 13, marginTop: 6 }}>이렇게 놉니다</strong>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>{S.rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
        <p className="dim" style={{ fontSize: 12, margin: 0, lineHeight: 1.7 }}>
          {S.howTo ?? "각자 캐릭터를 하나 맡아 대본을 돌아가며 읽고, 결정과 주사위로 이야기를 함께 만듭니다. 모둠 한가운데에 태블릿·노트북으로 '공용 화면'을 띄우면 더 좋아요."}
          {S.aiEnabled !== false && ' 마지막에는 내가 쓴 글과 고른 길에 맞춰 나만의 에필로그가 자동으로 만들어집니다.'}
        </p>
      </div>

      {isAdmin && (
        <div className="card col trpg-testbar" style={{ gap: 8 }}>
          <strong style={{ fontSize: 14 }}>선생님 테스트 플레이 (관리자만 보임)</strong>
          <p className="dim" style={{ fontSize: 12, margin: 0, lineHeight: 1.7 }}>
            가상의 모둠원으로 자리를 모두 채우고 바로 시작합니다. 화면 위 막대에서 캐릭터를 바꿔 가며 모든 사람의 화면을 볼 수 있고,
            자리마다 새 탭으로 열면 여러 명이 접속한 것처럼 실시간으로 함께 움직입니다. 성찰은 제출되지 않고, 끝나면 '테스트 끝내기'로 방을 지웁니다.
          </p>
          <div className="row" style={{ gap: 6 }}>
            {S.meta.supportedPlayerCounts.map((n) => (
              <button key={n} className="primary" disabled={busy || !uid} onClick={async () => {
                setBusy(true)
                setError(null)
                try {
                  const c = await createTestRoom({ scenarioId, S, playerCount: n, uid })
                  const first = S.characters.find((x) => (x.minPlayers ?? 0) <= n)?.id
                  navigate(`/trpg/${scenarioId}/${c}?as=${first}`)
                } catch (e) {
                  setError(e.message)
                } finally {
                  setBusy(false)
                }
              }}>{n}인 테스트 시작</button>
            ))}
          </div>
        </div>
      )}

      {!playable ? (
        <div className="card">아직 준비 중인 시나리오입니다.</div>
      ) : guestBlocked ? (
        <div className="card">이 시나리오는 학교 코드로 로그인한 학생만 플레이할 수 있어요.</div>
      ) : (
        <div className="card col">
          <label className="dim" style={{ fontSize: 12 }}>닉네임 (이름·학번·학교명은 쓰지 마세요)</label>
          <input value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="닉네임" />
          <div className="divider" style={{ margin: '8px 0' }} />
          <strong style={{ fontSize: 14 }}>방 만들기 (모둠에서 한 명)</strong>
          <div className="row">
            {S.meta.supportedPlayerCounts.map((n) => (
              <button key={n} className={`trpg-opt small ${count === n ? 'on' : ''}`} onClick={() => setCount(n)}>{n}인</button>
            ))}
          </div>
          <button className="primary" disabled={busy} style={{ alignSelf: 'flex-start' }} onClick={() => run(() => createTrpgRoom({ scenarioId, playerCount: count, name: name.trim(), uid }))}>
            {count}인 방 만들기
          </button>
          <div className="divider" style={{ margin: '8px 0' }} />
          <strong style={{ fontSize: 14 }}>방 코드로 들어가기</strong>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD" style={{ width: 110, fontFamily: 'var(--font-mono)', letterSpacing: '0.2em' }} />
            <button disabled={busy || code.length !== 4} onClick={() => run(async () => (await joinTrpgRoom({ code, name: name.trim(), uid }), code))}>들어가기</button>
            <button disabled={busy || code.length !== 4} onClick={openScreen} className="dim">공용 화면으로 열기</button>
          </div>
          {error && <p style={{ color: 'var(--blood-light)', fontSize: 12, margin: 0 }}>{error}</p>}
        </div>
      )}
      <PrivacyNotice />
    </div>
  )
}
