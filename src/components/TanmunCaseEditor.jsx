// 탐문 수사 2.0 관리자 편집 — 장소 그림·블러 사본·단서 이미지·인물 사진 업로드와
// 그림 위에 끌어서 핫스팟 위치를 정하는 도구. 나머지는 JSON 칸으로 고친다.
import { useRef, useState } from 'react'
import { MediaSlot } from './AdminEditParts.jsx'

function JsonBox({ label, value, onChange, rows = 10 }) {
  const [text, setText] = useState(() => JSON.stringify(value ?? null, null, 2))
  const [err, setErr] = useState(null)
  return (
    <div className="col" style={{ gap: 4 }}>
      {label && <label className="dim" style={{ fontSize: 12 }}>{label}</label>}
      <textarea
        rows={rows}
        value={text}
        style={{ fontFamily: 'monospace', fontSize: 12 }}
        onChange={(e) => {
          setText(e.target.value)
          try {
            onChange(JSON.parse(e.target.value))
            setErr(null)
          } catch (x) {
            setErr('JSON 형식 오류: ' + x.message)
          }
        }}
      />
      {err && <span style={{ color: 'var(--blood-light)', fontSize: 11 }}>{err}</span>}
    </div>
  )
}

const r3 = (n) => Math.round(n * 1000) / 1000

function HotspotPlacer({ location, imageUrl, onChange }) {
  const [sel, setSel] = useState(location.hotspots?.[0]?.id ?? null)
  const [drag, setDrag] = useState(null) // {x0,y0,x1,y1}
  const boxRef = useRef(null)
  const pos = (e) => {
    const b = boxRef.current.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) }
  }
  const finish = () => {
    if (!drag || !sel) return setDrag(null)
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1)
    const w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0)
    setDrag(null)
    if (w < 0.01 || h < 0.01) return
    onChange({ ...location, hotspots: location.hotspots.map((hs) => (hs.id === sel ? { ...hs, rect: { x: r3(x), y: r3(y), w: r3(w), h: r3(h) } } : hs)) })
  }
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        {(location.hotspots ?? []).map((h) => (
          <button key={h.id} onClick={() => setSel(h.id)} style={{ fontSize: 11, padding: '2px 8px', borderColor: sel === h.id ? 'var(--gold)' : undefined }}>
            {h.label}
          </button>
        ))}
      </div>
      <p className="dim" style={{ margin: 0, fontSize: 11 }}>핫스팟을 고른 뒤 그림 위를 끌어 위치를 정하세요. 바뀐 위치는 '변경사항 저장'을 눌러야 저장됩니다.</p>
      <div
        ref={boxRef}
        style={{ position: 'relative', userSelect: 'none', cursor: 'crosshair', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--line)' }}
        onMouseDown={(e) => { const p = pos(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }) }}
        onMouseMove={(e) => { if (drag) { const p = pos(e); setDrag((d) => ({ ...d, x1: p.x, y1: p.y })) } }}
        onMouseUp={finish}
        onMouseLeave={() => drag && finish()}
      >
        {imageUrl ? <img src={imageUrl} alt="" draggable={false} style={{ width: '100%', display: 'block' }} /> : <div style={{ aspectRatio: '16 / 9', background: '#222' }} />}
        {(location.hotspots ?? []).map((h) => (
          <div key={h.id} style={{
            position: 'absolute', left: `${h.rect.x * 100}%`, top: `${h.rect.y * 100}%`, width: `${h.rect.w * 100}%`, height: `${h.rect.h * 100}%`,
            border: `2px solid ${h.id === sel ? 'var(--gold-light)' : 'rgba(255,255,255,.5)'}`, background: h.id === sel ? 'rgba(201,162,39,.2)' : 'rgba(0,0,0,.2)', pointerEvents: 'none',
          }}>
            <span style={{ fontSize: 10, background: 'rgba(0,0,0,.7)', color: '#fff', padding: '0 4px' }}>{h.label}</span>
          </div>
        ))}
        {drag && (
          <div style={{
            position: 'absolute', left: `${Math.min(drag.x0, drag.x1) * 100}%`, top: `${Math.min(drag.y0, drag.y1) * 100}%`,
            width: `${Math.abs(drag.x1 - drag.x0) * 100}%`, height: `${Math.abs(drag.y1 - drag.y0) * 100}%`, border: '2px dashed var(--gold-light)', pointerEvents: 'none',
          }} />
        )}
      </div>
    </div>
  )
}

export default function TanmunCaseEditor({ draft, onChange, onMediaUrlChange }) {
  const media = draft.mediaUrls ?? {}
  const slot = (fileName, label) => (
    <MediaSlot key={fileName} scenarioId={draft.scenarioId} mediaUrls={media} onUrlChange={onMediaUrlChange} kind="image" label={label} fileName={fileName} />
  )
  const setLocation = (i, loc) => onChange({ ...draft, locations: draft.locations.map((l, j) => (j === i ? loc : l)) })
  const num = (key, fallback) => (
    <label className="col" style={{ gap: 2, fontSize: 12 }}>
      <span className="dim">{key}</span>
      <input type="number" value={draft[key] ?? fallback} onChange={(e) => onChange({ ...draft, [key]: Number(e.target.value) || fallback })} style={{ width: 90 }} />
    </label>
  )

  return (
    <>
      <h2 className="page-title" style={{ fontSize: 18 }}>탐문 2.0 설정 — 블러·질문 수</h2>
      <div className="card col" style={{ marginBottom: 20 }}>
        <label className="row" style={{ gap: 8, fontSize: 13 }}>
          민감 장면 블러
          <select value={draft.blurMode ?? 'always'} onChange={(e) => onChange({ ...draft, blurMode: e.target.value })}>
            <option value="always">항상 블러 (학생이 풀 수 없음)</option>
            <option value="tap">눌러서 보기</option>
            <option value="off">블러 없음</option>
          </select>
        </label>
        <label className="col" style={{ gap: 2, fontSize: 12 }}>
          <span className="dim">시작 화면 경고 문구 (contentWarning)</span>
          <input value={draft.contentWarning ?? ''} onChange={(e) => onChange({ ...draft, contentWarning: e.target.value })} />
        </label>
        <label className="col" style={{ gap: 2, fontSize: 12 }}>
          <span className="dim">결과 화면 도움 안내 (helpNotice, 비우면 안 보임)</span>
          <input value={draft.helpNotice ?? ''} onChange={(e) => onChange({ ...draft, helpNotice: e.target.value || undefined })} />
        </label>
        <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
          {num('questionLimitPerSuspect', 8)}
          {num('questionCap', 24)}
          {num('hintCost', 2)}
          {num('wrongAttemptPenalty', 4)}
        </div>
        <JsonBox label="신뢰도 규칙 (trustRules)" value={draft.trustRules} rows={4} onChange={(v) => onChange({ ...draft, trustRules: v })} />
        <JsonBox label="등급 (grades)" value={draft.grades} rows={6} onChange={(v) => onChange({ ...draft, grades: v })} />
      </div>

      <h2 className="page-title" style={{ fontSize: 18 }}>사건 배정 브리핑</h2>
      <div className="card col" style={{ marginBottom: 20 }}>
        <JsonBox value={draft.briefing} rows={10} onChange={(v) => onChange({ ...draft, briefing: v })} />
      </div>

      <h2 className="page-title" style={{ fontSize: 18 }}>장소 그림 · 핫스팟 위치</h2>
      <div className="card col" style={{ marginBottom: 20, gap: 18 }}>
        {(draft.locations ?? []).map((loc, i) => (
          <div key={loc.id} className="col" style={{ gap: 8 }}>
            <strong style={{ fontSize: 14 }}>{loc.name}{loc.sensitive ? ' · 민감 장면' : ''}</strong>
            {slot(loc.image, `장소 그림 · ${loc.name}`)}
            {loc.sensitive && loc.imageBlur && slot(loc.imageBlur, `블러 사본 · ${loc.name} (항상 블러일 때 원본 대신 보여 줌)`)}
            <HotspotPlacer location={loc} imageUrl={media[loc.image]} onChange={(next) => setLocation(i, next)} />
          </div>
        ))}
        <JsonBox key={JSON.stringify(draft.locations?.map((l) => l.hotspots.map((h) => h.rect)))} label="장소 (locations)" value={draft.locations} rows={14} onChange={(v) => onChange({ ...draft, locations: v })} />
      </div>

      <h2 className="page-title" style={{ fontSize: 18 }}>단서 · 퍼즐</h2>
      <div className="card col" style={{ marginBottom: 20 }}>
        <JsonBox label="단서 (clues)" value={draft.clues} rows={14} onChange={(v) => onChange({ ...draft, clues: v })} />
        {(draft.clues ?? []).filter((c) => c.image).flatMap((c) => [
          slot(c.image, `단서 이미지 · ${c.title}`),
          ...(c.sensitive ? [slot(c.image.replace(/(\.\w+)$/, '_blur$1'), `블러 사본 · ${c.title}`)] : []),
        ])}
        <JsonBox label="퍼즐 (puzzles)" value={draft.puzzles} rows={12} onChange={(v) => onChange({ ...draft, puzzles: v })} />
      </div>

      <h2 className="page-title" style={{ fontSize: 18 }}>용의자 (심문)</h2>
      <div className="card col" style={{ marginBottom: 20 }}>
        <p className="dim" style={{ margin: 0, fontSize: 11, lineHeight: 1.6 }}>
          secrets[].unlock — clues(그 단서를 이 사람에게 모두 내밀었음), anyClues(하나라도), minTrust(신뢰도 이상), requires(앞 비밀이 먼저 열림). 모두 "그리고"로 묶입니다.
          volunteer: true면 신뢰도 80 이상일 때 묻지 않아도 스스로 꺼냅니다. lies[].brokenBy 단서를 내밀면 모순으로 기록됩니다.
        </p>
        {(draft.suspects ?? []).filter((s) => s.portrait).map((s) => slot(s.portrait, `인물 사진 · ${s.name}`))}
        <JsonBox label="용의자 (suspects)" value={draft.suspects} rows={20} onChange={(v) => onChange({ ...draft, suspects: v })} />
      </div>
    </>
  )
}
