import { useState } from 'react'
import { uploadScenarioMedia, deleteScenarioMedia } from '../firebase/mediaApi.js'

// 관리자 '플레이형 편집' 공용 부품 — 미디어 슬롯, 제자리 편집 글, 경로로 값 바꾸기.

// 놓친 장면 미디어 슬롯 — 플레이 화면과 같은 자리에서 실제 플레이어로 보여 주고,
// 그 아래 가는 줄에서 업로드/교체/삭제한다. 업로드 즉시 Storage에 올리고 Firestore
// mediaUrls에 반영하므로, '변경사항 저장'을 누르지 않아도 올린 파일은 사라지지 않는다.
export function MediaSlot({ scenarioId, fileName, kind, label, mediaUrls, onUrlChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!fileName) return null
  const url = mediaUrls?.[fileName]
  const accept = kind === 'video' ? 'video/*' : kind === 'audio' ? 'audio/*' : 'image/*'

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const newUrl = await uploadScenarioMedia(scenarioId, fileName, file)
      await onUrlChange(fileName, newUrl)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteScenarioMedia(scenarioId, fileName)
      await onUrlChange(fileName, null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const frame = { width: '100%', borderRadius: 'var(--radius)', border: '1px solid var(--line)', display: 'block' }
  return (
    <div>
      {url &&
        (kind === 'video' ? (
          <video controls src={url} style={{ ...frame, background: '#000' }} />
        ) : kind === 'audio' ? (
          <audio controls src={url} style={{ width: '100%', display: 'block' }} />
        ) : (
          <img src={url} alt="" style={frame} />
        ))}
      {url ? (
        <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
          <span className="pill pill-solid">{label}</span>
          <code style={{ fontSize: 11, color: 'var(--ink-dim)' }}>{fileName}</code>
          <label className="row" style={{ fontSize: 11, gap: 4 }}>
            <span className="dim">교체:</span>
            <input type="file" accept={accept} onChange={handleFile} disabled={busy} style={{ fontSize: 11 }} />
          </label>
          <button onClick={handleDelete} disabled={busy} style={{ fontSize: 11, padding: '3px 8px', color: 'var(--blood-light)' }}>
            삭제
          </button>
          {busy && <span style={{ fontSize: 11, color: 'var(--gold-light)' }}>업로드 중...</span>}
        </div>
      ) : (
        <label
          className="row"
          style={{
            gap: 8, alignItems: 'center', flexWrap: 'wrap', cursor: 'pointer',
            border: '1px dashed rgba(201,162,39,.45)', borderRadius: 'var(--radius)', padding: '9px 12px',
          }}
        >
          <span className="pill pill-muted">{label}</span>
          <code style={{ fontSize: 11, color: 'var(--ink-dim)' }}>{fileName}</code>
          <input type="file" accept={accept} onChange={handleFile} disabled={busy} style={{ fontSize: 11 }} />
          {busy && <span style={{ fontSize: 11, color: 'var(--gold-light)' }}>업로드 중...</span>}
        </label>
      )}
      {error && <p style={{ color: 'var(--blood-light)', fontSize: 11, margin: '4px 0 0' }}>{error}</p>}
    </div>
  )
}

// 플레이 화면과 같은 문단처럼 보이다가, 편집 모드에서만 점선 입력칸이 되는 글.
export function EditableText({ value, onChange, editMode, fontSize = 14, dim, placeholder }) {
  if (!editMode) {
    return (
      <p className={dim ? 'dim' : undefined} style={{ margin: 0, fontSize, lineHeight: 1.85, whiteSpace: 'pre-wrap' }}>
        {value || placeholder}
      </p>
    )
  }
  const rows = Math.max(2, Math.ceil(String(value ?? '').length / 55))
  return (
    <textarea
      value={value ?? ''}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,.03)',
        border: '1px dashed rgba(201,162,39,.45)', borderRadius: 6, color: 'inherit',
        fontFamily: 'inherit', fontSize, lineHeight: 1.8, padding: '6px 9px', resize: 'vertical',
        opacity: dim ? 0.8 : 1,
      }}
    />
  )
}

// 이름·라벨처럼 한 줄짜리 글의 제자리 편집.
export function EditableLine({ value, onChange, editMode, style, placeholder }) {
  if (!editMode) return <span style={style}>{value || placeholder}</span>
  return (
    <input
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        background: 'rgba(255,255,255,.03)', border: '1px dashed rgba(201,162,39,.45)', borderRadius: 4,
        color: 'inherit', fontFamily: 'inherit', padding: '2px 7px', ...style,
      }}
    />
  )
}

// 경로(['scenes', 0, 'beats', 3, 'text'])로 깊은 값을 바꾼 사본을 돌려준다.
export function setIn(obj, path, value) {
  const copy = JSON.parse(JSON.stringify(obj))
  let o = copy
  for (let i = 0; i < path.length - 1; i++) o = o[path[i]] ??= typeof path[i + 1] === 'number' ? [] : {}
  o[path[path.length - 1]] = value
  return copy
}

