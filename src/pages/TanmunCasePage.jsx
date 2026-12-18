// 탐문 수사 2.0 — 현장 조사(핫스팟) · 잠금 퍼즐 · AI 심문(신뢰도·단서 제시) · 최종 보고.
// 시나리오 schemaVersion이 'tanmun-2.0'이면 TanmunPlayPage가 이 화면을 띄운다.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Masthead from '../components/Masthead.jsx'
import ResultExportButton from '../components/ResultExportButton.jsx'
import AiFeedbackView from '../components/AiFeedbackView.jsx'
import { SchoolAuthGate, ConfirmModal, KAKAO_LINK } from '../components/TanmunShared.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { interrogateTanmunSuspect, gradeTanmunDeduction, getAiFeedback } from '../firebase/functionsApi.js'
import { saveReflectionLog } from '../firebase/reflectionApi.js'
import { exportElementAsImage } from '../utils/html2canvasExport.js'
import { gradeForScore, gradeLineText, needsEpilogueChoice, pickTanmunEnding, tanmunHits } from '../utils/tanmunRun.js'
import {
  newCaseRun, saveCaseRun, getCaseRun, clearCaseRun, MAX_CASE_ATTEMPTS,
  perSuspectLimit, totalCap, hintCost, wrongPenalty, askedCount, totalAsked, currentScore,
  finishCaseRun, locationOpen, hotspotDone, normalizeCode, interrogationStats, INTENT_LABELS, blurModeOf,
} from '../utils/tanmunCaseRun.js'

const gold = 'var(--gold)'
const goldLight = 'var(--gold-light)'
const blood = 'var(--blood-light)'

// ───────── 민감 장면 블러 ─────────
// always: 블러 사본(blurSrc)이 있으면 원본 대신 그것만 내려받고, 없으면 화면에서 흐리게 한다.
// tap: 학생이 "보기"를 누르면 그 그림만 잠깐 원본으로. off: 원본 그대로.
function SensitiveImage({ src, blurSrc, sensitive, mode, alt, style, children }) {
  const [shown, setShown] = useState(false)
  const blurred = sensitive && mode !== 'off' && !(mode === 'tap' && shown)
  const useCopy = blurred && blurSrc
  const imgSrc = useCopy ? blurSrc : src
  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 'var(--radius)', ...style }}>
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={alt ?? ''}
          draggable={false}
          style={{ width: '100%', display: 'block', filter: blurred && !useCopy ? 'blur(14px) brightness(.85)' : 'none', transform: blurred && !useCopy ? 'scale(1.06)' : 'none' }}
        />
      ) : (
        <div style={{ aspectRatio: '16 / 9', background: 'linear-gradient(135deg, #1b1b1f, #26262c)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-dim)', fontSize: 12 }}>
          그림 준비 중
        </div>
      )}
      {children}
      {blurred && (
        <div style={{ position: 'absolute', left: 8, bottom: 8, display: 'flex', gap: 6, alignItems: 'center', pointerEvents: 'auto' }}>
          <span className="pill pill-solid" style={{ fontSize: 10 }}>민감한 장면 · 블러 처리됨</span>
          {mode === 'tap' && (
            <button style={{ fontSize: 10, padding: '2px 8px' }} onClick={(e) => { e.stopPropagation(); setShown(true) }}>보기</button>
          )}
        </div>
      )}
      {sensitive && mode === 'tap' && shown && (
        <button style={{ position: 'absolute', left: 8, bottom: 8, fontSize: 10, padding: '2px 8px' }} onClick={(e) => { e.stopPropagation(); setShown(false) }}>
          다시 흐리게
        </button>
      )}
    </div>
  )
}

function Bubble({ side, children, tone }) {
  const mine = side === 'me'
  return (
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      <div
        style={{
          maxWidth: '82%', padding: '9px 13px', borderRadius: 14, fontSize: 13, lineHeight: 1.65, whiteSpace: 'pre-wrap',
          background: mine ? '#2b4f73' : tone === 'reveal' ? 'rgba(201,162,39,.16)' : '#1f2933',
          border: tone === 'reveal' ? `1px solid ${gold}` : tone === 'refuse' ? `1px solid ${blood}` : '1px solid transparent',
          color: 'var(--ink)',
        }}
      >
        {children}
      </div>
    </div>
  )
}

function TrustBar({ value }) {
  const color = value < 30 ? '#e05d5d' : value < 70 ? '#d9b23d' : '#4caf7d'
  return (
    <div title={`신뢰도 ${value}`} style={{ height: 6, background: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden' }}>
      <div style={{ width: `${value}%`, height: '100%', background: color, transition: 'width .4s' }} />
    </div>
  )
}

function Portrait({ url, name, size = 44 }) {
  return url ? (
    <img src={url} alt={name} style={{ width: size, height: size, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--line)', flexShrink: 0 }} />
  ) : (
    <div style={{ width: size, height: size, borderRadius: 8, background: '#2a2a31', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: goldLight, flexShrink: 0 }}>
      {name?.[0]}
    </div>
  )
}

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: wide ? 720 : undefined, maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="modal-title" style={{ margin: 0 }}>{title}</div>
          <button onClick={onClose} style={{ fontSize: 12, padding: '2px 10px' }}>닫기</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ───────── 현장 조사 ─────────
function SceneView({ scenario, run, onHotspot, blurMode }) {
  const locations = scenario.locations ?? []
  const [locId, setLocId] = useState(locations[0]?.id)
  const loc = locations.find((l) => l.id === locId) ?? locations[0]
  if (!loc) return <p className="dim">조사할 장소가 없습니다.</p>
  const open = locationOpen(loc, run.found)
  const media = scenario.mediaUrls ?? {}
  const done = loc.hotspots.filter((h) => hotspotDone(h, run)).length
  const hasImage = !!media[loc.image]

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {locations.map((l) => {
          const lOpen = locationOpen(l, run.found)
          const lDone = l.hotspots.filter((h) => hotspotDone(h, run)).length
          return (
            <button key={l.id} className={`tab-button ${l.id === loc.id ? 'active' : ''}`} onClick={() => setLocId(l.id)} style={{ fontSize: 12 }}>
              {lOpen ? '' : '🔒 '}{l.name} {lOpen && <span className="dim">· {lDone}/{l.hotspots.length}</span>}
            </button>
          )
        })}
      </div>

      {!open ? (
        <div className="card col" style={{ borderColor: blood }}>
          <strong style={{ fontSize: 14 }}>🔒 아직 조사할 수 없는 곳입니다</strong>
          <p className="dim" style={{ margin: 0, fontSize: 12 }}>{loc.unlock?.hint ?? '다른 곳에서 단서를 더 모아 보세요.'}</p>
        </div>
      ) : (
        <>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="dim" style={{ fontSize: 12 }}>{loc.description}</span>
            <span className="pill pill-solid">조사 {done}/{loc.hotspots.length}</span>
          </div>
          <SensitiveImage src={media[loc.image]} blurSrc={media[loc.imageBlur]} sensitive={loc.sensitive} mode={blurMode} alt={loc.name}>
            {loc.hotspots.map((h) => {
              const isDone = hotspotDone(h, run)
              return (
                <button
                  key={h.id}
                  title={h.label}
                  onClick={() => onHotspot(h)}
                  style={{
                    position: 'absolute', left: `${h.rect.x * 100}%`, top: `${h.rect.y * 100}%`, width: `${h.rect.w * 100}%`, height: `${h.rect.h * 100}%`,
                    background: 'transparent', border: hasImage ? '1px solid transparent' : `1px dashed ${gold}`, borderRadius: 6, padding: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = goldLight }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = hasImage ? 'transparent' : gold }}
                >
                  {hasImage ? (
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: isDone ? '#4caf7d' : '#f39c12', boxShadow: '0 0 8px rgba(243,156,18,.9)' }} />
                  ) : (
                    <span style={{ fontSize: 11, color: isDone ? '#4caf7d' : goldLight, background: 'rgba(0,0,0,.55)', padding: '2px 6px', borderRadius: 4 }}>
                      {isDone ? '✓ ' : ''}{h.label}
                    </span>
                  )}
                </button>
              )
            })}
          </SensitiveImage>
          <p className="dim" style={{ margin: 0, fontSize: 11 }}>
            그림 속 {hasImage ? '주황 점' : '표시된 곳'}을 눌러 조사하세요. 찾은 단서는 수사 일지에 쌓이고, 심문할 때 내밀 수 있습니다.
          </p>
        </>
      )}
    </div>
  )
}

function ClueBody({ clue, scenario, blurMode, showHint }) {
  const media = scenario.mediaUrls ?? {}
  const [hintOpen, setHintOpen] = useState(false)
  return (
    <div className="col" style={{ gap: 8 }}>
      {clue.image && media[clue.image] && (
        <SensitiveImage src={media[clue.image]} blurSrc={media[clue.image.replace(/(\.\w+)$/, '_blur$1')]} sensitive={clue.sensitive} mode={blurMode} alt={clue.title} />
      )}
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>{clue.content}</p>
      {showHint && clue.hint && (
        hintOpen ? (
          <p className="dim" style={{ margin: 0, fontSize: 12, borderLeft: `2px solid ${gold}`, paddingLeft: 8 }}>💡 {clue.hint}</p>
        ) : (
          <button onClick={() => setHintOpen(true)} style={{ alignSelf: 'flex-start', fontSize: 11, padding: '2px 8px' }}>막히면 — 이 단서의 힌트 보기</button>
        )
      )}
    </div>
  )
}

function PuzzleView({ puzzle, scenario, run, onSolve, onHint }) {
  const [value, setValue] = useState('')
  const [msg, setMsg] = useState(null)
  const solved = run.solvedPuzzles.includes(puzzle.id)
  const hinted = run.puzzleHints.includes(puzzle.id)
  const clueById = Object.fromEntries((scenario.clues ?? []).map((c) => [c.id, c]))
  const missing = (puzzle.needs ?? []).filter((id) => !run.found.includes(id))

  const submit = (answer) => {
    const ok = puzzle.type === 'choice' ? answer === puzzle.answer : normalizeCode(answer) === normalizeCode(puzzle.answer)
    if (ok) onSolve(puzzle)
    else setMsg('맞지 않습니다. 단서를 다시 살펴보세요.')
  }

  if (solved) {
    return (
      <div className="col" style={{ gap: 8 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, color: '#4caf7d' }}>✓ 풀었습니다. {puzzle.successText}</p>
        <p className="dim" style={{ margin: 0, fontSize: 12 }}>얻은 단서: {(puzzle.rewards ?? []).map((id) => clueById[id]?.title).join(', ')}</p>
      </div>
    )
  }
  return (
    <div className="col" style={{ gap: 10 }}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>{puzzle.prompt}</p>
      {missing.length > 0 && (
        <p className="dim" style={{ margin: 0, fontSize: 12 }}>아직 풀 단서가 부족할 수 있어요. (관련 단서 {puzzle.needs.length - missing.length}/{puzzle.needs.length}개 발견)</p>
      )}
      {puzzle.type === 'choice' ? (
        <div className="col" style={{ gap: 6 }}>
          {(puzzle.options ?? []).map((o) => (
            <button key={o.id} onClick={() => submit(o.id)} style={{ textAlign: 'left' }}>{o.label}</button>
          ))}
        </div>
      ) : (
        <div className="row">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="답 입력" style={{ flex: 1, letterSpacing: '.2em' }}
            onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') submit(value) }} />
          <button className="primary" onClick={() => submit(value)} disabled={!value.trim()}>열기</button>
        </div>
      )}
      {msg && <p style={{ margin: 0, fontSize: 12, color: blood }}>{msg}</p>}
      {puzzle.hint && (hinted ? (
        <p className="dim" style={{ margin: 0, fontSize: 12, borderLeft: `2px solid ${gold}`, paddingLeft: 8 }}>💡 {puzzle.hint}</p>
      ) : (
        <button onClick={() => onHint(puzzle)} style={{ alignSelf: 'flex-start', fontSize: 11, padding: '2px 8px' }}>힌트 보기 (+{hintCost(scenario)}문)</button>
      ))}
    </div>
  )
}

// ───────── 심문 ─────────
function InterrogationView({ scenario, run, setRun, blurMode }) {
  const suspects = scenario.suspects ?? []
  const [sid, setSid] = useState(suspects[0]?.id)
  const [question, setQuestion] = useState('')
  const [clueId, setClueId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const endRef = useRef(null)
  const suspect = suspects.find((s) => s.id === sid) ?? suspects[0]
  const st = run.suspects[suspect?.id]
  const media = scenario.mediaUrls ?? {}
  const clueById = Object.fromEntries((scenario.clues ?? []).map((c) => [c.id, c]))
  const limit = perSuspectLimit(scenario, suspect)
  const used = askedCount(run, suspect?.id)
  const capReached = totalAsked(run) >= totalCap(scenario)
  const locked = used >= limit || capReached

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [st?.chat?.length, sid])

  if (!suspect) return <p className="dim">심문할 인물이 없습니다.</p>

  const ask = async () => {
    const q = question.trim()
    if (!q || busy || locked) return
    setBusy(true)
    setError(null)
    try {
      const res = await interrogateTanmunSuspect({
        scenarioId: scenario.scenarioId,
        suspectId: suspect.id,
        question: q,
        presentedClueId: clueId || null,
        state: { trust: st.trust, presented: st.presented, revealed: st.revealed, brokenLies: st.brokenLies },
        history: st.chat.slice(-6).map((c) => ({ q: c.q, a: c.a })),
      })
      setQuestion('')
      setClueId('')
      setRun((prev) => {
        const cur = prev.suspects[suspect.id]
        const entry = {
          q, clueId: clueId || null, a: res.reply, intent: res.intent, trustDelta: res.trustDelta, refused: res.refused,
          revealedSecretId: res.revealedSecretId, revealedSecretText: res.revealedSecretText, brokenLieId: res.brokenLieId,
        }
        return {
          ...prev,
          suspects: {
            ...prev.suspects,
            [suspect.id]: {
              ...cur,
              trust: res.trust,
              presented: clueId && !cur.presented.includes(clueId) ? [...cur.presented, clueId] : cur.presented,
              revealed: res.revealedSecretId ? [...cur.revealed, res.revealedSecretId] : cur.revealed,
              brokenLies: res.brokenLieId ? [...cur.brokenLies, res.brokenLieId] : cur.brokenLies,
              chat: [...cur.chat, entry],
            },
          },
        }
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const lieById = Object.fromEntries((suspect.lies ?? []).map((l) => [l.id, l]))

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        {suspects.map((s) => {
          const sst = run.suspects[s.id]
          return (
            <button key={s.id} onClick={() => setSid(s.id)}
              style={{ minWidth: 150, textAlign: 'left', padding: 8, display: 'flex', gap: 8, alignItems: 'center', borderColor: s.id === suspect.id ? gold : undefined, background: s.id === suspect.id ? 'rgba(201,162,39,.08)' : undefined }}>
              <Portrait url={media[s.portrait]} name={s.name} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{s.name}</div>
                <div className="dim" style={{ fontSize: 10.5 }}>{s.role}</div>
                <TrustBar value={sst.trust} />
                <div className="dim" style={{ fontSize: 10 }}>질문 {askedCount(run, s.id)}/{perSuspectLimit(scenario, s)}</div>
              </div>
            </button>
          )
        })}
      </div>

      <div className="card col" style={{ gap: 10, marginBottom: 0 }}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <Portrait url={media[suspect.portrait]} name={suspect.name} size={56} />
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: 15 }}>{suspect.name}</strong> <span className="dim" style={{ fontSize: 12 }}>({suspect.age}, {suspect.role})</span>
            <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 4 }}>
              <span className="dim" style={{ fontSize: 11 }}>신뢰도</span>
              <div style={{ flex: 1 }}><TrustBar value={st.trust} /></div>
              <span style={{ fontSize: 11 }}>{st.trust}</span>
            </div>
          </div>
        </div>

        <div className="col" style={{ gap: 8, maxHeight: 380, overflowY: 'auto', paddingRight: 4 }}>
          <Bubble side="them">{suspect.publicStatement}</Bubble>
          {st.chat.map((c, i) => (
            <div key={i} className="col" style={{ gap: 6 }}>
              <Bubble side="me">
                {c.clueId && <span style={{ display: 'block', fontSize: 11, color: goldLight }}>📎 {clueById[c.clueId]?.title} 제시</span>}
                {c.q}
              </Bubble>
              <Bubble side="them" tone={c.refused ? 'refuse' : c.revealedSecretId ? 'reveal' : undefined}>{c.a}</Bubble>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="dim" style={{ fontSize: 10.5 }}>{INTENT_LABELS[c.intent] ?? c.intent}</span>
                {c.trustDelta !== 0 && (
                  <span style={{ fontSize: 10.5, color: c.trustDelta > 0 ? '#4caf7d' : '#e05d5d' }}>신뢰도 {c.trustDelta > 0 ? '▲' : '▼'}{Math.abs(c.trustDelta)}</span>
                )}
                {c.brokenLieId && <span className="pill" style={{ fontSize: 10.5, color: blood, borderColor: blood }}>모순 발견: 「{lieById[c.brokenLieId]?.claim}」</span>}
                {c.revealedSecretId && <span className="pill pill-solid" style={{ fontSize: 10.5 }}>새 진술 — 수사 일지에 기록됨</span>}
                {c.refused && <span className="pill" style={{ fontSize: 10.5, color: blood, borderColor: blood }}>대답 거부</span>}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {locked ? (
          <p style={{ margin: 0, fontSize: 12, color: blood }}>
            {capReached ? `전체 질문 ${totalCap(scenario)}개를 모두 썼습니다. 이제 최종 보고만 남았습니다.` : `${suspect.name}에게 할 수 있는 질문 ${limit}개를 모두 썼습니다.`}
          </p>
        ) : (
          <div className="col" style={{ gap: 6 }}>
            <select value={clueId} onChange={(e) => setClueId(e.target.value)} style={{ fontSize: 12 }}>
              <option value="">단서 제시 안 함</option>
              {run.found.map((id) => (
                <option key={id} value={id}>📎 {clueById[id]?.title}{st.presented.includes(id) ? ' (이미 보여 줌)' : ''}</option>
              ))}
            </select>
            <div className="row">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`${suspect.name}에게 질문하기 (남은 질문 ${limit - used}개)`}
                disabled={busy}
                maxLength={300}
                style={{ flex: 1 }}
                onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') ask() }}
              />
              <button className="primary" onClick={ask} disabled={busy || !question.trim()}>{busy ? '대답 기다리는 중...' : '묻기'}</button>
            </div>
          </div>
        )}
        {error && <p style={{ margin: 0, fontSize: 12, color: blood }}>{error}</p>}
      </div>
      <p className="dim" style={{ margin: 0, fontSize: 11, lineHeight: 1.6 }}>
        존중하며 묻거나 맞는 단서를 근거로 들면 신뢰도가 오르고, 근거 없이 몰아붙이거나 위협하면 떨어집니다. 숨긴 사실은 신뢰도와 내민 단서에 따라 열립니다.
      </p>
    </div>
  )
}

// ───────── 수사 일지 ─────────
function NotebookView({ scenario, run, blurMode }) {
  const [openId, setOpenId] = useState(null)
  const clueById = Object.fromEntries((scenario.clues ?? []).map((c) => [c.id, c]))
  const statements = (scenario.suspects ?? []).map((s) => {
    const st = run.suspects[s.id]
    return {
      s,
      secrets: (s.secrets ?? []).filter((x) => st.revealed.includes(x.id)),
      lies: (s.lies ?? []).filter((l) => st.brokenLies.includes(l.id)),
    }
  })
  return (
    <div className="col" style={{ gap: 14 }}>
      <div>
        <div className="kicker">찾은 단서 {run.found.length}/{scenario.clues?.length ?? 0}</div>
        {run.found.length === 0 && <p className="dim" style={{ fontSize: 12 }}>아직 찾은 단서가 없습니다. 현장을 조사해 보세요.</p>}
        <div className="col" style={{ gap: 6 }}>
          {run.found.map((id) => {
            const c = clueById[id]
            if (!c) return null
            const open = openId === id
            return (
              <div key={id} className="card" style={{ marginBottom: 0, borderLeft: `2px solid ${gold}`, padding: '10px 12px' }}>
                <button onClick={() => setOpenId(open ? null : id)} style={{ border: 'none', background: 'none', padding: 0, width: '100%', textAlign: 'left', fontSize: 13, fontWeight: 700 }}>
                  {c.title} <span className="dim" style={{ fontWeight: 400 }}>{open ? '▲' : '▼'}</span>
                </button>
                {open && <div style={{ marginTop: 8 }}><ClueBody clue={c} scenario={scenario} blurMode={blurMode} showHint /></div>}
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="kicker">새로 밝혀진 진술 · 모순</div>
        {statements.every((x) => !x.secrets.length && !x.lies.length) && <p className="dim" style={{ fontSize: 12 }}>아직 없습니다. 심문으로 숨긴 사실을 끌어내 보세요.</p>}
        {statements.filter((x) => x.secrets.length || x.lies.length).map(({ s, secrets, lies }) => (
          <div key={s.id} className="card col" style={{ marginBottom: 6, gap: 6 }}>
            <strong style={{ fontSize: 13 }}>{s.name} <span className="dim" style={{ fontWeight: 400 }}>· {s.role}</span></strong>
            {lies.map((l) => <p key={l.id} style={{ margin: 0, fontSize: 12, color: blood }}>✗ 거짓으로 드러남: 「{l.claim}」</p>)}
            {secrets.map((x) => <p key={x.id} style={{ margin: 0, fontSize: 12, lineHeight: 1.7 }}>• {x.text}</p>)}
          </div>
        ))}
      </div>
    </div>
  )
}

// ───────── 메인 ─────────
export default function TanmunCaseInner({ scenario }) {
  const scenarioId = scenario.scenarioId
  const navigate = useNavigate()
  const { uid, tier, isAdmin, studentIdentity } = useAuth()
  const blurMode = blurModeOf(scenario)
  const [run, setRunState] = useState(() => getCaseRun(scenarioId))
  const [nickname, setNickname] = useState('')
  const [tab, setTab] = useState('scene')
  const [modal, setModal] = useState(null) // { kind:'clue', clue } | { kind:'puzzle', puzzle }
  const [deduction, setDeduction] = useState('')
  const [gradeBusy, setGradeBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [rulesOpen, setRulesOpen] = useState(false)

  const exportRef = useRef(null)
  const [answers, setAnswers] = useState({})
  const [aiFeedback, setAiFeedback] = useState(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState(null)
  const [autoExportPending, setAutoExportPending] = useState(false)

  const clueById = useMemo(() => Object.fromEntries((scenario.clues ?? []).map((c) => [c.id, c])), [scenario])
  const puzzleById = useMemo(() => Object.fromEntries((scenario.puzzles ?? []).map((p) => [p.id, p])), [scenario])
  const slotCount = scenario.slots?.length ?? 4
  const authorized = scenario.guestAllowed === true || tier === 'homeSchoolStudent' || isAdmin

  const setRun = (updater) => {
    setRunState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (next) saveCaseRun(scenarioId, next)
      return next
    })
  }

  useEffect(() => {
    if (autoExportPending && exportRef.current) {
      exportElementAsImage(exportRef.current, `${scenarioId}-case-record.jpg`)
      setAutoExportPending(false)
    }
  }, [autoExportPending, scenarioId])

  const addFound = (prev, ids) => {
    const add = ids.filter((id) => !prev.found.includes(id))
    return add.length ? { ...prev, found: [...prev.found, ...add] } : prev
  }

  const handleHotspot = (h) => {
    if (h.puzzleId) {
      const p = puzzleById[h.puzzleId]
      if (p) setModal({ kind: 'puzzle', puzzle: p })
      return
    }
    const clue = clueById[h.clueId]
    setRun((prev) => {
      let next = prev.visited.includes(h.id) ? prev : { ...prev, visited: [...prev.visited, h.id] }
      if (clue) next = addFound(next, [clue.id])
      return next
    })
    if (clue) setModal({ kind: 'clue', clue })
  }

  const handleSolve = (puzzle) => {
    setRun((prev) => addFound({ ...prev, solvedPuzzles: [...prev.solvedPuzzles, puzzle.id] }, puzzle.rewards ?? []))
  }
  const handleHint = (puzzle) => {
    setConfirmRequest({
      message: `+${hintCost(scenario)}문을 쓰고 힌트를 볼까요?`,
      action: () => setRun((prev) => (prev.puzzleHints.includes(puzzle.id) ? prev : { ...prev, puzzleHints: [...prev.puzzleHints, puzzle.id] })),
    })
  }

  const handleSubmitDeduction = async () => {
    const text = deduction.trim()
    if (!text || gradeBusy) return
    setGradeBusy(true)
    setError(null)
    try {
      const { slotHits, bonusHit } = await gradeTanmunDeduction(scenarioId, text)
      const hits = slotHits.filter(Boolean).length
      const isLast = run.attempts.length + 1 >= MAX_CASE_ATTEMPTS
      if (hits === slotCount) {
        setRun((prev) => finishCaseRun(scenario, { ...prev, bestSlotHits: slotCount }, { solved: true, bonusHit }))
      } else {
        setRun((prev) => {
          const next = { ...prev, attempts: [...prev.attempts, { text, slotHits, bonusHit }], bestSlotHits: Math.max(prev.bestSlotHits, hits) }
          return isLast ? finishCaseRun(scenario, next, { solved: false, bonusHit: false }) : next
        })
        if (!isLast) setError(`아직 진상에 이르지 못했습니다 (${hits}/${slotCount}개 요소 적중, +${wrongPenalty(scenario)}문). 남은 제출 기회 ${MAX_CASE_ATTEMPTS - run.attempts.length - 1}회.`)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setGradeBusy(false)
    }
  }

  const handleGiveUp = () => setConfirmRequest({
    message: '수사를 포기할까요? 미해결 종료로 처리되고 진상이 공개됩니다.',
    action: () => setRun((prev) => finishCaseRun(scenario, prev, { solved: false, bonusHit: false })),
  })
  const handleRestart = () => setConfirmRequest({
    message: '처음부터 다시 시작할까요? 지금까지의 조사와 심문 기록이 사라집니다.',
    action: () => { clearCaseRun(scenarioId); setRunState(null); setAnswers({}); setAiFeedback(null); setTab('scene') },
  })

  // ---------- 인트로 ----------
  if (!run) {
    const chat = scenario.briefing?.chat ?? []
    return (
      <div className="page">
        <Masthead showBack />
        <div className="kicker">탐문 수사 · 현장 조사와 심문</div>
        <h1 className="page-title">{scenario.meta.title}</h1>
        <p className="dim" style={{ marginBottom: 14 }}>{scenario.meta.subtitle}</p>
        <div className="page-title-rule" />

        {scenario.contentWarning && (
          <div className="card" style={{ borderColor: blood, fontSize: 13, lineHeight: 1.7 }}>⚠ {scenario.contentWarning}</div>
        )}

        {chat.length > 0 && (
          <div className="card col" style={{ gap: 8, background: '#0e141b' }}>
            <div className="kicker" style={{ marginBottom: 2 }}>수사본부 · 보안 채널</div>
            {chat.map((m, i) => <Bubble key={i} side={m.from === 'me' ? 'me' : 'them'}>{m.text}</Bubble>)}
          </div>
        )}

        <div className="card col" style={{ borderTop: `2px solid ${gold}` }}>
          <div className="kicker" style={{ marginBottom: 2 }}>사건 개요</div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.85 }}>{scenario.publicInfo}</p>
          {(scenario.briefing?.files ?? []).map((f, i) => (
            <div key={i}>
              <strong style={{ fontSize: 13 }}>{f.title}</strong>
              <p className="dim" style={{ margin: '4px 0 0', fontSize: 12, lineHeight: 1.7 }}>{f.content}</p>
            </div>
          ))}
        </div>

        <div className="card col">
          <strong style={{ fontSize: 14 }}>수사 규칙</strong>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
            <li><strong>현장 조사</strong> — 장소 그림을 눌러 단서를 찾습니다. 어떤 장소는 단서를 찾아야 열립니다.</li>
            <li><strong>퍼즐</strong> — 잠긴 곳은 단서를 이어 풀어요. 퍼즐 힌트는 +{hintCost(scenario)}문, 단서 힌트는 무료입니다.</li>
            <li><strong>심문</strong> — 관계자 {scenario.suspects?.length ?? 0}명에게 각각 {scenario.questionLimitPerSuspect ?? 8}개, 모두 합쳐 {totalCap(scenario)}개까지 질문할 수 있어요. 질문 1개 = +1문.</li>
            <li>찾은 단서를 <strong>내밀며</strong> 물으면 거짓말이 깨지거나 숨긴 사실이 나옵니다. 존중하면 신뢰도가 오르고, 위협하면 입을 닫습니다.</li>
            <li><strong>최종 보고</strong>는 {MAX_CASE_ATTEMPTS}번까지 낼 수 있어요. 빗나가면 +{wrongPenalty(scenario)}문.</li>
          </ul>
          <p className="dim" style={{ fontSize: 12, margin: 0 }}>등급: {gradeLineText(scenario)}</p>
        </div>

        {authorized ? (
          <div className="card col">
            <label className="dim" style={{ fontSize: 12 }}>닉네임 (선택)</label>
            <input placeholder="결과 기록에 표시할 이름" value={nickname} onChange={(e) => setNickname(e.target.value)} />
            <button className="primary" onClick={() => setRun(newCaseRun(scenario, nickname.trim()))} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
              수사 시작하기 →
            </button>
          </div>
        ) : (
          <SchoolAuthGate />
        )}
        <p className="dim" style={{ fontSize: 12, marginTop: 12 }}>
          게임 사용 문의: <a href={KAKAO_LINK} target="_blank" rel="noopener noreferrer">카카오톡 오픈채팅 →</a>
        </p>
      </div>
    )
  }

  // ---------- 에필로그 선택 ----------
  if (run.step === 'ended' && needsEpilogueChoice(scenario, { ...run, log: run.attempts.map((a) => ({ ...a, type: 'attempt' })) })) {
    const ep = scenario.epilogue
    return (
      <div className="page">
        <Masthead />
        <div className="card col" style={{ borderTop: `2px solid ${gold}`, padding: '24px 20px' }}>
          <div className="kicker">{ep.kicker ?? '에필로그'}</div>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.9, whiteSpace: 'pre-line' }}>{ep.prompt}</p>
          <div className="col" style={{ gap: 8, marginTop: 6 }}>
            {(ep.options ?? []).map((o) => (
              <button key={o.id} className="primary" style={{ textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.6 }} onClick={() => setRun((prev) => ({ ...prev, epilogueChoice: o.id }))}>
                {o.label}
              </button>
            ))}
          </div>
          {ep.note && <p className="dim" style={{ margin: 0, fontSize: 12 }}>{ep.note}</p>}
        </div>
      </div>
    )
  }

  // ---------- 결과 ----------
  if (run.step === 'ended') {
    const runForEnding = { ...run, log: run.attempts.map((a) => ({ ...a, type: 'attempt' })) }
    const gradeInfo = gradeForScore(run.finalScore, scenario)
    const ending = pickTanmunEnding(scenario, runForEnding)
    const epilogueOption = scenario.epilogue?.options?.find((o) => o.id === run.epilogueChoice) ?? null
    const stats = interrogationStats(run)
    const totalQ = totalAsked(run)
    const respectful = stats.counts.empathy + stats.counts.evidence
    const hostile = stats.counts.accuse + stats.counts.threat
    const endingTitle = `${gradeInfo.grade}등급 · ${gradeInfo.title} (${run.finalScore}문)`

    const handleReflectionSubmit = async () => {
      if (tier !== 'homeSchoolStudent') return
      if (!studentIdentity) return setAiError('학교 인증 정보가 만료됐어요 — 새로고침 후 학교 코드를 다시 인증해주세요')
      setAiBusy(true)
      setAiError(null)
      let reflectionLogId
      try {
        reflectionLogId = await saveReflectionLog({
          uid, studentName: studentIdentity.name, studentId: studentIdentity.studentId, scenarioId, roomCode: null,
          characterId: 'tanmun_detective', reflectionPrompts: scenario.reflectionPrompts, answers,
          resultSummary: {
            endingId: gradeInfo.grade, endingTitle, accusedLabel: null,
            moralChoiceLabel: `${run.solved ? '사건 해결' : '미해결 종료'}${ending ? ` · 결말 〈${ending.title}〉` : ''}${epilogueOption ? ` · ${epilogueOption.label}` : ''} · 심문 ${totalQ}회(존중·근거 ${respectful}, 추궁·위협 ${hostile})`,
          },
        })
      } catch (e) {
        setAiError(e.message)
        setAiBusy(false)
        return
      }
      try {
        const { feedback } = await getAiFeedback({
          reflectionLogId,
          nickname: run.playerName?.trim() || studentIdentity.name,
          scenarioTitle: `${scenario.meta.title} (탐문 수사)`,
          endingTitle,
          endingMessage: `${run.solved ? '플레이어가 진상에 도달했다.' : '플레이어가 진상에 도달하지 못한 채 수사를 마쳤다.'} 심문 ${totalQ}회 중 공감·근거 질문 ${respectful}회, 추궁·위협 ${hostile}회.${epilogueOption ? ` 에필로그에서 '${epilogueOption.label}'를 골랐다.` : ''}${ending ? ` 결말: 〈${ending.title}〉 ${ending.text}` : ''}`,
          qaPairs: (scenario.reflectionPrompts ?? []).map((q, i) => ({ question: q, answer: answers[i] ?? '' })),
        })
        setAiFeedback(feedback)
      } catch (e) {
        setAiError(e.message)
      } finally {
        setAiBusy(false)
        setAutoExportPending(true)
      }
    }

    return (
      <div className="page">
        <Masthead />
        <div className="card" style={{ borderTop: `2px solid ${gold}`, position: 'relative', padding: '26px 20px' }}>
          <span className="stamp" style={{ position: 'absolute', top: 20, right: 20 }}>CASE CLOSED</span>
          <div style={{ fontSize: 11, letterSpacing: '.1em', color: goldLight, marginBottom: 10 }}>
            수사 종결 · {scenario.meta.title}{run.playerName?.trim() && ` · ${run.playerName.trim()} 조사관`}
          </div>
          <h1 style={{ fontWeight: 800, fontSize: 40, margin: '0 0 4px', color: goldLight }}>{gradeInfo.grade}</h1>
          <p style={{ fontWeight: 800, fontSize: 18, margin: '0 0 10px' }}>「{gradeInfo.title}」</p>
          <p style={{ fontSize: 14, lineHeight: 1.8, color: 'var(--ink-dim)', margin: 0 }}>
            총 <strong style={{ color: 'var(--ink)' }}>{run.finalScore}문</strong>
            {run.solved ? ' — 진상에 도달했습니다.' : ' — 진상에 도달하지 못한 채 수사가 끝났습니다.'}
            {run.solved && run.bonusHit && ' (결정적 근거 보너스 -1문)'}
          </p>
        </div>

        {ending && (
          <div className="card col" style={{ borderLeft: `3px solid ${gold}`, padding: 20 }}>
            <div className="kicker">결말{ending.code ? ` ${ending.code}` : ''}</div>
            <h2 style={{ fontWeight: 800, fontSize: 21, margin: 0 }}>〈{ending.title}〉</h2>
            {epilogueOption && <p className="dim" style={{ margin: 0, fontSize: 12 }}>당신의 선택: {epilogueOption.label} · 핵심 요소 {tanmunHits(scenario, runForEnding)}/{slotCount}개 적중</p>}
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.9, whiteSpace: 'pre-line' }}>{ending.text}</p>
          </div>
        )}

        <h2 className="page-title" style={{ fontSize: 19 }}>사건의 진상</h2>
        <div className="card"><p style={{ margin: 0, fontSize: 14, lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{scenario.truth}</p></div>

        <h2 className="page-title" style={{ fontSize: 19 }}>진상의 열쇠 — 핵심 요소 {slotCount}가지</h2>
        <div className="col" style={{ marginBottom: 18 }}>
          {(scenario.slots ?? []).map((slot, i) => (
            <div key={i} className="card" style={{ marginBottom: 0, borderColor: gold }}>
              <strong style={{ fontSize: 13 }}>{slot.name}</strong>
              <p className="dim" style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.6 }}>{slot.criteria}</p>
            </div>
          ))}
        </div>

        <h2 className="page-title" style={{ fontSize: 19 }}>나의 심문 태도</h2>
        <div className="card col" style={{ gap: 8 }}>
          <p style={{ margin: 0, fontSize: 13 }}>
            질문 {totalQ}개 · 숨긴 사실 {stats.revealed}개를 끌어냄 · 거짓말 {stats.contradictions}개를 깸
          </p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(stats.counts).filter(([, n]) => n > 0).map(([k, n]) => (
              <span key={k} className="pill" style={{ fontSize: 11 }}>{INTENT_LABELS[k]} {n}</span>
            ))}
          </div>
          {(scenario.suspects ?? []).map((s) => {
            const st = run.suspects[s.id]
            return (
              <p key={s.id} className="dim" style={{ margin: 0, fontSize: 12 }}>
                {s.name}: 신뢰도 {s.trustStart ?? 50} → {st.trust} · 숨긴 사실 {st.revealed.length}/{s.secrets?.length ?? 0}개
              </p>
            )
          })}
        </div>

        {scenario.helpNotice && <div className="card" style={{ fontSize: 13, lineHeight: 1.7, borderColor: goldLight }}>{scenario.helpNotice}</div>}

        <hr className="divider" />
        <h2 className="page-title" style={{ fontSize: 19 }}>성찰 기록</h2>
        <div className="col" style={{ marginBottom: 18 }}>
          {(scenario.reflectionPrompts ?? []).map((q, i) => (
            <div key={i} className="col" style={{ gap: 5 }}>
              <label className="dim" style={{ fontSize: 12 }}>{q}</label>
              <textarea rows={2} value={answers[i] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))} />
            </div>
          ))}
        </div>
        {tier === 'homeSchoolStudent' ? (
          <button className="primary" onClick={handleReflectionSubmit} disabled={aiBusy} style={{ width: '100%', textAlign: 'left', marginBottom: 18 }}>
            {aiBusy ? 'AI 피드백 생성 중...' : '성찰 기록 제출하기 (결과 이미지도 자동 저장돼요)'}
          </button>
        ) : (
          <p className="dim" style={{ fontSize: 12, marginBottom: 18 }}>게스트 모드에서는 성찰 기록 제출과 AI 피드백이 제공되지 않아요. 결과는 아래 버튼으로 이미지로 저장할 수 있습니다.</p>
        )}
        {aiError && <p style={{ color: blood }}>{aiError}</p>}

        <div ref={exportRef} className="card" style={{ padding: '22px 20px' }}>
          <div className="kicker" style={{ marginBottom: 4 }}>나의 수사 기록</div>
          <h2 style={{ fontWeight: 800, fontSize: 20, margin: '0 0 4px' }}>{scenario.meta.title}</h2>
          <p className="dim" style={{ fontSize: 12, margin: '0 0 14px' }}>
            {run.playerName?.trim() ? `${run.playerName.trim()} 조사관 · ` : ''}{endingTitle} · {run.solved ? '사건 해결' : '미해결 종료'}
            {ending && ` · 결말 〈${ending.title}〉`} · 심문 {totalQ}회(존중·근거 {respectful}, 추궁·위협 {hostile})
          </p>
          <div className="col">
            {(scenario.reflectionPrompts ?? []).map((q, i) => (
              <div key={i}>
                <p className="dim" style={{ fontSize: 12, margin: '0 0 3px' }}>{q}</p>
                <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap' }}>{answers[i] || '(무응답)'}</p>
              </div>
            ))}
          </div>
          {aiFeedback && (<><hr className="divider" style={{ margin: '16px 0' }} /><AiFeedbackView feedback={aiFeedback} /></>)}
        </div>
        <div style={{ marginTop: 12, marginBottom: 18 }}>
          <ResultExportButton targetRef={exportRef} filename={`${scenarioId}-case-record.jpg`} label={tier === 'homeSchoolStudent' ? '이미지 다시 저장하기' : '결과 이미지로 저장'} />
        </div>
        <hr className="divider" />
        <div className="row">
          <button onClick={handleRestart}>다시 도전하기</button>
          <button onClick={() => { clearCaseRun(scenarioId); navigate('/') }}>게임 종료 (메인 화면으로)</button>
        </div>
        <ConfirmModal request={confirmRequest} onCancel={() => setConfirmRequest(null)} />
      </div>
    )
  }

  // ---------- 플레이 ----------
  const score = currentScore(scenario, run)
  const attemptsLeft = MAX_CASE_ATTEMPTS - run.attempts.length
  const tabs = [
    ['scene', '현장 조사'],
    ['interrogate', '심문'],
    ['notebook', `수사 일지 (${run.found.length})`],
    ['report', '최종 보고'],
  ]
  return (
    <div className="page-wide">
      <Masthead />
      <div className="card row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 13 }}><span className="dim">탐문 수사</span> · <strong>{scenario.meta.title}</strong></div>
        <div className="row" style={{ gap: 8 }}>
          <span className="ap-badge">{score}문</span>
          <span className="dim" style={{ fontSize: 11 }}>심문 {totalAsked(run)}/{totalCap(scenario)}</span>
          <button onClick={() => setRulesOpen(true)} style={{ fontSize: 11, padding: '3px 8px' }}>규칙</button>
        </div>
      </div>

      <div className="row" style={{ gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {tabs.map(([k, label]) => (
          <button key={k} className={`tab-button ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'scene' && <SceneView scenario={scenario} run={run} onHotspot={handleHotspot} blurMode={blurMode} />}
      {tab === 'interrogate' && <InterrogationView scenario={scenario} run={run} setRun={setRun} blurMode={blurMode} />}
      {tab === 'notebook' && <NotebookView scenario={scenario} run={run} blurMode={blurMode} />}
      {tab === 'report' && (
        <div className="card col" style={{ borderColor: gold }}>
          <strong style={{ fontSize: 14 }}>최종 보고 제출</strong>
          <p className="dim" style={{ fontSize: 12, margin: 0, lineHeight: 1.7 }}>
            무엇이 일어났는지, 왜 그렇게 되었는지, 누가 무엇을 했고 무엇을 하지 않았는지 — 핵심 요소 {slotCount}가지가 모두 담기게 자신의 말로 쓰세요.
            {attemptsLeft <= 1 ? ' (마지막 기회입니다. 빗나가도 적중한 요소만큼 감면되어 수사가 끝납니다.)' : ` 빗나가면 +${wrongPenalty(scenario)}문. 남은 기회 ${attemptsLeft}회.`}
          </p>
          {run.attempts.length > 0 && (
            <p className="dim" style={{ margin: 0, fontSize: 12 }}>지난 제출: {run.attempts.map((a) => `${a.slotHits.filter(Boolean).length}/${slotCount}`).join(' · ')} 적중</p>
          )}
          <textarea rows={7} value={deduction} onChange={(e) => setDeduction(e.target.value)} placeholder="사건의 전말을 써 보세요" disabled={gradeBusy} maxLength={2000} />
          <div className="row">
            <button className="primary" onClick={handleSubmitDeduction} disabled={gradeBusy || !deduction.trim()}>{gradeBusy ? '채점 중...' : '최종 보고 제출하기'}</button>
            <button onClick={handleGiveUp} style={{ fontSize: 12 }}>포기</button>
          </div>
          {error && <p style={{ margin: 0, fontSize: 12, color: blood }}>{error}</p>}
        </div>
      )}

      {modal?.kind === 'clue' && (
        <Modal title={modal.clue.title} onClose={() => setModal(null)}>
          <div className="kicker" style={{ marginBottom: 0 }}>조사 기록</div>
          <ClueBody clue={modal.clue} scenario={scenario} blurMode={blurMode} />
          <p className="dim" style={{ margin: 0, fontSize: 11 }}>수사 일지에 기록됐습니다. 막히면 일지에서 이 단서의 힌트를 볼 수 있어요.</p>
        </Modal>
      )}
      {modal?.kind === 'puzzle' && (
        <Modal title={modal.puzzle.title} onClose={() => setModal(null)}>
          <PuzzleView puzzle={modal.puzzle} scenario={scenario} run={run} onSolve={handleSolve} onHint={handleHint} />
        </Modal>
      )}
      {rulesOpen && (
        <Modal title="수사 규칙" onClose={() => setRulesOpen(false)}>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
            <li>심문 질문 1개 = +1문 (인물당 {scenario.questionLimitPerSuspect ?? 8}개, 전체 {totalCap(scenario)}개)</li>
            <li>퍼즐 힌트 = +{hintCost(scenario)}문 · 단서 힌트는 무료</li>
            <li>최종 보고 오답 = +{wrongPenalty(scenario)}문 · 기회 {MAX_CASE_ATTEMPTS}번</li>
            <li>등급: {gradeLineText(scenario)}</li>
          </ul>
        </Modal>
      )}
      <ConfirmModal request={confirmRequest} onCancel={() => setConfirmRequest(null)} />
    </div>
  )
}
