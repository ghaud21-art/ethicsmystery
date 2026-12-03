import { useState } from 'react'
import Masthead from '../components/Masthead.jsx'
import { updateScenarioFields } from '../firebase/scenariosApi.js'
import { MediaSlot, EditableText, EditableLine, setIn } from '../components/AdminEditParts.jsx'
import { epilogueMediaId } from './engine.js'
import './trpg.css'

// TRPG 플레이형 편집 — 학생이 보는 화면(소개 → 캐릭터 → 장면 대본 → 엔딩 → 개인 에필로그)과 같은 모양으로
// 보여 주고, 점선 칸의 글을 그 자리에서 고친다. 미디어 자리에 파일을 올리면 즉시 저장된다.
// 대본의 구조(분기·판정 조건·효과)는 회색 꼬리표로 보여 주며, 구조 자체는 'JSON 편집'에서 바꾼다.

const ROOF_MODE = { first: '결정권자가 먼저 말하기', all: '돌아가며 모두', volunteer: '원하는 사람만' }
const WHEN = {
  vote: (v) => (v === 'no' ? '종을 울리지 않기로 투표' : '종을 울리기로 투표'),
  designate: (v) => ({ wrong: '지목이 틀렸을 때', all: '[우리 모두]를 제출', right: '지목이 맞았을 때' }[v] ?? `지목 ${v}`),
  confessRatio: (v) => ({ all: '전원이 고백', half: '절반 이상 고백', low: '고백이 절반 미만', '<half': '고백이 절반 미만' }[v] ?? `고백 ${v}`),
}

export default function TrpgPlayEditor({ draft, original, onChange, onSave, busy, saved, error }) {
  const isDirty = JSON.stringify(draft) !== JSON.stringify(original)
  const counts = draft.meta?.supportedPlayerCounts ?? [5]
  const [sec, setSec] = useState('info')
  const [n, setN] = useState(counts[counts.length - 1])
  const [ci, setCi] = useState(0)
  const [pv, setPv] = useState('base')
  const mediaUrls = draft.mediaUrls ?? {}
  const media = draft.media ?? {}
  const chars = draft.characters ?? []
  const activeIds = chars.filter((c) => (c.minPlayers ?? 0) <= n).map((c) => c.id)
  const nameOf = (id) => chars.find((c) => c.id === id)?.name ?? id
  const statName = (id) => draft.stats?.find((s) => s.id === id)?.name ?? id
  const meterName = (id) => draft.meters?.find((m) => m.id === id)?.name ?? id
  const ep = draft.epilogue ?? {}
  const school = Object.keys(draft.world ?? {}).length > 0

  // ───── 값 읽고 쓰기 ─────
  const get = (path) => path.reduce((o, k) => o?.[k], draft)
  const set = (path) => (v) => onChange(setIn(draft, path, v))
  const T = (path, props = {}) => <EditableText editMode value={get(path)} onChange={set(path)} {...props} />
  const L = (path, style = {}, placeholder) => (
    <EditableLine editMode value={get(path)} onChange={set(path)} placeholder={placeholder} style={{ width: '100%', boxSizing: 'border-box', ...style }} />
  )
  const Num = (path, { min = 0, max = 99, width = 64 } = {}) => (
    <input type="number" min={min} max={max} value={get(path) ?? ''} style={{ width, fontSize: 12 }}
      onChange={(e) => onChange(setIn(draft, path, e.target.value === '' ? 0 : Number(e.target.value)))} />
  )
  const listOp = (path, fn) => onChange(setIn(draft, path, fn([...(get(path) ?? [])])))
  const lab = (t) => <div className="dim" style={{ fontSize: 11, margin: '8px 0 2px' }}>{t}</div>
  const tag = (t, tone) => <span className={`trpg-ed-tag ${tone ?? ''}`}>{t}</span>

  // ───── 미디어 ─────
  const handleMediaUrlChange = async (fileName, url) => {
    const next = { ...mediaUrls }
    if (url) next[fileName] = url
    else delete next[fileName]
    await updateScenarioFields(draft.scenarioId, { mediaUrls: next })
    onChange({ ...draft, mediaUrls: next })
  }
  const slot = (id, extra) => id && (
    <MediaSlot key={id} scenarioId={draft.scenarioId} mediaUrls={mediaUrls} onUrlChange={handleMediaUrlChange}
      kind={media[id]?.kind === 'video' ? 'video' : 'image'} label={`${id} · ${extra ?? media[id]?.label ?? ''}`} fileName={id} />
  )
  const toggle = async (key, value) => {
    await updateScenarioFields(draft.scenarioId, { [key]: value })
    onChange({ ...draft, [key]: value })
  }

  // ───── 구조 설명 꼬리표 ─────
  const fxText = (list) => (list ?? []).map((fx) => {
    if (fx.v) return `${meterName(fx.v)} ${fx.d > 0 ? '+' : '−'}${Math.abs(fx.d)}`
    if (fx.flag === 'unsolved') return `'${fx.add}' 미해결로 남김`
    if (fx.flag) return `${fx.flag} 기억`
    if (fx.status) return `상태 '${draft.statuses?.[fx.status]?.name ?? fx.status}'`
    if (fx.broadcast) return fx.broadcast === 'target' ? '지목된 사람이 방송함' : '방송함'
    if (fx.expose) return `${nameOf(fx.expose)}의 비밀이 드러남(들킴)`
    if (fx.confess) return `${nameOf(fx.confess)}이(가) 판정 없이 고백`
    if (fx.spendMask) return `${nameOf(fx.spendMask)}의 가면 특기 1회 소모`
    return JSON.stringify(fx)
  }).join(' · ')
  const condText = (c) => {
    if (!c) return null
    const parts = []
    if (c.light) parts.push(`불빛 ${c.light[0]}~${c.light[1]}일 때`)
    if (c.flag) parts.push(`${c.flag}일 때`)
    if (c.confessed) parts.push(`${nameOf(c.confessed)}이(가) 고백했을 때`)
    if (c.choice) parts.push(`${c.choice[0]}에서 ${c.choice[1]}를 골랐을 때`)
    if (c.has) parts.push(`${nameOf(c.has)}이(가) 있을 때(인원)`)
    if (c.pro) parts.push(`${nameOf(c.pro[0])}이(가) 프롤로그 ${c.pro[1]}에서 ${c.pro[2]}를 골랐을 때`)
    if (c.m) for (const [k, [lo, hi]] of Object.entries(c.m)) parts.push(`${meterName(k)} ${lo}~${hi}`)
    if (c.eq) parts.push(`${c.eq[0]} = ${c.eq[1]}`)
    if (c.n) parts.push(`${c.n}인`)
    if (c.npc != null) parts.push(c.npc === true ? '1인(동반자 있음)' : c.npc === false ? '동반자 없음' : `${nameOf(c.npc)}이(가) 동반자(대본)일 때`)
    const who = (v) => (v === 'all' ? '모두' : v === '$me' ? '자기' : nameOf(v))
    if (c.self) parts.push(`${who(c.self)} 스스로 고백`)
    if (c.known) parts.push(`${who(c.known)} 비밀 공개(고백 또는 들킴)`)
    if (c.humanSelf) parts.push('플레이어가 스스로 고백')
    if (c.input) parts.push(`'${c.input}' 글이 있을 때`)
    if (c.poll) parts.push(`${c.poll[0]} 결과 '${c.poll[1]}'`)
    if (c.split) parts.push(`${c.split} 답이 끝내 갈림`)
    if (c.final) parts.push(`${c.final[0]}에서 모두 '${c.final[1]}'`)
    if (c.mutual) parts.push(`${c.mutual}에서 서로를 지목`)
    if (c.not) parts.push(`아님(${condText(c.not)})`)
    if (c.any) parts.push(`다음 중 하나(${c.any.map(condText).join(' / ')})`)
    if (c.all) parts.push(c.all.map(condText).join(' 그리고 '))
    return parts.join(', ')
  }
  const whoText = (w) => (w === 'all' ? '모두 굴림' : w === 'one' ? '한 사람이 나서서 굴림' : w === 'target' ? '고른 사람이 굴림' : w?.startsWith?.('char:') ? `${nameOf(w.slice(5))}이(가) 굴림` : w)
  const sceneDecider = (si) => { const d = draft.scenes[si]?.decider; return typeof d === 'string' ? d : d?.[String(n)] }

  // ───── 대본 beat 하나씩 ─────
  const addPara = (listPath, i, t = 'read') => listOp(listPath, (l) => (l.splice(i + 1, 0, { t, text: '' }), l))
  const delBeat = (listPath, i) => confirm('이 문단을 지울까요?') && listOp(listPath, (l) => (l.splice(i, 1), l))
  const branch = (label, path, fx) => (
    <div className="trpg-ed-branch">
      <div className="trpg-ed-branch-label">{label}{fx ? ` · ${fx}` : ''}</div>
      {renderBeats(path)}
      {!(get(path) ?? []).length && <p className="dim" style={{ fontSize: 12, margin: 0 }}>(이어지는 대본 없음)</p>}
    </div>
  )

  function renderBeat(listPath, i, si) {
    const p = [...listPath, i]
    const b = get(p)
    const tools = (b.t === 'read' || b.t === 'guide') && (
      <span className="trpg-ed-tools">
        <button onClick={() => addPara(listPath, i, 'read')} title="아래에 낭독 문단 추가">+ 낭독</button>
        <button onClick={() => addPara(listPath, i, 'guide')} title="아래에 진행 안내 추가">+ 안내</button>
        <button onClick={() => delBeat(listPath, i)} title="이 문단 지우기">×</button>
      </span>
    )
    const cond = b.if && <div>{tag(`조건: ${condText(b.if)}일 때만`, 'cond')}</div>
    let body
    switch (b.t) {
      case 'read':
        body = <><span className="trpg-reader">{b.style === 'broadcast' ? '방송' : b.style === 'radio' ? '수신' : '낭독'} {tools}</span><div className={`trpg-ed-read ${b.style ? 'trpg-read broadcast' : ''}`}>{T([...p, 'text'], { fontSize: 15 })}</div></>
        break
      case 'guide':
        body = <><span className="trpg-reader" style={{ color: 'var(--ink-dim)' }}>진행 안내 {tools}</span><div className="trpg-ed-guide">{T([...p, 'text'], { fontSize: 13, dim: true })}</div></>
        break
      case 'media':
        body = b.byLight ? (
          <div className="col" style={{ gap: 4 }}>
            {tag('불빛에 따라 바뀌는 장면')}
            {[['a', '불빛 4~5'], ['b', '불빛 2~3'], ['c', '불빛 0~1']].map(([s, l]) => slot(`${b.id}${s}`, `${media[`${b.id}${s}`]?.label ?? ''} (${l})`))}
          </div>
        ) : slot(b.id)
        break
      case 'private':
        body = <div className="trpg-private">{b.for && tag(`${nameOf(b.for)} 화면에만`, 'cond')}{L([...p, 'note'], { fontSize: 11.5, opacity: 0.8 })}<div style={{ marginTop: 4 }}>{T([...p, 'text'])}</div></div>
        break
      case 'common':
        body = <div className="trpg-tick">째깍 — {draft.common?.[b.id]?.text} {tag('공통 문구 탭에서 수정')}</div>
        break
      case 'effect':
        body = <div>{tag(`효과: ${fxText(b.fx)}`, 'fx')}</div>
        break
      case 'pause':
        body = <div className="row" style={{ gap: 6 }}>{tag('모두 준비되면 누르는 버튼')}<div style={{ flex: 1 }}>{L([...p, 'label'], { fontWeight: 700 })}</div></div>
        break
      case 'setRoofMode':
        body = <div>{tag(`옥상 고백 방식: ${ROOF_MODE[b.mode] ?? b.mode}`)}</div>
        break
      case 'roofEnd':
        body = <div>{tag('옥상 고백 마무리 — 두 사람 이상 고백했으면 공통 문구 + 시계 +1')}</div>
        break
      case 'ending':
        body = <div>{tag('여기서 엔딩 판정 → 엔딩 탭', 'cond')}</div>
        break
      case 'choice': {
        const dec = b.decider === 'scene' || !b.decider ? sceneDecider(si) : b.decider
        body = (
          <div className="trpg-ed-panel">
            <div className="row" style={{ gap: 6 }}>{tag('선택')}<div style={{ flex: 1 }}>{L([...p, 'prompt'], { fontWeight: 700, fontSize: 14.5 })}</div></div>
            <p className="dim" style={{ fontSize: 12, margin: '4px 0' }}>결정권자: <b>{nameOf(dec)}</b> ({n}인 기준) — 토론은 모두 함께, 버튼은 결정권자만 누릅니다.{b.npc ? ' 결정권자가 동반자(대본)면 대본 규칙대로 고릅니다.' : ''}</p>
            {b.options.map((o, oi) => (
              <div key={o.id} className="col" style={{ gap: 4 }}>
                <div className="trpg-opt row" style={{ gap: 6, cursor: 'default' }}>
                  <b>{o.id}.</b><div style={{ flex: 1 }}>{L([...p, 'options', oi, 'label'])}</div>
                  {o.pick && tag('대상 캐릭터를 고름 → {target}')}
                </div>
                {branch(`${o.id}를 고르면`, [...p, 'options', oi, 'beats'], o.fx ? fxText(o.fx) : null)}
              </div>
            ))}
          </div>
        )
        break
      }
      case 'check': {
        const stats = (Array.isArray(b.stat) ? b.stat : [b.stat]).map(statName).join(' 또는 ')
        body = (
          <div className="trpg-ed-panel">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="trpg-ask">🎲 {stats} 판정 · 목표</span>{Num([...p, 'target'], { min: 2, max: 12 })}
              {tag(whoText(b.who))}
              {b.investigate && tag('조사 판정(「정답은 이거야」 자동 성공 가능)')}
              {b.majority && tag('과반이 성공해야 성공')}
              {b.retryUntilSuccess && tag('실패하면 다른 사람이 이어서 시도')}
            </div>
            {lab('판정 설명 (학생 화면에 보임)')}{T([...p, 'note'], { fontSize: 12.5, dim: true, placeholder: '설명 없음' })}
            {(b.successEach?.length > 0 || b.failEach?.length > 0) && (
              <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                {b.successEach?.length > 0 && tag(`성공한 사람마다: ${fxText(b.successEach)}`, 'fx')}
                {b.failEach?.length > 0 && tag(`실패한 사람마다: ${fxText(b.failEach)}`, 'fx')}
              </div>
            )}
            {branch("성공하면", [...p, 'success'])}
            {branch("실패하면", [...p, 'fail'])}
          </div>
        )
        break
      }
      case 'input':
        body = (
          <div className="trpg-ed-panel">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{tag(b.store ? '이야기·엔딩에 다시 나오는 글' : b.shared ? '모두에게 방송될 수 있는 글' : '각자 기기에만 적는 글')}{tag(`저장 이름: ${b.key}`)}{b.writer && tag(`${nameOf(b.writer)}이(가) 씀`)}{b.max && tag(`${b.max}자`)}{b.optional && tag('비워도 됨')}</div>
            {lab('질문')}{T([...p, 'prompt'], { fontSize: 14 })}
            <div className="row" style={{ gap: 8 }}>
              <div style={{ flex: 1 }}>{lab('입력칸 예시 글')}{L([...p, 'placeholder'], { fontSize: 12 })}</div>
              <div style={{ flex: 1 }}>{lab('비워 두면 들어갈 글')}{L([...p, 'default'], { fontSize: 12 })}</div>
            </div>
          </div>
        )
        break
      case 'skippable':
        body = (
          <div className="trpg-ed-panel">
            <div className="row" style={{ gap: 6 }}>{tag('지목된 사람이 읽어 주거나 넘김')}</div>
            {lab('안내')}{T([...p, 'guide'], { fontSize: 13, dim: true })}
            {branch("읽어 주면", [...p, 'read'])}
            {branch("넘기면", [...p, 'skip'])}
          </div>
        )
        break
      case 'confess':
        body = (
          <div className="trpg-ed-panel">
            <p className="trpg-ask" style={{ margin: 0 }}>고백 기회{b.roof ? ' · 옥상' : ''}</p>
            <p className="dim" style={{ fontSize: 12.5, margin: '4px 0 0' }}>{draft.confession?.guide}</p>
            {tag('안내 문구와 판정 목표는 공통 문구 탭에서 수정')}
          </div>
        )
        break
      case 'designate':
        body = (
          <div className="trpg-ed-panel">
            {tag(`답안 작성자: ${nameOf(sceneDecider(si))} (${n}인 기준)`)}
            {lab('질문')}{L([...p, 'prompt'], { fontWeight: 700, fontSize: 14.5 })}
            {lab('안내')}{T([...p, 'guide'], { fontSize: 12.5, dim: true })}
          </div>
        )
        break
      case 'vote':
        body = <div className="trpg-ed-panel">{tag('비밀 투표 · 과반')}{lab('질문')}{L([...p, 'prompt'], { fontWeight: 700, fontSize: 14.5 })}</div>
        break
      case 'finalInput':
        body = (
          <div className="trpg-ed-panel">
            {tag('마지막 글 — 캐릭터가 아니라 나로서, 각자 기기에만 저장')}
            {lab('안내')}{T([...p, 'guide'], { fontSize: 13 })}
            {(b.fields ?? []).map((f, fi) => (
              <div key={f.key} className="row" style={{ gap: 8 }}>
                <div style={{ flex: 2 }}>
                  {lab(`질문 ${fi + 1}`)}{L([...p, 'fields', fi, 'prompt'], { fontWeight: 700 })}
                  {lab('도움말 (질문 아래 작은 글씨)')}{L([...p, 'fields', fi, 'hint'], { fontSize: 12 }, '예: 그만두고 싶은 습관, 걱정 등')}
                  {lab('입력칸 예시 글')}{L([...p, 'fields', fi, 'placeholder'], { fontSize: 12 }, '예: 남과 나를 비교하는 버릇')}
                </div>
                <div style={{ flex: 1 }}>{lab('비워 두면 들어갈 글')}{L([...p, 'fields', fi, 'default'], { fontSize: 12 })}</div>
              </div>
            ))}
          </div>
        )
        break
      case 'poll':
        body = (
          <div className="trpg-ed-panel">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{tag('각자 고르는 질문')}{b.private && tag('답은 엔딩에서 공개')}{b.agree && tag('갈리면 한 번 더, 그래도 갈리면 갈라진 것')}{b.npc && tag('동반자 규칙 있음')}</div>
            {lab('질문')}{L([...p, 'prompt'], { fontWeight: 700, fontSize: 14.5 })}
            {lab('안내')}{T([...p, 'note'], { fontSize: 12.5, dim: true })}
            {(b.options ?? []).map((o, oi) => <div key={o.id} className="trpg-opt row" style={{ gap: 6, cursor: 'default' }}><b>{o.id}</b><div style={{ flex: 1 }}>{L([...p, 'options', oi, 'label'])}</div></div>)}
          </div>
        )
        break
      case 'answerInputs':
        body = (
          <div className="trpg-ed-panel">
            {tag(`'${b.key}'에 쓴 글의 낱말을 보고 답 문단을 고름`)}
            {(b.cats ?? []).map((c, ci2) => (
              <div key={c.id}>{lab(`낱말: ${(c.kw ?? []).join(', ')}`)}{T([...p, 'cats', ci2, 'text'], { fontSize: 14 })}</div>
            ))}
            {lab('그 밖의 질문')}{T([...p, 'other', 'text'], { fontSize: 14 })}
          </div>
        )
        break
      default:
        body = <div>{tag(`${b.t} (JSON 편집에서 수정)`)}</div>
    }
    return <div key={i} className="trpg-ed-beat">{cond}{body}</div>
  }
  function renderBeats(listPath, si = curScene) {
    return (get(listPath) ?? []).map((_, i) => renderBeat(listPath, i, si))
  }

  // ───── 섹션 ─────
  const sceneTabs = (draft.scenes ?? []).map((sc, i) => [`s${i}`, sc.tab ?? sc.place ?? (i === 0 ? '프롤로그' : i === draft.scenes.length - 1 ? '종' : sc.title)])
  const sections = [['info', '소개·기본 정보'], ['chars', '캐릭터'], ['prologue', '개인 프롤로그'], ...sceneTabs, ['endings', '엔딩'], ['epilogue', '개인 에필로그·성찰'], ['common', '고백·공통 문구'], ['media', '미디어 전체']]
  const curScene = sec.startsWith('s') && sec !== 'info' ? Number(sec.slice(1)) : -1
  const done = Object.keys(media).filter((id) => mediaUrls[id]).length

  return (
    <div className="page trpg-page">
      <Masthead showBack />
      <div className="card row" style={{ justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 20 }}>
        <div style={{ fontSize: 13 }}><span className="dim">TRPG 플레이형 편집</span> · <strong>{draft.meta?.title ?? draft.scenarioId}</strong></div>
        <button className="primary" onClick={onSave} disabled={!isDirty || busy} style={{ fontSize: 12, padding: '5px 12px' }}>
          {busy ? '저장 중...' : saved && !isDirty ? '저장됨' : '변경사항 저장'}
        </button>
      </div>
      <p className="dim" style={{ margin: '0 0 10px', fontSize: 11.5, lineHeight: 1.6 }}>
        학생 화면과 같은 모양입니다. 점선 칸의 글을 바로 고치고 <strong>변경사항 저장</strong>을 누르세요. 미디어는 올리는 즉시 저장됩니다(업로드됨 {done}/{Object.keys(media).length}).
        회색 꼬리표는 분기·판정·효과 같은 구조로, 구조는 관리자 목록의 'JSON 편집'에서 바꿉니다.{' '}
        <a href={`${window.location.origin}${window.location.pathname}#/trpg/${draft.scenarioId}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--gold-light)' }}>실제 플레이 화면·테스트 플레이 열기 →</a> (저장한 내용으로 열립니다)
      </p>
      {error && <p style={{ color: 'var(--blood-light)', fontSize: 12 }}>{error}</p>}
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {sections.map(([k, l]) => (
          <button key={k} onClick={() => setSec(k)} style={{ fontSize: 12, padding: '4px 10px', borderColor: sec === k ? 'var(--gold)' : undefined, background: sec === k ? 'rgba(201,162,39,.12)' : undefined }}>{l}</button>
        ))}
      </div>
      <div className="row dim" style={{ gap: 6, fontSize: 12, marginBottom: 10 }}>
        미리보기 인원:
        {counts.map((c) => <button key={c} className={`trpg-opt small ${n === c ? 'on' : ''}`} style={{ fontSize: 12, padding: '2px 10px' }} onClick={() => setN(c)}>{c}인</button>)}
        <span>— 결정권자·등장 캐릭터 표시가 인원에 맞게 바뀝니다.</span>
      </div>

      {sec === 'info' && (
        <>
          <div className="card col">
            <div className="kicker">관리자 스위치 (누르면 바로 저장)</div>
            <label className="row" style={{ gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={draft.aiEnabled !== false} onChange={(e) => toggle('aiEnabled', e.target.checked)} />
              AI 개인 에필로그 — 엔딩에서 학생이 쓴 글·고른 길에 맞춘 문단을 자동으로 만듭니다. 끄면 대본 에필로그가 나옵니다.
            </label>
            <label className="row" style={{ gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={draft.prologueEnabled !== false} onChange={(e) => toggle('prologueEnabled', e.target.checked)} />
              개인 프롤로그 — 캐릭터를 고른 뒤 각자 혼자 읽는 이야기(약 8분). 끄면 비밀 시트만 보고 바로 시작합니다.
            </label>
            <label className="row" style={{ gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={draft.guestAllowed !== false} onChange={(e) => toggle('guestAllowed', e.target.checked)} />
              게스트 허용 — 학교 코드 없이도(익명) 방을 만들고 AI 에필로그를 받을 수 있습니다.
            </label>
          </div>
          <div className="kicker">TRPG · 탁상 역할극</div>
          {L(['meta', 'title'], { fontFamily: 'var(--font-head)', fontSize: 26, fontWeight: 800 })}
          <div className="page-title-rule" />
          {slot('M-00', `${media['M-00']?.label ?? ''} (소개 화면)`)}
          <div className="card col">
            {lab('한 줄 소개')}{T(['meta', 'subtitle'], { fontSize: 14 })}
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: 2, minWidth: 180 }}>{lab('분류(단원명) — 목록 카드에 보임')}{L(['unit'])}</div>
              <div style={{ flex: 1, minWidth: 110 }}>
                {lab('난이도')}
                <EditableLine editMode value={draft.difficulty} onChange={set(['difficulty'])} style={{ width: '100%', boxSizing: 'border-box' }} placeholder="쉬움 / 보통 / 어려움" />
              </div>
              <div>{lab('예상 시간(분)')}{Num(['meta', 'estimatedMinutes'], { min: 10, max: 300, width: 80 })}</div>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 180 }}>{lab('대상')}{L(['meta', 'audience'])}</div>
              <div style={{ flex: 1, minWidth: 180 }}>
                {lab('테마 태그 (쉼표로 구분)')}
                <EditableLine editMode value={(draft.meta?.themes ?? []).join(', ')} style={{ width: '100%', boxSizing: 'border-box' }}
                  onChange={(v) => onChange(setIn(draft, ['meta', 'themes'], v.split(',').map((t) => t.trim()).filter(Boolean)))} />
              </div>
            </div>
            {lab('인원')}
            <div className="row" style={{ gap: 6 }}>
              {counts.map((c) => <span key={c} className="pill pill-outline">{c}인</span>)}
              <span className="dim" style={{ fontSize: 11 }}>인원 구성은 캐릭터·결정권자와 묶여 있어 JSON 편집에서 바꿉니다.</span>
            </div>
          </div>
          <div className="card col">
            <strong style={{ fontSize: 13 }}>이렇게 놉니다 (규칙 세 가지)</strong>
            {(draft.rules ?? []).map((_, i) => <div key={i} className="row" style={{ gap: 6 }}><span className="dim">{i + 1}.</span><div style={{ flex: 1 }}>{L(['rules', i])}</div></div>)}
            {lab('공동 목표 (비밀 시트 하단)')}{L(['commonGoal'])}
            {lab('비밀 시트 맨 아래 문구')}{T(['secretFooter'], { fontSize: 12.5, dim: true })}
            {lab('전원을 지목했을 때 기록·엔딩에 쓰는 이름 (화면에 버튼으로는 나오지 않음)')}{L(['answerAll'], { width: 200 })}
          </div>
        </>
      )}

      {sec === 'chars' && (
        <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {chars.map((c, i) => (
              <button key={c.id} className={`trpg-opt small ${ci === i ? 'on' : ''}`} style={{ fontSize: 12 }} onClick={() => setCi(i)}>
                {c.name}{!activeIds.includes(c.id) ? ` (${c.minPlayers}인부터)` : ''}
              </button>
            ))}
          </div>
          {chars[ci] && charEditor()}
        </>
      )}

      {sec === 'prologue' && (
        <>
          <p className="dim" style={{ fontSize: 12 }}>캐릭터를 고른 뒤 학생이 자기 화면에서 한 장씩 넘겨 읽는 이야기입니다. 고르기·쓰기의 답은 본편 대사와 엔딩에 다시 나옵니다(대본 속 <code>{'{pro.캐릭터.키}'}</code>).</p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            {chars.map((c, i) => (
              <button key={c.id} className={`trpg-opt small ${ci === i ? 'on' : ''}`} style={{ fontSize: 12 }} onClick={() => { setCi(i); setPv('base') }}>
                {c.name}{!activeIds.includes(c.id) ? ` (${c.minPlayers}인부터)` : ''}
              </button>
            ))}
          </div>
          {chars[ci] && prologueEditor()}
        </>
      )}

      {curScene >= 0 && draft.scenes[curScene] && (
        <>
          <div className="trpg-top" style={{ position: 'static' }}>
            <div style={{ flex: 1 }}>
              <div className="kicker">TRPG · {draft.meta?.title}</div>
              {L(['scenes', curScene, 'title'], { fontFamily: 'var(--font-head)', fontSize: 17 })}
            </div>
          </div>
          <div className="card col" style={{ marginTop: 10 }}>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              {draft.scenes[curScene].place != null && <div style={{ flex: 1, minWidth: 120 }}>{lab('장소 탭 이름')}{L(['scenes', curScene, 'place'])}</div>}
              <div>{lab('예상 시간(분)')}{Num(['scenes', curScene, 'minutes'], { min: 1, max: 60, width: 70 })}</div>
            </div>
            {lab('이 장면을 이끄는 결정권자 (인원별)')}
            {typeof draft.scenes[curScene].decider === 'string' ? <p className="dim" style={{ fontSize: 12, margin: 0 }}>{nameOf(draft.scenes[curScene].decider)} (모든 인원)</p> : <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              {counts.map((c) => (
                <label key={c} className="row" style={{ gap: 4, fontSize: 12 }}>
                  {c}인:
                  <select value={draft.scenes[curScene].decider?.[String(c)] ?? ''} style={{ fontSize: 12 }}
                    onChange={(e) => onChange(setIn(draft, ['scenes', curScene, 'decider', String(c)], e.target.value))}>
                    {chars.filter((x) => (x.minPlayers ?? 0) <= c).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </label>
              ))}
            </div>}
          </div>
          <h2 className="trpg-scene-title">{draft.scenes[curScene].title}</h2>
          <div className="trpg-script">
            {renderBeats(['scenes', curScene, 'beats'], curScene)}
            {curScene < draft.scenes.length - 1 && <div>{tag('장면 끝 — 모두 준비되면 다음 장소로', 'cond')}</div>}
          </div>
        </>
      )}

      {sec === 'endings' && (
        <>
          <p className="dim" style={{ fontSize: 12 }}>엔딩은 위에서부터 차례로 조건을 보고, 처음 맞는 엔딩이 나옵니다.</p>
          {(draft.endings ?? []).map((e, ei) => (
            <div key={e.id} className="trpg-ending" style={{ marginTop: 10 }}>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {tag(`${ei + 1}순위 · ${e.id}`)}
                {tag(e.if ? condText(e.if) : (Object.entries(e.when ?? {}).map(([k, v]) => WHEN[k]?.(v) ?? `${k}=${v}`).join(' + ') || '나머지 모든 경우'), 'cond')}
                {e.noTail && tag('아래 공통 꼬리 문단 없음')}
              </div>
              <div className="kicker">엔딩</div>
              {L(['endings', ei, 'title'], { fontFamily: 'var(--font-head)', fontSize: 24, color: 'var(--gold-light)' })}
              {slot(e.media)}
              {(e.paras ?? []).map((pp, pi) => (
                <div key={pi} className="trpg-ed-read">
                  {pp && typeof pp === 'object' ? (
                    pp.media ? <>{pp.if && tag(`조건: ${condText(pp.if)}일 때만`, 'cond')}{slot(pp.media)}</> : (
                      <>
                        {(pp.if || pp.style) && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{pp.style && tag(pp.style === 'broadcast' ? '방송 문단' : pp.style === 'radio' ? '수신 문단' : pp.style)}{pp.if && tag(`조건: ${condText(pp.if)}일 때만`, 'cond')}</div>}
                        <div className={pp.style ? 'trpg-read broadcast' : ''}>{T(['endings', ei, 'paras', pi, 'text'], { fontSize: 15 })}</div>
                      </>
                    )
                  ) : T(['endings', ei, 'paras', pi], { fontSize: 15 })}
                  <span className="trpg-ed-tools" style={{ marginTop: 2 }}>
                    <button onClick={() => listOp(['endings', ei, 'paras'], (l) => (l.splice(pi + 1, 0, ''), l))}>+ 문단</button>
                    <button onClick={() => confirm('이 문단을 지울까요?') && listOp(['endings', ei, 'paras'], (l) => (l.splice(pi, 1), l))}>×</button>
                  </span>
                </div>
              ))}
            </div>
          ))}
          {(draft.endingTails ?? []).length > 0 && (
            <div className="trpg-ending" style={{ marginTop: 16 }}>
              <div className="kicker">모든 엔딩 뒤에 이어지는 문단 (조건에 맞는 것만, '꼬리 문단 없음' 엔딩 제외)</div>
              {draft.endingTails.map((t, ti) => (
                <div key={ti}>{t.if && tag(`조건: ${condText(t.if)}`, 'cond')}{T(['endingTails', ti, 'text'], { fontSize: 14 })}</div>
              ))}
            </div>
          )}
          {school && <div className="trpg-ending" style={{ marginTop: 16 }}>
            <div className="kicker">모든 엔딩 뒤에 이어지는 문단</div>
            {lab('끝내 풀지 못한 장소마다 ({place} = 장소 이름)')}{T(['world', 'unsolved'], { fontSize: 14 })}
            {lab('방송실에서 방송한 사람이 있을 때 — 앞 문단')}{T(['world', 'broadcast'], { fontSize: 14 })}
            {lab('— 학생들의 방송 문장 다음 문단')}{T(['world', 'broadcastTail'], { fontSize: 14 })}
            {lab('음악실 악보를 이어받은 사람이 있을 때 ({receiver} = 그 캐릭터)')}{T(['world', 'score'], { fontSize: 14 })}
            <div className="trpg-gate">
              {lab('3월의 교문 (종을 울린 엔딩에서만)')}
              {['a', 'b', 'c'].map((s) => slot(`${draft.world?.gateMedia}${s}`))}
              {L(['world', 'gateTitle'], { fontWeight: 700 })}
              {(draft.world?.light ?? []).map((l, li) => (
                <div key={li}>{lab(`불빛 ${l.range?.[0]}~${l.range?.[1]}일 때`)}{T(['world', 'light', li, 'text'], { fontSize: 14 })}</div>
              ))}
              {lab('학생들이 공유한 \'지키고 싶은 것\' 앞 머리말')}{T(['world', 'gateCarry'], { fontSize: 14 })}
              {lab("공유하지 않은 사람의 자리에 나오는 말")}{L(['world', 'gateHidden'])}
              {lab('마지막 줄')}{L(['world', 'gateEnd'], { fontWeight: 700 })}
            </div>
          </div>}
        </>
      )}

      {sec === 'epilogue' && (
        <>
          <div className="trpg-epilogue">
            {slot(draft.epilogue?.media, '공통 배경 — 캐릭터별 배경을 올리지 않은 캐릭터에게 나옴')}
            <p className="dim" style={{ fontSize: 12, margin: 0 }}>캐릭터별 배경은 아래에서, 또는 캐릭터 탭의 에필로그 칸에서 올립니다.</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {chars.map((c) => <div key={c.id} style={{ flex: '1 1 240px' }}>{slot(epilogueMediaId(c), `${c.name}의 에필로그 배경`)}</div>)}
            </div>
            <div className="kicker">나만 보는 개인 에필로그 — 틀</div>
            {ep.heads ? <>
              {Object.keys(ep.heads).map((id) => <div key={id}>{lab(`첫 줄 — ${id} ${draft.endings?.find((e) => e.id === id)?.title ?? ''}`)}{L(['epilogue', 'heads', id], { fontWeight: 700 })}</div>)}
              {lab('첫 줄 — 위에 없는 엔딩')}{L(['epilogue', 'head'], { fontWeight: 700 })}
            </> : <>
              {lab('첫 줄 (종을 울린 엔딩)')}{L(['epilogue', 'head'], { fontWeight: 700 })}
              {lab('첫 줄 (종을 울리지 않은 엔딩 E5)')}{L(['epilogue', 'headE5'], { fontWeight: 700 })}
            </>}
            {ep.book != null && <>{lab('책 제목 앞 ({name} = 캐릭터 이름)')}{L(['epilogue', 'book'])}
            <p className="trpg-quote-line">「학생이 도서관에서 쓴 책 제목」</p></>}
            {ep.leave != null && <>{lab('내려놓고 싶은 것 앞')}{L(['epilogue', 'leave'])}
            <p className="trpg-quote-line">「학생이 쓴 내려놓고 싶은 것」</p></>}
            {ep.take != null && <>{lab('가지고 온 것 앞')}{L(['epilogue', 'take'])}
            <p className="trpg-quote-line">「학생이 쓴 지키고 싶은 것」</p></>}
            <p className="trpg-ep-line" style={{ opacity: 0.75, fontSize: 13 }}>
              (여기에 인물 문단이 들어갑니다 — AI가 켜져 있으면 학생의 글과 선택에 맞춰 새로 쓰고, 꺼져 있거나 실패하면 캐릭터 탭의 '에필로그' 문단이 나옵니다.)
            </p>
            {lab('마지막 줄 ({name})')}{L(['epilogue', 'end'], { fontWeight: 700 })}
            {ep.endE5 != null && <>{lab('마지막 줄 (E5)')}{L(['epilogue', 'endE5'], { fontWeight: 700 })}</>}
            {ep.finalLines && <>
              <div className="kicker" style={{ marginTop: 10 }}>마지막 질문({ep.finalPoll}) 답에 따라 붙는 문장</div>
              {[['both', '두 사람 모두를 골랐을 때'], ['one', '한 사람만 골랐을 때'], ['none', '아무도 고르지 않았을 때'], ['me', '상대 답을 모를 때(1인 등)']].filter(([k]) => ep.finalLines[k] != null).map(([k, t]) => <div key={k}>{lab(t)}{T(['epilogue', 'finalLines', k], { fontSize: 14 })}</div>)}
            </>}
            {ep.partnerKicker != null && <>
              <div className="kicker" style={{ marginTop: 10 }}>상대의 이야기 (에필로그 뒤에 열람)</div>
              {lab('제목')}{L(['epilogue', 'partnerKicker'], { fontWeight: 700 })}
              {lab('안내')}{T(['epilogue', 'partnerNote'], { fontSize: 13 })}
            </>}
          </div>
          <div className="card col" style={{ marginTop: 14 }}>
            <div className="kicker">성찰</div>
            {(draft.reflectionPrompts ?? []).map((_, i) => <div key={i}>{lab(`질문 ${i + 1}${i === 3 && school ? ' (내려놓고 싶은 것·지키고 싶은 것이 함께 보임)' : ''}`)}{T(['reflectionPrompts', i], { fontSize: 13 })}</div>)}
            {ep.futureLabel != null && <>{lab('마지막 글 칸 제목')}{L(['epilogue', 'futureLabel'], { fontWeight: 700 })}</>}
            {lab(ep.futureLabel ? '마지막 글 칸 — 안내' : '1년 뒤의 나에게 — 안내')}{L(['futureLine'])}
          </div>
        </>
      )}

      {sec === 'common' && (
        <>
          <div className="card col">
            <div className="kicker">고백</div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', fontSize: 12, alignItems: 'center' }}>
              <span>판정 능력치</span>
              <select value={draft.confession?.stat} style={{ fontSize: 12 }} onChange={(e) => onChange(setIn(draft, ['confession', 'stat'], e.target.value))}>
                {(draft.stats ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <span>목표</span>{Num(['confession', 'target'], { min: 2, max: 12 })}
              <span>{meterName(draft.confession?.bondEase?.meter ?? 'bond')}이(가)</span>{Num(['confession', 'bondEase', 'bond'], { min: 0, max: 10 })}<span>이상이면 목표</span>{Num(['confession', 'bondEase', 'target'], { min: 2, max: 12 })}
              {school && <><span>옥상 보정</span>{Num(['confession', 'roofBonus'], { min: -5, max: 5 })}</>}
            </div>
            {lab('고백 기회마다 나오는 안내')}{T(['confession', 'guide'], { fontSize: 13 })}
            {draft.confession?.panelNote != null && <>{lab('고백 창 아래 규칙 안내')}{T(['confession', 'panelNote'], { fontSize: 13 })}</>}
            {school && <>{lab('첫 고백 뒤')}{T(['confession', 'firstAfter'], { fontSize: 14 })}
            {lab('두 번째 고백 뒤')}{T(['confession', 'secondAfter'], { fontSize: 14 })}
            {lab('옥상에서 두 사람 이상 고백했을 때')}{T(['confession', 'roofTwoPlus'], { fontSize: 14 })}</>}
          </div>
          <div className="card col">
            <div className="kicker">시계가 움직일 때</div>
            {L(['common', 'tick', 'text'])}
            {slot(draft.common?.tick?.media)}
          </div>
          <div className="card col">
            <div className="kicker">주사위·계기판</div>
            <div className="row" style={{ gap: 10, fontSize: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>보통 목표</span>{Num(['dice', 'normal'], { min: 2, max: 12 })}
              <span>어려움 목표</span>{Num(['dice', 'hard'], { min: 2, max: 12 })}
              <span>도와주기가 가능한 유대</span>{Num(['dice', 'helpBond'], { min: 0, max: 10 })}
            </div>
            {(draft.meters ?? []).map((m, mi) => (
              <div key={m.id} className="row" style={{ gap: 8, fontSize: 12, alignItems: 'center' }}>
                <div style={{ width: 90 }}>{L(['meters', mi, 'name'], { fontWeight: 700 })}</div>
                <div style={{ flex: 1 }}>{L(['meters', mi, 'desc'], { fontSize: 12 })}</div>
                <span>시작</span>{Num(['meters', mi, 'start'], { min: m.min, max: m.max })}
              </div>
            ))}
            {lab('능력치')}
            {(draft.stats ?? []).map((s, i) => (
              <div key={s.id} className="row" style={{ gap: 8 }}>
                <div style={{ width: 90 }}>{L(['stats', i, 'name'], { fontWeight: 700 })}</div>
                <div style={{ flex: 1 }}>{L(['stats', i, 'desc'], { fontSize: 12 })}</div>
              </div>
            ))}
            {lab('상태')}
            {Object.keys(draft.statuses ?? {}).map((k) => (
              <div key={k} className="row" style={{ gap: 8 }}>
                <div style={{ width: 90 }}>{L(['statuses', k, 'name'], { fontWeight: 700 })}</div>
                <div style={{ flex: 1 }}>{L(['statuses', k, 'desc'], { fontSize: 12 })}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {sec === 'media' && (
        <>
          <p className="dim" style={{ fontSize: 12 }}>모든 미디어 자리입니다. 각 장면 탭에서도 같은 자리에 올릴 수 있어요. 비어 있는 자리는 플레이 화면에 이름표만 보입니다.</p>
          <div className="card col">
            <strong style={{ fontSize: 14 }}>캐릭터별 개인 에필로그 배경</strong>
            {chars.map((c) => slot(epilogueMediaId(c), `${c.name}의 에필로그 배경`))}
          </div>
          {['장면 미디어', '캐릭터 초상', '비밀 시트 배경'].map((g) => (
            <div key={g} className="card col">
              <strong style={{ fontSize: 14 }}>{g}</strong>
              {Object.keys(media).filter((id) => !id.startsWith('M-81-')).filter((id) => (id.startsWith('P-') ? '캐릭터 초상' : id.startsWith('M-9') ? '비밀 시트 배경' : '장면 미디어') === g).map((id) => slot(id))}
            </div>
          ))}
        </>
      )}
    </div>
  )

  // ───── 캐릭터 카드 + 비밀 시트 ─────
  // ───── 개인 프롤로그 ─────
  function prologueEditor() {
    const c = chars[ci]
    const vers = Object.entries(c.variants ?? {}).filter(([, v]) => v.prologue).map(([k]) => k)
    const base = pv === 'base' || !vers.includes(pv) ? ['characters', ci, 'prologue'] : ['characters', ci, 'variants', pv, 'prologue']
    const pr = get(base)
    if (!pr) return <p className="dim">이 캐릭터에는 프롤로그가 없습니다. JSON 편집에서 prologue를 추가하세요.</p>
    const addBlock = (pi, bi) => listOp([...base, 'pages', pi, 'blocks'], (l) => (l.splice(bi + 1, 0, { t: 'p', text: '' }), l))
    const delBlock = (pi, bi) => confirm('이 문단을 지울까요?') && listOp([...base, 'pages', pi, 'blocks'], (l) => (l.splice(bi, 1), l))
    return (
      <>
        {vers.length > 0 && (
          <div className="row dim" style={{ gap: 6, fontSize: 12, marginBottom: 8 }}>
            판:
            <button className={`trpg-opt small ${!vers.includes(pv) ? 'on' : ''}`} style={{ fontSize: 12, padding: '2px 10px' }} onClick={() => setPv('base')}>기본</button>
            {vers.map((k) => <button key={k} className={`trpg-opt small ${pv === k ? 'on' : ''}`} style={{ fontSize: 12, padding: '2px 10px' }} onClick={() => setPv(k)}>{k}인 판</button>)}
            <span>— 인원에 따라 다른 캐릭터를 겸할 때 내용이 다른 판이 따로 있습니다.</span>
          </div>
        )}
        <div className="trpg-pro" style={{ maxWidth: 'none' }}>
          <div className="kicker">{c.name} · 개인 프롤로그 제목</div>
          {L([...base, 'title'], { fontFamily: 'var(--font-head)', fontSize: 18 })}
          {(pr.pages ?? []).map((pg, pi) => (
            <div key={pi} className="card" style={{ marginTop: 10 }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                {tag(`${pi + 1}장`)}
                <div style={{ flex: 1 }}>{L([...base, 'pages', pi, 'title'], { fontFamily: 'var(--font-head)', fontSize: 16, color: 'var(--gold-light)' })}</div>
              </div>
              {(pg.blocks ?? []).map((b, bi) => {
                const bp = [...base, 'pages', pi, 'blocks', bi]
                const tools = (
                  <span className="trpg-ed-tools">
                    <button onClick={() => addBlock(pi, bi)} title="아래에 문단 추가">+ 문단</button>
                    {b.t === 'p' && <button onClick={() => delBlock(pi, bi)} title="이 문단 지우기">×</button>}
                  </span>
                )
                if (b.t === 'p') return <div key={bi} className="trpg-ed-read">{tools}{T([...bp, 'text'], { fontSize: 15, lineHeight: 1.85 })}</div>
                if (b.t === 'choice') return (
                  <div key={bi} className="trpg-ed-panel">
                    {tools}{tag(`고르기 · ${b.key}`)}
                    {lab('질문')}{L([...bp, 'prompt'], { fontWeight: 700 })}
                    {b.options.map((o, oi) => <div key={o.id} className="row" style={{ gap: 6, marginTop: 4 }}><span className="dim">{o.id}</span><div style={{ flex: 1 }}>{T([...bp, 'options', oi, 'text'], { fontSize: 13.5 })}</div></div>)}
                  </div>
                )
                if (b.t === 'input') return (
                  <div key={bi} className="trpg-ed-panel">
                    {tools}{tag(`쓰기 · ${b.key} · ${b.max ?? 40}자`)}
                    {lab('질문')}{L([...bp, 'prompt'], { fontWeight: 700 })}
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 160 }}>{lab('입력칸 예시')}{L([...bp, 'placeholder'])}</div>
                      <div style={{ flex: 1, minWidth: 160 }}>{lab('비워 두면 쓰는 글')}{L([...bp, 'default'])}</div>
                    </div>
                    {lab('안내(어디에 다시 나오는지)')}{L([...bp, 'note'])}
                  </div>
                )
                return null
              })}
            </div>
          ))}
          {Object.keys(pr.lines ?? {}).length > 0 && (
            <div className="card" style={{ marginTop: 10 }}>
              <strong style={{ fontSize: 13 }}>고른 답에 따라 본편·엔딩에 나오는 문장</strong>
              {Object.entries(pr.lines).map(([k, ln]) => (
                <div key={k} style={{ marginTop: 8 }}>
                  {tag(`{pro.${c.id}.${k}} · '${ln.by}'의 답에 따라`, 'cond')}
                  {['A', 'B', 'C'].filter((o) => o in ln).map((o) => <div key={o} className="row" style={{ gap: 6, marginTop: 3 }}><span className="dim">{o}</span><div style={{ flex: 1 }}>{T([...base, 'lines', k, o], { fontSize: 13 })}</div></div>)}
                </div>
              ))}
            </div>
          )}
        </div>
      </>
    )
  }

  function charEditor() {
    const c = chars[ci]
    const P = (k) => ['characters', ci, k]
    const ability = (key, title) => c[key] && (
      <div className="trpg-abilities"><div className="on">
        <div className="row" style={{ gap: 6 }}><b style={{ whiteSpace: 'nowrap' }}>{title}</b><div style={{ flex: 1 }}>{L([...P(key), 'name'], { fontWeight: 700 })}</div></div>
        {T([...P(key), 'text'], { fontSize: 13 })}
        <span className="dim" style={{ fontSize: 11 }}>{c[key].per ? `${c[key].per === 'scene' ? '장면마다' : '게임 전체'} ${c[key].uses}회` : '횟수 제한 없음'} · 효과 코드 {c[key].effect}</span>
      </div></div>
    )
    return (
      <div className="col" style={{ gap: 12 }}>
        <div className="trpg-card mine" style={{ maxWidth: 360 }}>
          {slot(c.portrait, `${media[c.portrait]?.label ?? ''} (캐릭터 카드)`)}
          <div className="trpg-card-body">
            <div className="row" style={{ gap: 6 }}>
              <div style={{ flex: 1 }}>{L(P('name'), { fontFamily: 'var(--font-head)', fontSize: 17 })}</div>
              <span className="pill pill-muted">{c.minPlayers}인부터</span>
            </div>
            {L(P('intro'), { fontSize: 12.5 })}
            {lab('대표 대사')}{L(P('catchphrase'), { color: 'var(--gold-light)', fontFamily: 'var(--font-head)' })}
            <div className="trpg-stats">
              {(draft.stats ?? []).map((s) => <span key={s.id} className="row" style={{ gap: 3 }}>{s.name} {Num([...P('stats'), s.id], { min: 0, max: 5, width: 64 })}</span>)}
            </div>
            {lab('이끄는 장면 설명')}{L(P('leads'), { fontSize: 11.5 })}
            {lab('이런 사람에게 맞아요')}{L(P('fit'), { fontSize: 11.5 })}
          </div>
        </div>
        <div className="card">
          <div className="trpg-sheet">
            {slot(c.sheetMedia, `${media[c.sheetMedia]?.label ?? ''} (비밀 시트)`)}
            <div className="kicker">비밀 시트 · 나만 봅니다</div>
            <h2 className="trpg-sheet-name">{c.name} <span className="dim">“{c.catchphrase}”</span></h2>
            {[['look', '겉모습'], ['at427', '4시 27분, 당신은'], ['hidden', '숨은 사정'], ['lose', '내일이 오면 / 말하면 잃는 것']].map(([k, l]) => (
              <div key={k}>{lab(l)}{T(P(k), { fontSize: 13.5 })}</div>
            ))}
            <div className="row" style={{ gap: 8 }}>
              <div style={{ flex: 1 }}>{lab('끝까지 지키고 싶은 것')}{L(P('keep'))}</div>
              <div style={{ flex: 1 }}>{lab('협력하고 싶은 이유')}{L(P('coop'))}</div>
            </div>
            {lab('당신이 본 것')}{T(P('saw'), { fontSize: 13.5 })}
            {ability('mask', '가면 특기')}
            {c.faceChoice ? (
              <div className="trpg-abilities"><div className="on">
                <b>맨얼굴 특기 (고백 후 하나 고름)</b>
                {c.faceChoice.map((f, fi) => (
                  <div key={fi} className="col" style={{ gap: 2 }}>
                    {L([...P('faceChoice'), fi, 'name'], { fontWeight: 700 })}{T([...P('faceChoice'), fi, 'text'], { fontSize: 13 })}
                  </div>
                ))}
              </div></div>
            ) : ability('face', '맨얼굴 특기')}
            {lab('고백한다면 (예시 대사)')}{T(P('confessLine'), { fontSize: 13.5 })}
            {c.roofLine != null && <>{lab('옥상에서 고백했을 때 나오는 낭독')}{T(P('roofLine'), { fontSize: 14 })}</>}
            {c.roofLineIf && <>{lab(`${nameOf(c.roofLineIf.confessed)}도 고백했다면 이어지는 낭독`)}{T([...P('roofLineIf'), 'text'], { fontSize: 14 })}</>}
          </div>
        </div>
        <div className="trpg-epilogue">
          {slot(epilogueMediaId(c), `${c.name}의 개인 에필로그 배경 (없으면 공통 배경)`)}
          <div className="kicker">{c.name}의 개인 에필로그 — 문단은 AI가 꺼져 있거나 실패할 때 나오고, AI가 분위기를 참고합니다</div>
          {lab(school ? '옥상에서 고백했을 때' : '스스로 고백했을 때')}{T([...P('epilogue'), 0], { fontSize: 14.5 })}
          {lab('고백하지 않았을 때')}{T([...P('epilogue'), 1], { fontSize: 14.5 })}
        </div>
        {Object.entries(c.variants ?? {}).filter(([, v]) => Object.keys(v).length).map(([cnt, v]) => (
          <div key={cnt} className="card col">
            <div className="kicker">{cnt}인으로 할 때 바뀌는 내용</div>
            {Object.keys(v).map((k) => {
              const vp = ['characters', ci, 'variants', cnt, k]
              if (k === 'faceChoice') {
                return (
                  <div key={k}>{lab('맨얼굴 특기 (고백 후 하나 고름)')}
                    {v.faceChoice.map((f, fi) => <div key={fi} className="col" style={{ gap: 2 }}>{L([...vp, fi, 'name'], { fontWeight: 700 })}{T([...vp, fi, 'text'], { fontSize: 13 })}</div>)}
                  </div>
                )
              }
              const label = { at427: '4시 27분, 당신은', hidden: '숨은 사정', lose: '잃는 것', saw: '당신이 본 것', epilogueTail: '개인 에필로그 끝에 덧붙는 문장' }[k] ?? k
              return typeof v[k] === 'string' ? <div key={k}>{lab(label)}{T(vp, { fontSize: 13.5 })}</div> : null
            })}
          </div>
        ))}
      </div>
    )
  }
}
