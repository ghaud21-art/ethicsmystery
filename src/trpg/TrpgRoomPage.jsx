import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import Masthead from '../components/Masthead.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { loadScenario } from '../engine/scenarioLoader.js'
import { exportElementAsImage } from '../utils/html2canvasExport.js'
import {
  activeChars, charOf, charName, deciderOf, abilityOf, abilityLeft, canUse, getBeat, norm, rollMods, confessTarget,
  endingView, clean, hasCrisis, MAX_INPUT, epilogueMediaFor, subst, fillPro, fillPrologue, hasPrologue, proText,
  chooserOf, writersOf, isNpc, humansOf,
} from './engine.js'
import { useTrpgRoom, claimChar, startTrpg, dispatch, usePrivate, finishRoom, deleteRoom } from './store.js'
import PrologueReader from './PrologueReader.jsx'
import { generateTrpgEpilogue } from '../firebase/functionsApi.js'
import { submitMysteryResult } from '../mysteryroom/resultsApi.js'
import './trpg.css'

const meterIcon = { clock: 'M12 7v5l3 2', light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z', bond: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z' }

function Icon({ d, size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d === meterIcon.clock && <circle cx="12" cy="12" r="9" />}
      <path d={d} />
    </svg>
  )
}

export function TrpgMedia({ S, id, big }) {
  const url = S.mediaUrls?.[id]
  const info = S.media?.[id]
  if (!id) return null
  if (!url) return <div className={`trpg-media trpg-media-empty ${big ? 'big' : ''}`}><span>{info?.label ?? id}</span></div>
  if (info?.kind === 'video') return <video className={`trpg-media ${big ? 'big' : ''}`} src={url} autoPlay muted loop playsInline />
  return <img className={`trpg-media ${big ? 'big' : ''}`} src={url} alt={info?.label ?? ''} />
}

function Meters({ S, st }) {
  return (
    <div className="trpg-meters">
      {S.meters.filter((m) => !m.hidden).map((m) => (
        <div key={m.id} className={`trpg-meter m-${m.id}`} title={m.desc}>
          <Icon d={meterIcon[m.id]} />
          <span className="trpg-meter-name">{m.name}</span>
          <span className="trpg-pips">
            {Array.from({ length: m.max }, (_, i) => <i key={i} className={i < st.meters[m.id] ? 'on' : ''} />)}
          </span>
          <b>{st.meters[m.id]}</b>
        </div>
      ))}
    </div>
  )
}

function Die({ value, ok }) {
  return <span className={`trpg-die ${ok === true ? 'ok' : ok === false ? 'no' : ''}`}>{value ?? '★'}</span>
}

function RollLine({ S, r, name }) {
  if (!r) return null
  return (
    <div className="trpg-roll">
      <Die value={r.auto ? '✓' : r.die} ok={r.ok} />
      <span><strong>{name}</strong> {r.auto ? '' : `${r.die} + ${r.mod} = ${r.total} (목표 ${r.target})`} · {r.ok ? '성공' : '실패'}</span>
      <span className="dim trpg-roll-parts">{(r.parts ?? []).join(' · ')}</span>
    </div>
  )
}

// ───────── 캐릭터 카드·비밀 시트 ─────────
function PublicCard({ S, c, taken, mine, onPick, disabled, n }) {
  return (
    <div className={`trpg-card ${mine ? 'mine' : ''} ${taken && !mine ? 'taken' : ''}`}>
      <TrpgMedia S={S} id={c.portrait} />
      <div className="trpg-card-body">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong className="trpg-card-name">{c.name}</strong>
          {mine ? <span className="pill pill-solid">내 캐릭터</span> : taken ? <span className="pill pill-muted">{taken}</span> : null}
        </div>
        <div className="dim" style={{ fontSize: 12.5 }}>{c.intro}</div>
        <div className="trpg-quote">“{c.catchphrase}”</div>
        <div className="trpg-stats">
          {S.stats.map((s) => <span key={s.id}>{s.name} <b>{c.stats[s.id]}</b></span>)}
        </div>
        <div className="dim" style={{ fontSize: 11.5 }}>{S.cardLeads === false ? c.fit : `이끄는 장면: ${sceneLeadName(S, c, n)} · ${c.fit}`}</div>
        <div className="dim" style={{ fontSize: 11, fontStyle: 'italic' }}>이 캐릭터에게는 아직 말하지 않은 것이 있습니다.</div>
        {onPick && <button className="primary" disabled={disabled} onClick={onPick} style={{ marginTop: 6 }}>{mine ? '선택됨' : '이 캐릭터로 하기'}</button>}
      </div>
    </div>
  )
}
function sceneLeadName(S, c, n) {
  const scenes = S.scenes.filter((sc, i) => deciderOf(S, i, n) === c.id).map((sc) => sc.tab ?? (sc.id === 'final' ? '마지막 답안' : sc.place ?? '프롤로그'))
  return scenes.join(', ') || c.leads
}

function SecretSheet({ S, id, n, st, pro }) {
  const c = charOf(S, id, n)
  const P = st?.pro ?? pro ?? {}
  const SL = S.sheetLabels ?? {}
  const ab = st ? abilityOf(S, st, id, n) : null
  const left = st ? abilityLeft(S, st, id, n) : null
  const cs = st?.chars?.[id]
  return (
    <div className="trpg-sheet">
      <TrpgMedia S={S} id={c.sheetMedia} />
      <div className="kicker">비밀 시트 · 나만 봅니다</div>
      <h2 className="trpg-sheet-name">{c.name} <span className="dim">“{c.catchphrase}”</span></h2>
      <p className="trpg-sheet-p"><b>{SL.look ?? '겉모습'}</b> {fillPro(S, n, P, c.look)}</p>
      <div className="trpg-stats">{S.stats.map((s) => <span key={s.id}>{s.name}({s.desc}) <b>{c.stats[s.id]}</b></span>)}</div>
      {c.at427 && <p className="trpg-sheet-p"><b>{SL.at427 ?? '4시 27분, 당신은'}</b> {fillPro(S, n, P, c.at427)}</p>}
      {c.hidden && <p className="trpg-sheet-p"><b>{SL.hidden ?? '숨은 사정'}</b> {fillPro(S, n, P, c.hidden)}</p>}
      {c.lose && <p className="trpg-sheet-p"><b>{SL.lose ?? '내일이 오면 / 말하면 잃는 것'}</b> {c.lose}</p>}
      {SL.keep && c.keep ? <p className="trpg-sheet-p"><b>{SL.keep}</b> {c.keep}</p> : c.keep && <p className="trpg-sheet-p"><b>끝까지 지키고 싶은 것</b> {c.keep} · <b>협력하고 싶은 이유</b> {c.coop}</p>}
      {SL.keep && c.coop && <p className="trpg-sheet-p"><b>{SL.coop ?? '협력하고 싶은 이유'}</b> {c.coop}</p>}
      {c.saw && <p className="trpg-sheet-p"><b>{SL.saw ?? '당신이 본 것'}</b> {fillPro(S, n, P, c.saw)}</p>}
      <div className="trpg-abilities">
        <div className={!cs?.confessed ? 'on' : 'off'}><b>가면 특기 「{c.mask.name}」</b> {c.mask.text}{!cs?.confessed && st && left !== Infinity ? ` (남은 횟수 ${left})` : ''}</div>
        {c.faceChoice ? (
          <div className={cs?.confessed ? 'on' : 'off'}><b>맨얼굴 특기 (고백 후 하나 고름)</b> {c.faceChoice.map((f) => `「${f.name}」 ${f.text}`).join(' / ')}</div>
        ) : (
          <div className={cs?.confessed ? 'on' : 'off'}><b>맨얼굴 특기 「{c.face.name}」</b> {c.face.text}{cs?.confessed && ab && left !== Infinity ? ` (남은 횟수 ${left})` : ''}</div>
        )}
      </div>
      {c.confessLine && <p className="trpg-sheet-p dim"><b>고백한다면</b> “{fillPro(S, n, P, c.confessLine)}”</p>}
      {cs && Object.keys(cs.statuses ?? {}).length > 0 && (
        <p className="trpg-sheet-p">상태: {Object.keys(cs.statuses).map((k) => `${S.statuses[k]?.name}(${S.statuses[k]?.desc})`).join(', ')}</p>
      )}
      <div className="trpg-sheet-rules">
        {S.sheetRules ? S.sheetRules.map((r, i) => <div key={i}>{r}</div>) : <>
          <div>판정: 주사위(d6) + 능력치 ≥ 목표값(보통 {S.dice.normal}, 어려움 {S.dice.hard}) · 유대 {S.dice.helpBond} 이상이면 다른 사람이 도와 +1</div>
          <div>고백은 언제나 선택입니다. 아무도 재촉하지 않습니다. 고백하면 가면 특기를 잃고 맨얼굴 특기를 얻습니다.</div>
        </>}
        {S.commonGoal && <div>공동 목표: {S.commonGoal}</div>}
      </div>
      <p className="trpg-secret-foot">{S.secretFooter}</p>
    </div>
  )
}

// ───────── 대본 ─────────
function ScriptLog({ S, st, room, mode, sceneIdx, me }) {
  const players = room.players ?? {}
  const order = activeChars(S, st.n).map((c) => c.id).filter((id) => !isNpc(st, id))
  const readerOf = (i) => {
    const cid = order[i % order.length]
    const p = Object.values(players).find((x) => x.charId === cid)
    return p ? `${p.name}(${charName(S, cid)})` : charName(S, cid)
  }
  // for가 붙은 개인 문장은 그 캐릭터 화면에만
  const items = st.log.filter((l) => l.scene === sceneIdx && (!l.for || (mode !== 'screen' && l.for === me)))
  const endRef = useRef(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [items.length])
  return (
    <div className={`trpg-script ${mode === 'screen' ? 'screen' : ''}`}>
      {items.map((l) => {
        switch (l.kind) {
          case 'scene':
            return <h2 key={l.id} className="trpg-scene-title">{l.text}</h2>
          case 'read':
            return (
              <p key={l.id} className={`trpg-read ${l.confession ? 'confession' : ''} ${l.style === 'broadcast' ? 'broadcast' : l.style === 'radio' ? 'broadcast radio' : ''}`}>
                <span className="trpg-reader">{l.style === 'broadcast' ? '방송' : l.style === 'radio' ? '수신' : `${readerOf(l.readerIdx ?? 0)} 낭독`}</span>
                {l.text}
              </p>
            )
          case 'guide':
            return <p key={l.id} className="trpg-guide">{l.text}</p>
          case 'media':
            return <TrpgMedia key={l.id} S={S} id={l.media} big={mode === 'screen'} />
          case 'tick':
            return (
              <div key={l.id} className="trpg-tick">
                {l.media && S.mediaUrls?.[l.media] && <TrpgMedia S={S} id={l.media} />}
                <span>{l.text}</span>
              </div>
            )
          case 'private':
            return mode === 'screen' ? <p key={l.id} className="trpg-guide">{l.note}</p> : <p key={l.id} className="trpg-private"><span className="dim">{l.note}</span><br />{l.text}</p>
          case 'roll':
            return <RollLine key={l.id} S={S} r={l.roll} name={`${charName(S, l.char)}${l.confess ? ' · 고백' : ''}`} />
          case 'outcome':
            return <p key={l.id} className={`trpg-outcome ${l.ok ? 'ok' : 'no'}`}>{l.text}</p>
          case 'choice':
            return <p key={l.id} className="trpg-choice">▶ {l.char ? `${charName(S, l.char)}의 결정: ` : ''}{l.text}</p>
          case 'confession':
            return <p key={l.id} className="trpg-read confession"><span className="trpg-reader">{charName(S, l.char)}의 고백</span>{l.text}</p>
          case 'ability':
            return <p key={l.id} className="trpg-ability">{l.text}</p>
          default:
            return null
        }
      })}
      <div ref={endRef} />
    </div>
  )
}

// ───────── 행동 패널 ─────────
function ActionPanel({ S, st, room, uid, me, code, mine }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [pick, setPick] = useState(null)
  const [target, setTarget] = useState('')
  const [text, setText] = useState('')
  const [priv, savePriv] = mine
  const a = st.active
  const n = st.n
  const ids = Object.keys(st.chars)
  const act = async (action) => {
    setBusy(true)
    setMsg(null)
    const ok = await dispatch(code, S, room, { by: me, ...action })
    if (!ok) setMsg('지금은 할 수 없는 행동이에요. (다른 사람이 먼저 눌렀거나 조건이 맞지 않아요)')
    setBusy(false)
  }
  useEffect(() => {
    setPick(null)
    setTarget('')
    // 프롤로그에서 쓴 글을 기본 문장으로 미리 채워 둔다(고쳐 쓸 수 있다)
    const bb = a?.path ? getBeat(S, a.path) : null
    setText(bb?.t === 'input' && bb.defaultFor?.[me] ? subst(S, st, bb.defaultFor[me]) : '')
    setMsg(null)
  }, [a?.path]) // eslint-disable-line react-hooks/exhaustive-deps

  if (st.pending?.type === 'blockLight') {
    return (
      <div className="trpg-panel">
        {st.pending.by === me ? (
          <>
            <p>선택 때문에 불빛이 꺼지려 합니다. 맨얼굴 특기 「여기까지야」로 막을까요? (1회)</p>
            <div className="row"><button className="primary" disabled={busy} onClick={() => act({ type: 'blockLight', block: true })}>막는다</button><button disabled={busy} onClick={() => act({ type: 'blockLight', block: false })}>그대로 둔다</button></div>
          </>
        ) : <p className="dim">{charName(S, st.pending.by)}이(가) 불빛을 지킬지 정하는 중…</p>}
      </div>
    )
  }
  if (!a) return null
  const b = getBeat(S, a.path)
  const decider = chooserOf(S, st, b)
  const nameOf = (id) => charName(S, id)
  const others = ids.filter((id) => id !== me)

  let body = null
  switch (a.t) {
    case 'pause':
    case 'sceneEnd':
      body = <button className="primary" disabled={busy} onClick={() => act({ type: 'continue' })}>{a.t === 'sceneEnd' ? S.labels?.sceneEnd ?? '다음 장소로 →' : b.label ?? '계속 →'}</button>
      break
    case 'choice': {
      const iDecide = decider === me || !st.chars[decider]
      const prop = a.proposal
      body = (
        <>
          <p className="trpg-ask">{subPrompt(b.prompt)}</p>
          <p className="dim" style={{ fontSize: 12 }}>결정권자: <b>{nameOf(decider)}</b> — 토론은 모두 함께, 버튼은 결정권자만 누릅니다.</p>
          <div className="col" style={{ gap: 6 }}>
            {b.options.map((o) => (
              <button key={o.id} className={`trpg-opt ${prop?.opt === o.id ? 'on' : ''}`} disabled={!iDecide || busy}
                onClick={() => (o.pick ? setPick(o.id) : act({ type: 'propose', opt: o.id }))}>
                <b>{o.id}.</b> {o.label}
              </button>
            ))}
          </div>
          {pick && iDecide && (
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">누구를 고를까요?</option>
                {ids.filter((id) => id !== decider || pick !== 'C' || true).filter((id) => id !== decider).map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
              </select>
              <button className="primary" disabled={!target || busy} onClick={() => act({ type: 'propose', opt: pick, target })}>고르기</button>
            </div>
          )}
          {prop && (
            <div className="trpg-proposal">
              <span>제안: <b>{b.options.find((o) => o.id === prop.opt)?.label}</b>{prop.target ? ` → ${nameOf(prop.target)}` : ''}</span>
              {iDecide && <button className="primary" disabled={busy} onClick={() => act({ type: 'confirm' })}>이걸로 확정</button>}
              {canUse(S, st, me, n, 'objectDecision') && <button disabled={busy} onClick={() => act({ type: 'object' })}>「나는 이쪽」 이의 제기</button>}
            </div>
          )}
          {!iDecide && !prop && <p className="dim" style={{ fontSize: 12 }}>{nameOf(decider)}이(가) 고르기를 기다립니다.</p>}
        </>
      )
      break
    }
    case 'check': {
      const rs = Object.entries(a.rollers)
      const live = rs.filter(([, r]) => r.state !== 'failedOut')
      const myR = a.rollers[me]
      const allDone = rs.length > 0 && rs.every(([, r]) => r.state !== 'wait')
      const statLabel = (Array.isArray(b.stat) ? b.stat : [b.stat]).map((s) => S.stats.find((x) => x.id === s)?.name).join(' 또는 ')
      body = (
        <>
          <p className="trpg-ask">🎲 {statLabel} 판정 · 목표 {b.target}{b.target >= S.dice.hard ? ' (어려움)' : ''}</p>
          {b.note && <p className="dim" style={{ fontSize: 12.5 }}>{b.note}</p>}
          {b.who === 'one' && !live.length && (
            <button className="primary" disabled={busy || !st.chars[me]} onClick={() => act({ type: 'claimRoll' })}>내가 굴리겠습니다</button>
          )}
          <div className="col" style={{ gap: 6, marginTop: 6 }}>
            {rs.map(([id, r]) => (
              <div key={id} className="trpg-roller">
                <span className="trpg-roller-name">{nameOf(id)}{id === me ? ' (나)' : ''}</span>
                {r.state === 'wait' ? (
                  <span className="dim">
                    대기 · {rollMods(S, st, b, id, { helpers: a.help[id] ?? [] }).parts.join(' · ')}
                    {(a.help[id] ?? []).length > 0 && ` (도움: ${(a.help[id] ?? []).map(nameOf).join(', ')})`}
                  </span>
                ) : r.state === 'failedOut' ? <span className="dim">실패 — 다른 사람이 이어서</span> : <RollLine S={S} r={r} name="" />}
                <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {r.state === 'wait' && id === me && (
                    <>
                      <button className="primary" disabled={busy} onClick={() => act({ type: 'roll' })}>주사위 굴리기</button>
                      {b.investigate && canUse(S, st, me, n, 'autoInvestigate') && <button disabled={busy} onClick={() => act({ type: 'roll', mode: 'auto' })}>「정답은 이거야」 자동 성공</button>}
                      {(() => {
                        const ab = abilityOf(S, st, me, n)
                        const stats = Array.isArray(b.stat) ? b.stat : [b.stat]
                        return ab?.effect === 'autoStat' && stats.includes(ab.stat) && abilityLeft(S, st, me, n) > 0
                          ? <button disabled={busy} onClick={() => act({ type: 'roll', mode: 'autoStat' })}>「{ab.name}」 굴리지 않고 성공 ({abilityLeft(S, st, me, n)}회)</button> : null
                      })()}
                      {canUse(S, st, me, n, 'borrowStat') && (
                        <select defaultValue="" disabled={busy} onChange={(e) => e.target.value && act({ type: 'roll', mode: 'borrow', from: e.target.value })}>
                          <option value="">「나도 그거」 능력치 빌리기…</option>
                          {others.map((o) => <option key={o} value={o}>{nameOf(o)}의 능력치로</option>)}
                        </select>
                      )}
                    </>
                  )}
                  {r.state === 'wait' && id !== me && st.chars[me] && !isNpc(st, id) && st.meters.bond >= S.dice.helpBond && (
                    <button disabled={busy} onClick={() => act({ type: 'help', target: id })}>{(a.help[id] ?? []).includes(me) ? '도움 취소' : '도와주기 +1'}</button>
                  )}
                  {r.state === 'wait' && id !== me && !a.plus2?.[id] && canUse(S, st, me, n, 'plus2Other') && (
                    <button disabled={busy} onClick={() => act({ type: 'plus2', target: id })}>「{abilityOf(S, st, me, n)?.name}」 +2 주기</button>
                  )}
                  {r.state === 'wait' && id !== me && canUse(S, st, me, n, 'proxyRoll') && (
                    <button disabled={busy} onClick={() => act({ type: 'roll', target: id, mode: 'proxy' })}>「괜찮아, 내가 할게」 대신 굴리기</button>
                  )}
                  {r.state === 'rolled' && id === me && !r.auto && canUse(S, st, me, n, 'setSix') && r.die !== 6 && (
                    <button disabled={busy} onClick={() => act({ type: 'setSix' })}>「원래 잘하니까」 6으로</button>
                  )}
                  {r.state === 'rolled' && !r.ok && canUse(S, st, me, n, 'cancelFail') && (
                    <button disabled={busy} onClick={() => act({ type: 'cancelFail', target: id })}>「에이, 농담이지」 없던 일로</button>
                  )}
                  {r.state === 'rolled' && !r.ok && id !== me && canUse(S, st, me, n, 'rerollOther') && (
                    <button disabled={busy} onClick={() => act({ type: 'rerollOther', target: id })}>「나도 모르겠어」 다시 굴리게</button>
                  )}
                </span>
              </div>
            ))}
          </div>
          {S.dice.helpBond > 0 && st.meters.bond >= S.dice.helpBond && rs.some(([, r]) => r.state === 'wait') && <p className="dim" style={{ fontSize: 11.5 }}>{S.meters.find((m) => m.id === 'bond')?.name ?? '유대'}가 {S.dice.helpBond} 이상이라 다른 사람을 도울 수 있어요(+1).</p>}
          {allDone && <button className="primary" disabled={busy} onClick={() => act({ type: 'resolve' })} style={{ marginTop: 8 }}>결과 확정 →</button>}
          {myR?.state === 'wait' && st.chars[me]?.statuses?.tired && <p className="dim" style={{ fontSize: 11.5 }}>지침 상태라 −1이 붙습니다.</p>}
        </>
      )
      break
    }
    case 'input': {
      const done = a.done[me]
      const W = writersOf(S, st, b)
      const max = b.max ?? MAX_INPUT
      const iWrite = W.includes(me)
      body = (
        <>
          <p className="trpg-ask">✍ {subst(S, st, b.prompt)}</p>
          {b.guide && <p className="trpg-guide-inline">{subst(S, st, b.guide)}</p>}
          <p className="dim" style={{ fontSize: 12 }}>{b.note ?? (b.shared ? '선택에 따라 방송될 수 있어요.' : b.store ? '이 글은 이야기 속에 다시 나옵니다.' : '자기 화면에만 적습니다. 이 글은 내 기기에만 저장되고, 마지막 에필로그에 나옵니다.')} ({max}자 이내{b.optional ? ' · 비워 두어도 됩니다' : ''})</p>
          {!iWrite ? <p className="dim">{W.map(nameOf).join(', ')}이(가) 쓰는 중…</p> : !done && st.chars[me] ? (
            <div className={max > 60 ? 'col' : 'row'} style={{ gap: 6 }}>
              {max > 60
                ? <textarea maxLength={max} rows={5} value={text} placeholder={b.placeholder} onChange={(e) => setText(e.target.value)} style={{ width: '100%', boxSizing: 'border-box' }} />
                : <input maxLength={max} value={text} placeholder={b.placeholder} onChange={(e) => setText(e.target.value)} style={{ flex: 1 }} />}
              {max > 60 && <span className="dim" style={{ fontSize: 11, alignSelf: 'flex-end' }}>{text.length}/{max}</span>}
              <button className="primary" disabled={busy} style={max > 60 ? { alignSelf: 'flex-end' } : undefined} onClick={() => {
                const v = clean(text, max) || (b.optional ? '' : subst(S, st, b.defaultFor?.[me] ?? b.default ?? ''))
                savePriv({ [b.key]: v })
                act({ type: 'inputDone', text: b.shared || b.store ? v : undefined })
              }}>{b.optional && !text.trim() ? '쓰지 않고 넘기기' : '적었어요'}</button>
            </div>
          ) : <p className="dim">적었습니다. 다른 사람을 기다리는 중… ({Object.keys(a.done).length}/{W.length})</p>}
          {W.length > 1 && Object.keys(a.done).length >= W.length - 1 && Object.keys(a.done).length < W.length && (
            <button style={{ fontSize: 12, marginTop: 6 }} disabled={busy} onClick={() => act({ type: 'forceInput' })}>기다리지 않고 진행</button>
          )}
        </>
      )
      break
    }
    case 'skippable': {
      const tgt = st.flags.target
      body = (
        <>
          <p className="trpg-guide-inline">{b.guide}</p>
          <div className="row" style={{ gap: 6 }}>
            <button className="primary" disabled={busy} onClick={() => act({ type: 'readAloud' })}>{tgt === me ? '읽어 준다' : `${nameOf(tgt)}이(가) 읽어 준다`}</button>
            {tgt === me && canUse(S, st, me, n, b.skipAbility) && <button disabled={busy} onClick={() => act({ type: 'skipRead' })}>「……」 넘긴다</button>}
          </div>
        </>
      )
      break
    }
    case 'confess': {
      const myState = st.chars[me]
      const decided = a.decided[me]
      const waitingFirst = a.first && !a.decided[a.first]
      const { t, parts } = myState ? confessTarget(S, st, a, me) : { t: 0, parts: [] }
      const undecided = ids.filter((id) => !a.decided[id] && !st.chars[id].confessed)
      const c = myState ? charOf(S, me, n) : null
      body = (
        <>
          <p className="trpg-ask">고백 기회 {a.roof ? '· 옥상' : ''}{a.mode === 'all' ? ' · 돌아가며 모두' : a.mode === 'first' ? ' · 먼저 말하기' : ''}</p>
          <p className="dim" style={{ fontSize: 12.5 }}>{S.confession.panelNote ?? `말하고 싶은 사람만 시도합니다. 넘기는 것도 정당한 선택입니다. (${S.stats.find((x) => x.id === S.confession.stat)?.name} 판정)`}</p>
          {waitingFirst && <p className="dim" style={{ fontSize: 12 }}>{nameOf(a.first)}이(가) 먼저 말하기로 했습니다.</p>}
          {myState && !myState.confessed && !decided && (!waitingFirst || a.first === me) && (
            <div className="trpg-panel-inner">
              <p style={{ margin: 0, fontSize: 13 }}>내 판정: {S.stats.find((x) => x.id === S.confession.stat)?.name} {c.stats[S.confession.stat]}{a.boost[me] ? ` + ${nameOf(a.boost[me])}의 「진심인데」 2` : ''} vs {parts.join(' · ')} → <b>목표 {t}</b></p>
              {c.confessLine && <p className="dim" style={{ margin: '4px 0', fontSize: 12 }}>예시 대사: “{fillPro(S, n, st.pro, c.confessLine)}”</p>}
              <div className="row" style={{ gap: 6 }}>
                <button className="primary" disabled={busy} onClick={() => act({ type: 'confessTry' })}>고백을 시도한다</button>
                {(() => {
                  const ab = abilityOf(S, st, me, n)
                  return ab?.effect === 'autoStat' && ab.stat === S.confession.stat && abilityLeft(S, st, me, n) > 0
                    ? <button disabled={busy} onClick={() => act({ type: 'confessTry', mode: 'autoStat' })}>「{ab.name}」 굴리지 않고 말하기</button> : null
                })()}
                <button disabled={busy} onClick={() => act({ type: 'confessSkip' })}>넘긴다{a.mode === 'all' ? ' (유대 −1)' : ''}</button>
              </div>
            </div>
          )}
          {myState?.confessed && !a.decided[me] && <p className="dim">이미 고백했습니다.</p>}
          {decided && <p className="dim">{decided === 'ok' || decided === 'auto' ? '고백했습니다.' : decided === 'fail' ? '말이 절반만 나왔습니다. 다음 고백은 조금 쉬워집니다.' : '넘겼습니다.'}</p>}
          {canUse(S, st, me, n, 'confessPlus2') && (
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">「진심인데」 +2 줄 사람…</option>
                {undecided.filter((id) => id !== me && !a.boost[id]).map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
              </select>
              <button disabled={!target || busy} onClick={() => act({ type: 'confessBoost', target })}>주기</button>
            </div>
          )}
          {a.roof && canUse(S, st, me, n, 'autoConfess') && (
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">「기억해 줘」 고백을 대신 이뤄 줄 사람…</option>
                {undecided.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
              </select>
              <button disabled={!target || busy} onClick={() => act({ type: 'confessAuto', target })}>쓰기</button>
            </div>
          )}
          <p className="dim" style={{ fontSize: 11.5, marginTop: 6 }}>아직 정하지 않은 사람: {undecided.map(nameOf).join(', ') || '없음'}</p>
          <button style={{ marginTop: 4 }} disabled={busy || (a.mode === 'all' && undecided.length > 0) || waitingFirst} onClick={() => act({ type: 'confessEnd' })}>
            {b.endLabel ?? (a.roof ? '고백을 마치고 종 앞으로 →' : '이 장소를 떠난다 →')}
          </button>
        </>
      )
      break
    }
    case 'designate': {
      const iWrite = decider === me || !st.chars[decider]
      const sel = pick ?? []
      body = (
        <>
          <p className="trpg-ask">{b.prompt}</p>
          <p className="dim" style={{ fontSize: 12 }}>{guideNoAll(b.guide, S.answerAll)} 답안 작성자: <b>{nameOf(decider)}</b></p>
          {iWrite ? (
            <>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {ids.map((id) => (
                  <button key={id} className={`trpg-opt small ${sel.includes(id) ? 'on' : ''}`} onClick={() => setPick(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id])}>{nameOf(id)}</button>
                ))}
              </div>
              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                <button className="primary" disabled={busy || !sel.length} onClick={() => act({ type: 'designate', chars: sel })}>{sel.length ? `${sel.length}명 골라 제출` : '이름을 골라 주세요'}</button>
              </div>
            </>
          ) : <p className="dim">{nameOf(decider)}이(가) 답안을 쓰는 중…</p>}
        </>
      )
      break
    }
    case 'poll': {
      const mine = a.votes?.[me]
      const n2 = Object.keys(a.votes ?? {}).length
      body = (
        <>
          <p className="trpg-ask">{subst(S, st, b.prompt)}</p>
          {b.guide && <p className="dim" style={{ fontSize: 12 }}>{subst(S, st, b.guide)}</p>}
          {a.round2 && <p className="dim" style={{ fontSize: 12 }}>두 번째로 고릅니다. 그래도 갈리면 갈린 채로 갑니다.</p>}
          {!mine && st.chars[me] ? (
            <div className="col" style={{ gap: 6 }}>
              {b.options.map((o) => <button key={o.id} className="trpg-opt" disabled={busy} onClick={() => act({ type: 'pollVote', opt: o.id })}>{subst(S, st, o.label)}</button>)}
            </div>
          ) : <p className="dim">{mine ? `골랐습니다${b.private ? '' : `: ${b.options.find((o) => o.id === mine)?.label}`}. ` : ''}다른 사람을 기다리는 중… ({n2}/{ids.length})</p>}
        </>
      )
      break
    }
    case 'vote': {
      const voted = a.votes[me]
      const count = Object.keys(a.votes).length
      body = (
        <>
          <p className="trpg-ask">🔔 {b.prompt}</p>
          {st.chars[me] && (
            <div className="row" style={{ gap: 6 }}>
              <button className={`trpg-opt small ${voted === 'yes' ? 'on' : ''}`} disabled={busy} onClick={() => act({ type: 'vote', yes: true })}>울린다</button>
              <button className={`trpg-opt small ${voted === 'no' ? 'on' : ''}`} disabled={busy} onClick={() => act({ type: 'vote', yes: false })}>아직은 아니다</button>
            </div>
          )}
          <p className="dim" style={{ fontSize: 12 }}>비밀 투표 {count}/{ids.length}명 완료 — 누가 무엇을 골랐는지는 보이지 않아요.</p>
          {count === ids.length && (
            <div className="row" style={{ gap: 6 }}>
              <button className="primary" disabled={busy} onClick={() => act({ type: 'closeVote' })}>개표하기</button>
              {canUse(S, st, me, n, 'revote') && <button disabled={busy} onClick={() => act({ type: 'revote' })}>「같이 가자」 재투표 요청</button>}
            </div>
          )}
        </>
      )
      break
    }
    case 'finalInput': {
      const done = a.done[me]
      body = (
        <>
          <p className="trpg-ask">{b.guide}</p>
          {!done && st.chars[me] ? (
            <FinalInput b={b} busy={busy} onDone={(vals) => {
              savePriv({ leave: vals.leave, take: vals.take, shareGroup: vals.shareGroup, shareTeacher: vals.shareTeacher })
              act({ type: 'finalDone', take: vals.take, shareGroup: vals.shareGroup })
            }} />
          ) : <p className="dim">적었습니다. 다른 사람을 기다리는 중… ({Object.keys(a.done).length}/{ids.length})</p>}
          {Object.keys(a.done).length >= ids.length - 1 && Object.keys(a.done).length < ids.length && (
            <button style={{ fontSize: 12, marginTop: 6 }} disabled={busy} onClick={() => act({ type: 'forceInput' })}>기다리지 않고 엔딩 보기</button>
          )}
        </>
      )
      break
    }
    default:
      body = null
  }
  return (
    <div className="trpg-panel">
      {body}
      {msg && <p style={{ color: 'var(--blood-light)', fontSize: 12, margin: '6px 0 0' }}>{msg}</p>}
    </div>
  )
}
const subPrompt = (s) => s

function FinalInput({ b, busy, onDone }) {
  const [v, setV] = useState({ leave: '', take: '', shareGroup: false, shareTeacher: false })
  return (
    <div className="col" style={{ gap: 6 }}>
      {b.fields.map((f) => (
        <label key={f.key} className="col" style={{ gap: 3 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>{f.prompt}</span>
          {f.hint && <span className="dim" style={{ fontSize: 12 }}>{f.hint}</span>}
          <input maxLength={MAX_INPUT} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
        </label>
      ))}
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>이 글은 당신의 것입니다. 누가 볼지 직접 고릅니다. (기본은 모두 꺼짐)</p>
      <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={v.shareGroup} onChange={(e) => setV({ ...v, shareGroup: e.target.checked })} /> 모둠 엔딩 화면에 '지키고 싶은 것'을 함께 띄운다 (이름은 붙지 않아요)</label>
      <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={v.shareTeacher} onChange={(e) => setV({ ...v, shareTeacher: e.target.checked })} /> 선생님께 보여 준다</label>
      <button className="primary" disabled={busy} onClick={() => onDone({ ...v, leave: clean(v.leave) || b.fields[0].default, take: clean(v.take) || b.fields[1].default })}>역할 카드를 내려놓는다 →</button>
    </div>
  )
}

// ───────── 엔딩·에필로그·성찰 ─────────
function EndingView({ S, st, room, uid, me, code, mine, scenarioId, isScreen }) {
  const v = endingView(S, st)
  const e = v.ending
  const isE5 = e?.id === 'E5'
  return (
    <>
      <div className="trpg-ending">
        <div className="kicker">엔딩</div>
        <h1 className="trpg-ending-title">〈{e?.title}〉</h1>
        <TrpgMedia S={S} id={e?.media} big={isScreen} />
        {v.paras.map((p, i) => (typeof p === 'string' ? <p key={i} className="trpg-read">{p}</p> : p.media ? <TrpgMedia key={i} S={S} id={p.media} big={isScreen} /> : (
          <p key={i} className={`trpg-read ${p.style === 'broadcast' ? 'broadcast' : p.style === 'radio' ? 'broadcast radio' : ''}`}>
            {p.style === 'broadcast' && <span className="trpg-reader">방송</span>}
            {p.style === 'radio' && <span className="trpg-reader">수신</span>}
            {p.text}
          </p>
        )))}
        {v.world.map((w, i) => (typeof w === 'string' ? <p key={i} className="trpg-read">{w}</p> : (
          <div key={i}>
            <p className="trpg-read">{w.text}</p>
            {w.broadcast.map((l, j) => <p key={j} className="trpg-quote-line">「{l}」</p>)}
            <p className="trpg-read">{w.tail}</p>
          </div>
        )))}
        {!isE5 && S.world?.gateMedia && (
          <div className="trpg-gate">
            <TrpgMedia S={S} id={`${S.world.gateMedia}${st.meters.light >= 4 ? 'a' : st.meters.light >= 2 ? 'b' : 'c'}`} big={isScreen} />
            <p className="trpg-read"><b>{S.world.gateTitle}</b> {v.light}</p>
            <p className="trpg-read">{S.world.gateCarry}</p>
            {v.carry.map((c, i) => <p key={i} className={`trpg-quote-line ${c ? '' : 'muted'}`}>「{c ?? S.world.gateHidden}」</p>)}
            <p className="trpg-read"><b>{S.world.gateEnd}</b></p>
          </div>
        )}
      </div>
      {!isScreen && me && <PersonalEpilogue S={S} st={st} me={me} mine={mine} scenarioId={scenarioId} room={room} code={code} uid={uid} />}
    </>
  )
}

function templateParagraph(S, st, me) {
  const c = charOf(S, me, st.n)
  // 스스로 고백했으면 0, 말하지 않았거나 들켰으면 1
  const confessed = !!st.chars[me]?.confessed && !st.chars[me]?.exposed
  let p = c.epilogue[confessed ? 0 : 1]
  if (c.epilogueTail) p += ' ' + c.epilogueTail
  return subst(S, st, p)
}

// 개인 프롤로그에서 고른 것·쓴 것 — AI 에필로그에 참고로 보낸다
function prologueSummary(S, st, me) {
  const c = charOf(S, me, st.n)
  const out = []
  for (const pg of c?.prologue?.pages ?? []) {
    for (const b of pg.blocks ?? []) {
      if (b.t !== 'choice' && b.t !== 'input') continue
      const v = proText(S, st.n, st.pro, me, b.key)
      if (v) out.push(`${b.prompt} → ${v}`.slice(0, 160))
    }
  }
  return out.slice(0, 6)
}

function PersonalEpilogue({ S, st, me, mine, scenarioId, room, code, uid }) {
  const [priv, savePriv] = mine
  const c = charOf(S, me, st.n)
  const confessed = !!st.chars[me]?.confessed
  const ep = S.epilogue
  const isE5 = st.ended?.endingId === 'E5'
  const [aiState, setAiState] = useState(priv.aiParagraph ? 'done' : 'idle')
  const cardRef = useRef(null)
  const ending = S.endings.find((x) => x.id === st.ended?.endingId)
  const useAi = S.aiEnabled !== false
  useEffect(() => {
    if (!useAi || priv.aiParagraph || aiState !== 'idle') return
    const proLines = prologueSummary(S, st, me)
    if (hasCrisis(priv.bookTitle, priv.leave, priv.take, st.broadcast?.[me], ...proLines)) {
      setAiState('skip')
      return
    }
    setAiState('loading')
    const payload = {
      scenarioId, characterId: me, confessed, endingId: ending?.id, endingTitle: ending?.title,
      light: st.meters.light, clock: st.meters.clock, bond: st.meters.bond,
      unsolved: st.flags.unsolved ?? [], scoreReceived: st.flags.scoreReceiver === me,
      broadcastSent: (st.flags.broadcastSent ?? []).includes(me), playerCount: st.n,
      inputs: { bookTitle: priv.bookTitle ?? '', broadcast: st.broadcast?.[me] ?? '', leave: priv.leave ?? '', take: priv.take ?? '' },
      prologue: proLines,
    }
    generateTrpgEpilogue(payload)
      .then(({ paragraph }) => {
        if (paragraph) {
          savePriv({ aiParagraph: paragraph })
          setAiState('done')
        } else setAiState('fail')
      })
      .catch(() => setAiState('fail'))
  }, [useAi]) // eslint-disable-line react-hooks/exhaustive-deps
  const paragraph = priv.aiParagraph ?? templateParagraph(S, st, me)
  const name = c.name
  return (
    <>
      <div ref={cardRef} className="trpg-epilogue">
        <TrpgMedia S={S} id={epilogueMediaFor(S, c)} />
        <div className="kicker">나만 보는 개인 에필로그</div>
        <p className="trpg-ep-line"><b>{ep.heads?.[st.ended?.endingId] ?? ((isE5 && ep.headE5) || ep.head)}</b></p>
        {ep.book && <>
          <p className="trpg-ep-line">{ep.book.replace('{name}', name)}</p>
          <p className="trpg-quote-line">「{priv.bookTitle ?? '아직 제목이 없는 책'}」</p>
        </>}
        {ep.leave && <>
          <p className="trpg-ep-line">{ep.leave}</p>
          <p className="trpg-quote-line">「{priv.leave ?? '말하지 않은 것 하나'}」</p>
          <p className="trpg-ep-line">{ep.take}</p>
          <p className="trpg-quote-line">「{priv.take ?? '말하지 않은 것 하나'}」</p>
        </>}
        <p className="trpg-ep-line">{aiState === 'loading' ? <span className="dim">{ep.loading ?? '당신의 3월을 쓰는 중…'}</span> : paragraph}</p>
        <FinalLine S={S} st={st} me={me} />
        <p className="trpg-ep-line"><b>{subst(S, st, ((isE5 && ep.endE5) || ep.end).replace('{name}', name))}</b></p>
        {priv.futureLine && <p className="trpg-ep-line dim">{ep.futureLabel ?? '1년 뒤의 나에게'} — 「{priv.futureLine}」</p>}
      </div>
      <PartnerPrologue S={S} st={st} code={code} />
      <Reflection S={S} st={st} me={me} mine={mine} cardRef={cardRef} scenarioId={scenarioId} room={room} code={code} uid={uid} paragraph={paragraph} />
    </>
  )
}

// 마지막 질문에 내가 고른 답에 대한 한 줄 + 상대의 답(엔딩 뒤 개인 화면)
function FinalLine({ S, st, me }) {
  const F = S.epilogue?.finalLines
  const poll = st.flags.polls?.[S.epilogue?.finalPoll]
  if (!F || !poll) return null
  const mineAns = poll.answers?.[me]
  const kind = mineAns === 'both' || mineAns === 'none' || mineAns === 'me' ? mineAns : 'one'
  const b = S.scenes.flatMap((sc) => sc.beats).find((x) => x.t === 'poll' && x.id === S.epilogue.finalPoll)
  const label = (v) => b?.options.find((o) => o.id === v)?.label ?? v
  const others = Object.entries(poll.answers ?? {}).filter(([id]) => id !== me)
  return (
    <div className="trpg-finalline">
      <p className="trpg-ep-line dim" style={{ fontSize: 12 }}>마지막 질문에 내가 고른 답: 「{label(mineAns)}」</p>
      <p className="trpg-ep-line">{F[kind]}</p>
      {others.map(([id, v]) => <p key={id} className="trpg-ep-line dim" style={{ fontSize: 12.5 }}>{charName(S, id)}{isNpc(st, id) ? '(대본)' : ''}의 답: 「{label(v)}」</p>)}
    </div>
  )
}

// 1인 플레이: 엔딩 뒤 동반자의 개인 프롤로그를 읽을 수 있다(고른 것은 대본의 기본값)
function PartnerPrologue({ S, st, code }) {
  const [open, setOpen] = useState(null)
  const npc = (st.npc ?? []).filter((id) => charOf(S, id, st.n)?.prologue?.pages?.length)
  if (!npc.length) return null
  if (open) {
    return (
      <div className="modal-overlay" onClick={() => setOpen(null)}>
        <div className="modal-panel" style={{ maxHeight: '90vh', overflowY: 'auto', maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
          <PrologueReader S={S} n={st.n} charId={open} code={code} readOnly data={{ answers: st.pro?.[open] ?? {}, done: true }} onClose={() => setOpen(null)} />
        </div>
      </div>
    )
  }
  return (
    <div className="trpg-pro-start" style={{ marginTop: 14 }}>
      <div style={{ flex: 1 }}>
        <div className="kicker">{S.epilogue?.partnerKicker ?? '상대의 이야기'}</div>
        {npc.map((id) => (
          <div key={id}>
            <strong className="trpg-pro-start-title">{charName(S, id)} — 〈{charOf(S, id, st.n).prologue.title}〉</strong>
            <p className="dim" style={{ fontSize: 12.5, margin: '4px 0 8px' }}>{S.epilogue?.partnerNote ?? '함께한 사람이 같은 날들을 어떻게 지나왔는지 읽을 수 있습니다.'}</p>
            <button className="primary" onClick={() => setOpen(id)}>읽기 →</button>
          </div>
        ))}
      </div>
    </div>
  )
}

function Reflection({ S, st, me, mine, cardRef, scenarioId, room, code, uid, paragraph }) {
  const [priv, savePriv] = mine
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const answers = priv.reflection ?? {}
  const ending = S.endings.find((x) => x.id === st.ended?.endingId)
  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const shareT = !!priv.shareTeacher
      await submitMysteryResult({
        uid, nickname: (room.players?.[uid]?.name ?? '학생').slice(0, 20), kind: 'trpg',
        scenarioId, roomTitle: S.meta.title, roomCode: code, playerCount: st.n,
        roles: [charName(S, me)], endingKind: 'trpg', endingName: ending?.title ?? '',
        confessed: !!st.chars[me]?.confessed,
        reflection: S.reflectionPrompts.map((q, i) => ({ question: q, answer: answers[i] ?? '' })),
        futureLine: priv.futureLine ?? '',
        ...(shareT ? { sharedInputs: { bookTitle: priv.bookTitle ?? '', leave: priv.leave ?? '', take: priv.take ?? '', epilogue: paragraph } } : {}),
      })
      savePriv({ submitted: true })
      setMsg('선생님께 제출했어요.')
    } catch (e) {
      setMsg(`제출하지 못했어요: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card col" style={{ marginTop: 14 }}>
      <div className="kicker">성찰</div>
      {S.reflectionPrompts.map((q, i) => (
        <label key={i} className="col" style={{ gap: 4 }}>
          <span className="dim" style={{ fontSize: 12.5, lineHeight: 1.6 }}>{q}</span>
          {i === 3 && priv.leave && <span style={{ fontSize: 12.5 }}>내려놓고 싶은 것 「{priv.leave ?? '-'}」 · 지키고 싶은 것 「{priv.take ?? '-'}」</span>}
          <textarea rows={2} value={answers[i] ?? ''} onChange={(e) => savePriv({ reflection: { ...answers, [i]: e.target.value } })} />
        </label>
      ))}
      <label className="col" style={{ gap: 4 }}>
        <span className="dim" style={{ fontSize: 12.5 }}>{S.futureLine}</span>
        <input maxLength={60} value={priv.futureLine ?? ''} onChange={(e) => savePriv({ futureLine: e.target.value })} />
      </label>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="primary" onClick={() => exportElementAsImage(cardRef.current, `${scenarioId}-my-epilogue.jpg`)}>내 에필로그 카드 저장</button>
        <button disabled={busy || priv.submitted || !!room.meta?.test} onClick={submit}>{room.meta?.test ? '테스트 방은 제출되지 않아요' : priv.submitted ? '제출함' : '성찰을 선생님께 제출'}</button>
      </div>
      <p className="dim" style={{ fontSize: 11.5, margin: 0 }}>
        {S.submitNote ?? "제출하면 성찰 답과 1년 뒤의 나에게 한 줄이 선생님께 전달됩니다. 옥상에서 쓴 글과 에필로그는 '선생님께 보여 준다'를 골랐을 때만 함께 갑니다."}
      </p>
      {msg && <p style={{ fontSize: 12, margin: 0 }}>{msg}</p>}
    </div>
  )
}

// ───────── 대기실 ─────────
// 캐릭터 고르기 → (개인 프롤로그를 혼자 읽음) → 방장이 이야기 시작.
// 테스트 방에서는 모든 자리가 이미 채워져 있고, 위의 전환 막대로 캐릭터마다 프롤로그를 읽어 볼 수 있다.
function Lobby({ S, room, uid, code, me: meOverride, testBar }) {
  const n = room.meta.playerCount
  const chars = activeChars(S, n)
  const players = room.players ?? {}
  const me = players[uid]
  const myChar = meOverride ?? me?.charId
  const isTest = !!testBar
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showSheet, setShowSheet] = useState(true)
  const [reading, setReading] = useState(false)
  const isHost = room.meta.hostUid === uid
  const withPro = hasPrologue(S)
  const proOf = (cid) => room.prologue?.[cid] ?? {}
  const myPro = myChar ? proOf(myChar) : {}
  const takenBy = (cid) => Object.entries(players).find(([, p]) => p.charId === cid)
  const picked = Object.values(players).filter((p) => p.charId).length
  const ready = Object.keys(players).length === n && picked === n
  const proDone = chars.filter((c) => takenBy(c.id) && proOf(c.id).done).length
  const pick = async (cid) => {
    setErr(null)
    setBusy(true)
    try {
      await claimChar(code, uid, cid, myChar, !!myChar)
      setShowSheet(true)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  const start = () => {
    if (withPro && proDone < picked && !confirm(`아직 프롤로그를 읽는 사람이 있어요 (${proDone}/${picked}). 지금 시작할까요?\n고르지 않은 것은 기본값으로 정해집니다.`)) return
    startTrpg(code, S, room)
  }
  const sheetOk = !withPro || myPro.done
  if (reading && myChar) {
    return (
      <div className="page trpg-page">
        {testBar}
        <PrologueReader key={myChar} S={S} n={n} charId={myChar} data={myPro} code={code} onClose={() => setReading(false)} />
      </div>
    )
  }
  return (
    <div className="page trpg-page">
      <Masthead showBack />
      {testBar}
      <div className="kicker">TRPG · {S.meta.title}</div>
      <h1 className="page-title">{myChar && withPro ? '캐릭터 · 개인 프롤로그' : '캐릭터 고르기'}</h1>
      <div className="page-title-rule" />
      <div className="card row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span>방 코드 <b className="trpg-code">{code}</b> · {Object.keys(players).length}/{n}명 · 캐릭터 {picked}/{n}{withPro ? ` · 프롤로그 ${proDone}/${picked}` : ''}</span>
        <Link to={`/trpg/${room.meta.scenarioId}/${code}?screen=1`} target="_blank" className="dim" style={{ fontSize: 12 }}>모둠 공용 화면 열기 ↗</Link>
      </div>
      {!myChar && (
        <div className="card">
          <strong style={{ fontSize: 13 }}>규칙 세 가지</strong>
          <ol style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>{S.rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
        </div>
      )}
      {myChar ? (
        <>
          {withPro && (
            <div className="trpg-pro-start">
              <MediaThumb S={S} c={charOf(S, myChar, n)} />
              <div style={{ flex: 1 }}>
                <div className="kicker">개인 프롤로그 · 혼자 읽는 이야기</div>
                <strong className="trpg-pro-start-title">{charName(S, myChar)} — 〈{charOf(S, myChar, n).prologue?.title ?? '4시 27분'}〉</strong>
                <p className="dim" style={{ fontSize: 12.5, margin: '4px 0 8px' }}>
                  {myPro.done ? '다 읽었어요. 다시 펼쳐 볼 수 있어요. 다른 사람들이 다 읽으면 이야기가 시작됩니다.' : `본편 전에, 이 캐릭터의 오늘까지를 내 화면에서 한 장씩 넘기며 읽습니다(약 ${S.prologueMinutes ?? 8}분). 중간에 고르고 쓰는 것이 본편과 엔딩에 다시 나옵니다.`}
                </p>
                <button className="primary" onClick={() => setReading(true)}>{myPro.done ? '프롤로그 다시 보기' : myPro.page ? '이어 읽기 →' : '프롤로그 읽기 →'}</button>
              </div>
            </div>
          )}
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{withPro ? '비밀 시트 (요약 카드)' : `내 캐릭터: ${charName(S, myChar)}`}</strong>
              {sheetOk && <button style={{ fontSize: 12 }} onClick={() => setShowSheet((v) => !v)}>{showSheet ? '접기' : '펼치기'}</button>}
            </div>
            {!sheetOk ? (
              <p className="dim" style={{ fontSize: 12.5 }}>프롤로그를 다 읽으면 이야기 속 내용이 요약 카드로 열립니다. 게임 중에도 위의 내 카드를 누르면 다시 볼 수 있어요.</p>
            ) : showSheet && <SecretSheet S={S} id={myChar} n={n} pro={fillPrologue(S, n, room.prologue)} />}
            {!isTest && (!me.swapUsed ? (
              <p className="dim" style={{ fontSize: 12 }}>읽어 보고 불편하면, 이유를 말하지 않고 한 번 바꿀 수 있어요. 아래에서 남은 캐릭터를 고르세요.</p>
            ) : <p className="dim" style={{ fontSize: 12 }}>캐릭터를 한 번 바꿨습니다.</p>)}
          </div>
        </>
      ) : <p className="dim">{chars.length > n ? `${n}인 플레이: 한 명을 고르면 나머지 캐릭터는 대본이 움직입니다. ` : ''}캐릭터 카드를 보고 한 명을 고르세요. 한 캐릭터는 한 사람만 고를 수 있어요(먼저 고른 사람 우선). 비밀은 고른 뒤 내 화면에만 열립니다.</p>}
      {err && <p style={{ color: 'var(--blood-light)', fontSize: 12 }}>{err}</p>}
      {!isTest && (
        <div className="trpg-cards">
          {chars.map((c) => {
            const t = takenBy(c.id)
            const mine = t?.[0] === uid
            const canPick = !t && (!myChar || !me.swapUsed)
            return <PublicCard key={c.id} S={S} c={c} n={n} taken={t ? `${t[1].name}${withPro && proOf(c.id).done ? ' · 읽음' : ''}` : null} mine={mine} disabled={busy || !canPick} onPick={canPick || mine ? () => !mine && pick(c.id) : null} />
          })}
        </div>
      )}
      {isHost ? (
        <button className="primary" disabled={!ready || busy} style={{ width: '100%', marginTop: 12 }} onClick={start}>
          {!ready ? `모두 모이고 캐릭터를 고르면 시작할 수 있어요 (${picked}/${n})` : withPro && proDone < picked ? `이야기 시작하기 → (프롤로그 ${proDone}/${picked}명 읽음)` : '이야기 시작하기 →'}
        </button>
      ) : <p className="dim" style={{ marginTop: 12 }}>{withPro && myChar ? `모두 프롤로그를 읽으면 방장이 이야기를 시작합니다 (${proDone}/${picked})` : '방장이 시작하기를 기다리는 중…'}</p>}
    </div>
  )
}
function MediaThumb({ S, c }) {
  const url = S.mediaUrls?.[c.portrait]
  return url ? <img className="trpg-pro-thumb" src={url} alt="" /> : <span className="trpg-pro-thumb trpg-mycard-ph">{c.name.slice(0, 1)}</span>
}

// ───────── 방 ─────────
export default function TrpgRoomPage() {
  const { scenarioId, code } = useParams()
  const [params, setParams] = useSearchParams()
  const isScreen = params.get('screen') === '1'
  const asParam = params.get('as')
  const navigate = useNavigate()
  const { uid, isAdmin } = useAuth()
  const [S, setS] = useState(null)
  const [loadErr, setLoadErr] = useState(null)
  const { room, error } = useTrpgRoom(code)
  const mine = usePrivate(code, asParam ? `${uid}:${asParam}` : uid ?? 'anon')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [viewScene, setViewScene] = useState(null)
  useEffect(() => {
    loadScenario(scenarioId).then(setS).catch((e) => setLoadErr(e.message))
  }, [scenarioId])

  if (loadErr || error) return <div className="page"><Masthead showBack /><div className="card">{loadErr ?? error}</div></div>
  if (!S || room === undefined) return <div className="page dim">불러오는 중...</div>
  if (!room) return <div className="page"><Masthead showBack /><div className="card">방이 없거나 끝났습니다. <button onClick={() => navigate(`/trpg/${scenarioId}`)}>처음으로</button></div></div>
  const isTest = !!room.meta?.test && (isAdmin || room.meta.hostUid === uid)
  const me = isTest && asParam && room.trpg?.chars?.[asParam] ? asParam : room.players?.[uid]?.charId
  const endTest = async () => {
    if (!confirm('테스트 방을 지우고 나갈까요?')) return
    await deleteRoom(code)
    navigate(`/trpg/${scenarioId}`)
  }
  if (!room.trpg) {
    if (isScreen) return <div className="page trpg-page screen"><h1 className="page-title">{S.meta.title}</h1><p className="dim">모둠이 캐릭터를 고르고 각자 프롤로그를 읽는 중입니다… (방 코드 {code})</p></div>
    if (!room.players?.[uid]) return <div className="page"><Masthead showBack /><div className="card">이 방의 참가자가 아닙니다. <button onClick={() => navigate(`/trpg/${scenarioId}`)}>방 코드로 참가하기</button></div></div>
    const testMe = isTest ? (asParam && room.claims?.[asParam] ? asParam : room.players[uid].charId) : undefined
    return (
      <Lobby key={testMe ?? 'me'} S={S} room={room} uid={uid} code={code} me={testMe}
        testBar={isTest ? <TestBar S={S} room={room} me={testMe} code={code} scenarioId={scenarioId} onPick={(id) => setParams({ as: id })} onEnd={endTest} /> : null} />
    )
  }
  const st = norm(room.trpg)
  const scene = viewScene ?? st.sceneIdx
  return (
    <div className={`page trpg-page ${isScreen ? 'screen' : ''}`}>
      {!isScreen && <Masthead />}
      {room.attention && (
        <div className="trpg-attention"><div><b>선생님을 봐 주세요</b><p className="dim">잠시 멈춥니다.</p></div></div>
      )}
      <div className="trpg-top">
        <div>
          <div className="kicker">TRPG · {S.meta.title}</div>
          <strong className="trpg-scene-name">{S.scenes[st.sceneIdx]?.title}</strong>
        </div>
        <Meters S={S} st={st} />
        {!isScreen && me && <MyCard S={S} st={st} me={me} onOpen={() => setSheetOpen(true)} />}
        {isTest && !isScreen && <TestBar S={S} room={room} me={me} code={code} scenarioId={scenarioId} onPick={(id) => setParams({ as: id })} onEnd={endTest} />}
      </div>
      {!isScreen && me && <MyStrip S={S} st={st} me={me} />}
      <div className="trpg-scene-tabs">
        {S.scenes.map((sc, i) => i <= st.sceneIdx && (
          <button key={sc.id} className={i === scene ? 'on' : ''} onClick={() => setViewScene(i === st.sceneIdx ? null : i)}>{sc.tab ?? sc.place ?? (sc.id === 'final' ? '종' : '프롤로그')}</button>
        ))}
      </div>
      <ScriptLog S={S} st={st} room={room} mode={isScreen ? 'screen' : 'player'} sceneIdx={scene} me={me} />
      {st.ended ? (
        <EndingView key={me} S={S} st={st} room={room} uid={uid} me={me} code={code} mine={mine} scenarioId={scenarioId} isScreen={isScreen} />
      ) : isScreen ? (
        <ScreenStatus S={S} st={st} />
      ) : me ? (
        <ActionPanel key={me} S={S} st={st} room={room} uid={uid} me={me} code={code} mine={mine} />
      ) : <p className="dim">관전 중입니다.</p>}
      {st.ended && room.meta.hostUid === uid && room.meta.status !== 'ended' && (
        <button style={{ marginTop: 10, fontSize: 12 }} onClick={() => finishRoom(code)}>이 모둠의 이야기를 마칩니다</button>
      )}
      {sheetOpen && me && (
        <div className="modal-overlay" onClick={() => setSheetOpen(false)}>
          <div className="modal-panel" style={{ maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <SecretSheet S={S} id={me} n={st.n} st={st} />
            <FaceChooser S={S} st={st} me={me} code={code} room={room} />
            <button onClick={() => setSheetOpen(false)} style={{ marginTop: 10 }}>닫기</button>
          </div>
        </div>
      )}
    </div>
  )
}

// 관리자 테스트 방 — 아무 캐릭터나 되어 보기. 자리마다 새 탭으로 열면 여러 명이 접속한 것처럼 실시간으로 함께 움직인다.
function TestBar({ S, room, me, code, scenarioId, onPick, onEnd }) {
  const seats = Object.values(room.players ?? {}).filter((p) => p.charId)
  const base = `${window.location.origin}${window.location.pathname}#/trpg/${scenarioId}/${code}`
  return (
    <div className="trpg-testbar">
      <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13 }}>테스트 플레이 · 방 {code} · {seats.length}인</strong>
        <span className="row" style={{ gap: 6 }}>
          <a href={`${base}?screen=1`} target="_blank" rel="noopener noreferrer"><button style={{ fontSize: 11.5 }}>공용 화면 ↗</button></a>
          <button style={{ fontSize: 11.5, color: 'var(--blood-light)' }} onClick={onEnd}>테스트 끝내기</button>
        </span>
      </div>
      <div className="dim" style={{ fontSize: 11, margin: '2px 0 5px' }}>이름을 누르면 그 캐릭터의 화면이 됩니다 · ↗ 새 탭으로 열면 여러 명이 접속한 것처럼 함께 움직여요 · ● 지금 할 일이 있는 사람{room.trpg ? '' : '(프롤로그를 아직 안 읽음)'}</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {seats.map((p) => (
          <span key={p.charId} className="row" style={{ gap: 2 }}>
            <button className={`trpg-opt small ${me === p.charId ? 'on' : ''}`} style={{ fontSize: 12, padding: '3px 10px' }} onClick={() => onPick(p.charId)}>
              {charName(S, p.charId)}{(room.trpg ? room.trpg.active && waitingOn(S, room, p.charId) : !room.prologue?.[p.charId]?.done) ? ' ●' : ''}
            </button>
            <a href={`${base}?as=${p.charId}`} target="_blank" rel="noopener noreferrer" title="새 탭으로 열기" style={{ fontSize: 11, color: 'var(--ink-dim)', textDecoration: 'none' }}>↗</a>
          </span>
        ))}
      </div>
    </div>
  )
}
// 이 캐릭터가 지금 무언가 해야 하는지(투표·입력·주사위 등) — 전환 막대에 ●로 표시
function waitingOn(S, room, id) {
  const st = norm(room.trpg)
  const a = st.active
  if (st.pending) return st.pending.by === id
  if (!a) return false
  if (isNpc(st, id)) return false
  if (a.t === 'input') return writersOf(S, st, getBeat(S, a.path)).includes(id) && !a.done?.[id]
  if (a.t === 'finalInput') return !a.done?.[id]
  if (a.t === 'poll') return !a.votes?.[id]
  if (a.t === 'vote') return !a.votes?.[id]
  if (a.t === 'check') return a.rollers?.[id]?.state === 'wait'
  if (a.t === 'confess') return !a.decided?.[id] && !st.chars[id]?.confessed
  if (a.t === 'choice' || a.t === 'designate') {
    const b = getBeat(S, a.path)
    return chooserOf(S, st, b) === id
  }
  return false
}

function FaceChooser({ S, st, me, code, room }) {
  const c = charOf(S, me, st.n)
  if (!c.faceChoice || !st.chars[me]?.confessed || st.chars[me].faceIdx != null) return null
  return (
    <div className="card col" style={{ marginTop: 8 }}>
      <strong style={{ fontSize: 13 }}>고백했습니다. 맨얼굴 특기를 하나 고르세요.</strong>
      {c.faceChoice.map((f, i) => <button key={i} onClick={() => dispatch(code, S, room, { type: 'chooseFace', by: me, idx: i })}>「{f.name}」 {f.text}</button>)}
    </div>
  )
}

// 상단 고정 — 내 캐릭터 얼굴과 판정에 쓰는 능력치 숫자. 누르면 비밀 시트가 열린다.
// 지목 단계에 [우리 모두] 버튼을 두지 않는다(정답 힌트가 됨). 예전 JSON 안내 문구에 남은 해당 문장도 화면에서 뺀다.
// 전원을 고르면 엔진이 'all'로 처리한다.
function guideNoAll(guide, label) {
  if (!guide) return '시간을 멈춘 사람을 고르세요. 한 명이어도, 여러 명이어도 됩니다.'
  const kept = guide.split(/(?<=\.)\s+/).filter((x) => !x.includes(`[${label}]`))
  return kept.join(' ') + ' 한 명이어도, 여러 명이어도 됩니다.'
}

function MyCard({ S, st, me, onOpen }) {
  const c = charOf(S, me, st.n)
  const url = S.mediaUrls?.[c.portrait]
  const tired = !!st.chars[me]?.statuses?.tired
  return (
    <button className="trpg-mycard" onClick={onOpen} title="내 비밀 시트 보기">
      {url ? <img src={url} alt="" /> : <span className="trpg-mycard-ph">{c.name.slice(0, 1)}</span>}
      <span className="trpg-mycard-body">
        <span className="trpg-mycard-name">{c.name} <span className="dim">· 내 시트</span></span>
        <span className="trpg-mycard-stats">
          {S.stats.map((s) => <span key={s.id}>{s.name} <b>{c.stats[s.id]}</b></span>)}
        </span>
        {tired && <span className="trpg-mycard-note">지침: 다음 판정 −1</span>}
      </span>
    </button>
  )
}

function MyStrip({ S, st, me }) {
  const ab = abilityOf(S, st, me, st.n)
  const left = abilityLeft(S, st, me, st.n)
  const cs = st.chars[me] ?? {}
  return (
    <div className="trpg-strip">
      <span>{cs.confessed ? '맨얼굴' : '가면'} 특기 {ab ? `「${ab.name}」${left === Infinity ? '' : ` ${left}회`}` : '(고르기 전)'}</span>
      {Object.keys(cs.statuses ?? {}).map((k) => <span key={k} className="pill pill-muted">{S.statuses[k]?.name}</span>)}
      {cs.confessed && <span className="pill pill-solid">고백함</span>}
    </div>
  )
}

function ScreenStatus({ S, st }) {
  const a = st.active
  if (st.pending) return <p className="trpg-guide">{charName(S, st.pending.by)}이(가) 불빛을 지킬지 정하는 중…</p>
  if (!a) return null
  const b = getBeat(S, a.path)
  const decider = chooserOf(S, st, b)
  const text = {
    pause: b.label ?? '계속하려면 아무나 다음을 누르세요',
    sceneEnd: '다음 장소로 갈 준비가 되면 누구든 눌러 주세요',
    choice: `결정권자 ${charName(S, decider)}이(가) 고릅니다 — ${b.prompt}`,
    check: '주사위를 굴립니다 — 각자 화면을 보세요',
    input: '각자 자기 화면에 적습니다',
    skippable: b.guide,
    confess: '고백 기회 — 말하고 싶은 사람만. 아무도 재촉하지 않습니다.',
    designate: `답안 작성자 ${charName(S, decider)} — ${b.prompt}`,
    vote: '비밀 투표 중',
    poll: `각자 자기 화면에서 고릅니다 — ${b.prompt}`,
    finalInput: '역할 카드를 내려놓고, 나로서 적습니다',
  }[a.t]
  return (
    <div className="trpg-screen-status">
      {a.choiceOpts}
      <p>{text}</p>
      {a.t === 'choice' && <ol>{b.options.map((o) => <li key={o.id}>{o.label}</li>)}</ol>}
      {a.t === 'check' && Object.entries(a.rollers).map(([id, r]) => r.state === 'rolled' && <RollLine key={id} S={S} r={r} name={charName(S, id)} />)}
    </div>
  )
}
