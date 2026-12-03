import { useState } from 'react'
import { charOf, MAX_INPUT, clean } from './engine.js'
import { savePrologue } from './store.js'

// 개인 프롤로그 — 내 화면에서 혼자 한 장씩 넘겨 읽는다.
// 한 장 안에서는 앞에서부터 읽어 내려가다가, 고르기·쓰기가 나오면 거기서 멈추고 답하면 이어진다.
// 고른 것·쓴 것은 바로 방에 저장되어(prologue/{charId}) 본편 대사와 엔딩에 다시 나온다.
export default function PrologueReader({ S, n, charId, data, code, onClose, readOnly }) {
  const c = charOf(S, charId, n)
  const pages = c.prologue?.pages ?? []
  const answers = data.answers ?? {}
  const [page, setPage] = useState(Math.min(data.done ? 0 : data.page ?? 0, Math.max(0, pages.length - 1)))
  const [drafts, setDrafts] = useState({})
  const [editing, setEditing] = useState({})
  const [busy, setBusy] = useState(false)
  const pg = pages[page]
  // 장마다 미디어 id 하나 또는 여러 개(이미지·영상). 올리지 않은 것은 보이지 않는다.
  const pm = c.prologue?.media?.[page]
  const mids = (Array.isArray(pm) ? pm : pm ? [pm] : []).filter((id) => S.mediaUrls?.[id])

  const answer = async (key, v) => {
    if (readOnly) return
    setBusy(true)
    try {
      await savePrologue(code, charId, { [`answers/${key}`]: v })
      setEditing((e) => ({ ...e, [key]: false }))
    } finally {
      setBusy(false)
    }
  }
  const go = async (to) => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (to >= pages.length) {
      if (!readOnly) await savePrologue(code, charId, { done: true, page: 0 })
      onClose()
      return
    }
    setPage(to)
    if (!data.done && !readOnly) savePrologue(code, charId, { page: to })
  }

  // 이 장에서 보여 줄 블록: 아직 답하지 않은 고르기·쓰기까지만
  const shown = []
  let blocked = false
  for (const b of pg?.blocks ?? []) {
    shown.push(b)
    if ((b.t === 'choice' || b.t === 'input') && (answers[b.key] == null || editing[b.key])) {
      blocked = true
      break
    }
  }
  const last = page === pages.length - 1

  return (
    <div className="trpg-pro">
      <div className="trpg-pro-head">
        <span className="kicker">{c.name} · 〈{c.prologue?.title ?? '개인 프롤로그'}〉</span>
        <span className="dim" style={{ fontSize: 12 }}>{page + 1} / {pages.length}</span>
        <button style={{ fontSize: 11.5, marginLeft: 'auto' }} onClick={onClose}>{data.done ? '닫기' : '잠시 닫기'}</button>
      </div>
      <div className="trpg-pro-progress"><span style={{ width: `${((page + 1) / pages.length) * 100}%` }} /></div>
      {mids.map((id) => (S.media?.[id]?.kind === 'video'
        ? <video key={id} className="trpg-pro-img" src={S.mediaUrls[id]} autoPlay muted loop playsInline />
        : <img key={id} className="trpg-pro-img" src={S.mediaUrls[id]} alt="" />))}
      <h2 className="trpg-pro-title">{pg?.title}</h2>
      <div className="trpg-pro-body">
        {shown.map((b, i) => {
          if (b.t === 'p') return <p key={i} className={`trpg-pro-p ${b.em ? 'em' : ''}`}>{b.text}</p>
          if (b.t === 'choice') {
            const v = answers[b.key]
            if (v != null && !editing[b.key]) {
              const o = b.options.find((x) => x.id === v)
              return (
                <div key={i} className="trpg-pro-picked">
                  <p className="trpg-pro-p">{o?.text}</p>
                  {!data.done && <button className="trpg-pro-redo" onClick={() => setEditing((e) => ({ ...e, [b.key]: true }))}>다시 고르기</button>}
                </div>
              )
            }
            return (
              <div key={i} className="trpg-pro-ask">
                <p className="trpg-pro-q">{b.prompt}</p>
                {b.options.map((o) => (
                  <button key={o.id} className={`trpg-pro-opt ${v === o.id ? 'on' : ''}`} disabled={busy} onClick={() => answer(b.key, o.id)}>{o.text}</button>
                ))}
              </div>
            )
          }
          if (b.t === 'input') {
            const v = answers[b.key]
            const max = Math.min(b.max ?? MAX_INPUT, MAX_INPUT)
            if (v != null && !editing[b.key]) {
              return (
                <div key={i} className="trpg-pro-picked">
                  <p className="trpg-pro-quote">「{v}」</p>
                  {!data.done && <button className="trpg-pro-redo" onClick={() => { setDrafts((d) => ({ ...d, [b.key]: v })); setEditing((e) => ({ ...e, [b.key]: true })) }}>고쳐 쓰기</button>}
                </div>
              )
            }
            const d = drafts[b.key] ?? ''
            return (
              <div key={i} className="trpg-pro-ask">
                <p className="trpg-pro-q">✍ {b.prompt}</p>
                {b.hint && <p className="dim" style={{ fontSize: 12, margin: '0 0 6px' }}>{b.hint}</p>}
                <div className="row" style={{ gap: 6 }}>
                  <input maxLength={max} value={d} placeholder={b.placeholder ?? ''} onChange={(e) => setDrafts((x) => ({ ...x, [b.key]: e.target.value }))} style={{ flex: 1 }} />
                  <button className="primary" disabled={busy} onClick={() => answer(b.key, clean(d).slice(0, max) || b.default || '')}>적었어요</button>
                </div>
                <p className="dim" style={{ fontSize: 11, margin: '4px 0 0' }}>{max}자 이내 · 비워 두면 「{b.default}」로 정해져요.{b.note ? ` ${b.note}` : ''}</p>
              </div>
            )
          }
          return null
        })}
      </div>
      <div className="row trpg-pro-nav">
        {page > 0 && <button onClick={() => go(page - 1)}>← 앞 장</button>}
        <button className="primary" style={{ marginLeft: 'auto' }} disabled={blocked || busy} onClick={() => go(page + 1)}>
          {blocked ? '고르거나 적으면 넘어갑니다' : last ? (data.done ? '닫기' : '프롤로그 마치기') : '다음 장 →'}
        </button>
      </div>
    </div>
  )
}
