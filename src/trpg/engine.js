// TRPG(trpg-1.0) 엔진 — 순수 함수. 방 상태(trpg)를 받아 행동(action)을 적용한 새 상태를 돌려준다.
// 실시간 DB 트랜잭션 안에서 실행되므로, 여러 명이 동시에 눌러도 한 번에 하나씩 적용된다.
//
// 진행 구조: 장면(scene) → 비트(beat)[]. queue에 남은 비트 경로를 쌓고 맨 앞을 처리한다.
//  - 읽기류(read/guide/media/common/private/effect)는 자동으로 흘러가며 log에 쌓인다.
//  - 상호작용 비트(pause/choice/check/input/confess/skippable/designate/vote/finalInput)는 active를 만들고 멈춘다.

export const MAX_INPUT = 40

// 개인 에필로그 배경 — 캐릭터마다 다른 이미지(M-81-{캐릭터 id}), 없으면 공통 배경(epilogue.media)
export const epilogueMediaId = (c) => c?.epilogueMedia ?? `M-81-${c?.id}`
export const epilogueMediaFor = (S, c) => (S.mediaUrls?.[epilogueMediaId(c)] ? epilogueMediaId(c) : S.epilogue?.media)

// ───────── 캐릭터 ─────────
export function activeChars(S, n) {
  return S.characters.filter((c) => (c.minPlayers ?? 0) <= n)
}
export function charOf(S, id, n) {
  const base = S.characters.find((c) => c.id === id)
  if (!base) return null
  const v = base.variants?.[String(n)]
  return v ? { ...base, ...v } : base
}
export const charName = (S, id) => S.characters.find((c) => c.id === id)?.name ?? id
export function deciderOf(S, sceneIdx, n) {
  const sc = S.scenes[sceneIdx]
  const d = sc?.decider
  if (!d) return null
  return typeof d === 'string' ? d : d[String(n)] ?? Object.values(d)[0]
}
// 사람이 맡지 않은 캐릭터(1인 플레이의 동반자 등) — 대본 규칙(npc)으로 움직인다
export const isNpc = (st, id) => !!st?.npc?.includes(id)
export const humansOf = (st) => Object.keys(st.chars ?? {}).filter((id) => !isNpc(st, id))
// 이 선택을 누가 정하는가. 정할 사람이 동반자인데 대본 규칙(npc)이 없으면 사람이 대신 정한다.
export function chooserOf(S, st, b) {
  const base = !b.decider || b.decider === 'scene' ? deciderOf(S, st.sceneIdx, st.n) : b.decider
  if (base && isNpc(st, base) && !b.npc) return humansOf(st)[0]
  return base
}
// 입력을 쓰는 사람: writer가 있으면 그 사람만(동반자면 사람이 대신), 없으면 모두
export function writersOf(S, st, b) {
  if (!b.writer) return Object.keys(st.chars)
  if (!st.chars[b.writer]) return []
  return [isNpc(st, b.writer) ? humansOf(st)[0] : b.writer]
}

// 지금 쓸 수 있는 특기(가면 또는 맨얼굴). 통합 캐릭터는 고백 때 고른 맨얼굴 특기.
export function abilityOf(S, st, id, n) {
  const c = charOf(S, id, n)
  const cs = st.chars?.[id] ?? {}
  if (!cs.confessed) return c.mask ? { ...c.mask, side: 'mask' } : null
  if (c.faceChoice?.length) return cs.faceIdx != null ? { ...c.faceChoice[cs.faceIdx], side: 'face' } : null
  return c.face ? { ...c.face, side: 'face' } : null
}
export function abilityLeft(S, st, id, n) {
  const a = abilityOf(S, st, id, n)
  if (!a) return 0
  if (a.per === 'passive') return Infinity
  const cs = st.chars?.[id] ?? {}
  const key = `${a.side}:${a.effect}`
  const used = a.per === 'scene' ? cs.sceneUses?.[`${st.sceneIdx}:${key}`] ?? 0 : cs.uses?.[key] ?? 0
  return Math.max(0, (a.uses ?? 1) - used)
}
export function canUse(S, st, id, n, effect) {
  const a = abilityOf(S, st, id, n)
  return !!a && a.effect === effect && abilityLeft(S, st, id, n) > 0
}
function spend(S, st, id, n) {
  const a = abilityOf(S, st, id, n)
  if (!a || a.per === 'passive') return
  const cs = (st.chars[id] ??= {})
  const key = `${a.side}:${a.effect}`
  if (a.per === 'scene') {
    cs.sceneUses ??= {}
    cs.sceneUses[`${st.sceneIdx}:${key}`] = (cs.sceneUses[`${st.sceneIdx}:${key}`] ?? 0) + 1
  } else {
    cs.uses ??= {}
    cs.uses[key] = (cs.uses[key] ?? 0) + 1
  }
}
const immune = (S, st, id, n) => canUse(S, st, id, n, 'immuneStatus')

// ───────── 개인 프롤로그 ─────────
// 캐릭터를 고른 뒤 혼자 읽는 이야기. c.prologue = { pages:[{title, blocks:[{t:'p'|'choice'|'input', ...}]}], lines:{...} }
// 고른 것·쓴 것은 방의 prologue/{charId}에 모였다가, 이야기를 시작할 때 trpg.pro로 복사된다.
// 대본·대사에서 {pro.<charId>.<key>}로 꺼내 쓴다. key가 lines에 있으면 고른 답에 맞는 문장, 아니면 쓴 글(또는 고른 보기의 글).
export function prologueBlocks(S, id, n) {
  const c = charOf(S, id, n)
  return (c?.prologue?.pages ?? []).flatMap((pg) => pg.blocks ?? [])
}
export function hasPrologue(S) {
  return S.prologueEnabled !== false && S.characters.some((c) => c.prologue?.pages?.length)
}
// 빈 답은 기본값으로 채운 { charId: { key: 값 } }
export function fillPrologue(S, n, raw = {}) {
  const out = {}
  for (const c of activeChars(S, n)) {
    const ans = raw?.[c.id]?.answers ?? {}
    const row = {}
    for (const b of prologueBlocks(S, c.id, n)) {
      if (b.t === 'choice') row[b.key] = b.options.some((o) => o.id === ans[b.key]) ? ans[b.key] : b.default ?? b.options[0]?.id
      if (b.t === 'input') row[b.key] = clean(ans[b.key] ?? '') || b.default || ''
    }
    out[c.id] = row
  }
  return out
}
export function proText(S, n, pro, id, key, depth = 0) {
  const c = charOf(S, id, n)
  if (!c || !pro?.[id]) return ''
  const line = c.prologue?.lines?.[key]
  if (line) return fillPro(S, n, pro, line[pro[id][line.by]] ?? line[line.default ?? 'A'] ?? '', depth + 1)
  const v = pro[id][key]
  if (v == null) return ''
  const blk = prologueBlocks(S, id, n).find((b) => b.key === key)
  if (blk?.t === 'choice') return blk.options.find((o) => o.id === v)?.text ?? ''
  return String(v)
}
// 조사 자동 고르기: {pro.mujin.gen:가} → '칠호가' / '복순이가'… 학생이 지은 이름 뒤에 붙는 조사
const JOSA = [['이', '가'], ['은', '는'], ['을', '를'], ['과', '와'], ['아', '야'], ['이랑', '랑'], ['으로', '로'], ['이라는', '라는'], ['이에요', '예요']]
export function josa(word, p) {
  const pair = JOSA.find((x) => x.includes(p))
  if (!pair) return word + p
  const ch = String(word).trim().slice(-1)
  const code = ch.charCodeAt(0) - 0xac00
  let batchim = code >= 0 && code <= 11171 ? code % 28 : /[013678lmnr]$/i.test(ch) ? 1 : 0
  if (pair[0] === '으로' && batchim === 8) batchim = 0 // ㄹ 받침은 '로'
  return word + (batchim ? pair[0] : pair[1])
}
// {pro.x.y}만 바꾼다(방이 시작되기 전 비밀 시트 등에서도 씀)
export function fillPro(S, n, pro, text, depth = 0) {
  if (depth > 3) return String(text ?? '')
  return String(text ?? '').replace(/\{pro\.(\w+)\.(\w+)(?::([가-힣]+))?\}/g, (m, id, key, p) => {
    const v = proText(S, n, pro, id, key, depth)
    return p ? josa(v, p) : v
  })
}

// ───────── 경로 ─────────
// 's:2/b:5', 's:2/b:5/o:A/b:0', 's:2/b:3/success/b:1', 's:2/end'
export function getBeat(S, path) {
  if (path.endsWith('/end')) return { t: 'sceneEnd' }
  const parts = path.split('/')
  let node = S.scenes[Number(parts[0].slice(2))]
  let list = node.beats
  let beat = null
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i]
    if (p.startsWith('b:')) {
      beat = list[Number(p.slice(2))]
    } else if (p.startsWith('o:')) {
      list = beat.options.find((o) => o.id === p.slice(2)).beats
    } else {
      list = beat[p] // success | fail | read | skip
    }
  }
  return beat
}
const childPaths = (base, key, list) => (list ?? []).map((_, i) => `${base}/${key}/b:${i}`)

// ───────── 초기 상태 ─────────
export function newGame(S, roster, prologueRaw) {
  const n = Object.keys(roster).length
  const st = {
    v: 1, n, sceneIdx: -1, queue: [], log: [], readIdx: 0, seq: 0,
    meters: Object.fromEntries(S.meters.map((m) => [m.id, m.start])),
    flags: { unsolved: [], choices: {}, targets: {}, broadcastSent: [] },
    chars: Object.fromEntries(activeChars(S, n).map((c) => [c.id, { statuses: {}, confessed: false, uses: {}, sceneUses: {} }])),
    confessOrder: [], broadcast: {}, inputs: {}, carry: {}, final: {},
    active: null, pending: null, ended: null,
  }
  st.pro = fillPrologue(S, n, prologueRaw)
  const taken = new Set(Object.values(roster))
  st.npc = Object.keys(st.chars).filter((id) => !taken.has(id))
  st.inputs = {}
  return runNpc(S, advance(S, st, roster), roster)
}

// ───────── 조건·치환 ─────────
const known = (st, id) => !!st.chars[id]?.confessed
const selfConf = (st, id) => !!st.chars[id]?.confessed && !st.chars[id]?.exposed
export function cond(S, st, c, ctx = {}) {
  if (!c) return true
  if (c.light && !(st.meters.light >= c.light[0] && st.meters.light <= c.light[1])) return false
  // m: { 지표: [최소, 최대] }
  if (c.m && Object.entries(c.m).some(([k, [lo, hi]]) => !(st.meters[k] >= lo && st.meters[k] <= hi))) return false
  if (c.eq && st.flags[c.eq[0]] !== c.eq[1]) return false
  if (c.not && cond(S, st, c.not, ctx)) return false
  if (c.any && !c.any.some((x) => cond(S, st, x, ctx))) return false
  if (c.all && !c.all.every((x) => cond(S, st, x, ctx))) return false
  if (c.n && st.n !== c.n) return false
  if (c.npc != null && (c.npc === true ? !st.npc?.length : c.npc === false ? st.npc?.length : !isNpc(st, c.npc))) return false
  // self: 스스로 고백 / known: 고백했거나 들킴 ('all' = 모두, '$me' = 지금 판단하는 캐릭터)
  const who = (v) => (v === '$me' ? ctx.char : v)
  if (c.self && !(c.self === 'all' ? Object.keys(st.chars).every((id) => selfConf(st, id)) : selfConf(st, who(c.self)))) return false
  if (c.known && !(c.known === 'all' ? Object.keys(st.chars).every((id) => known(st, id)) : known(st, who(c.known)))) return false
  if (c.humanSelf && !humansOf(st).some((id) => selfConf(st, id))) return false
  if (c.input && !Object.values(st.inputs?.[c.input] ?? {}).some((v) => v)) return false
  // poll: [투표 id, 결과] / split: 투표 id(끝내 갈림) / final: [투표 id, 답] 모두 그 답 / mutual: 투표 id(서로를 지목)
  const P = st.flags.polls ?? {}
  if (c.poll && P[c.poll[0]]?.result !== c.poll[1]) return false
  if (c.split && !P[c.split]?.split) return false
  if (c.final && !(Object.values(P[c.final[0]]?.answers ?? {}).length && Object.values(P[c.final[0]].answers).every((v) => v === c.final[1]))) return false
  if (c.mutual) {
    const A = P[c.mutual]?.answers ?? {}
    if (!Object.entries(A).some(([x, y]) => y !== x && A[y] === x)) return false
  }
  if (c.flag && !st.flags[c.flag]) return false
  if (c.confessed && !st.chars[c.confessed]?.confessed) return false
  if (c.choice && st.flags.choices[c.choice[0]] !== c.choice[1]) return false
  if (c.target && st.flags.target !== c.target) return false
  if (c.has && !st.chars[c.has]) return false
  if (c.pro && st.pro?.[c.pro[0]]?.[c.pro[1]] !== c.pro[2]) return false
  return true
}
export function subst(S, st, text, extra = {}) {
  const tgt = st.flags.target
  const des = st.final?.designate
  const map = {
    N: String(st.n), target: tgt ? charName(S, tgt) : '', receiver: st.flags.scoreReceiver ? charName(S, st.flags.scoreReceiver) : '',
    writer: charName(S, deciderOf(S, S.scenes.length - 1, st.n)),
    designated: des && des !== 'all' ? des.map((id) => charName(S, id)).join(', ') : '',
    ...extra,
  }
  // {in.키} 함께 남긴 글(쓴 사람 한 명의 글, 여럿이면 첫 글) · {in.키.캐릭터}
  text = String(text ?? '').replace(/\{in\.(\w+)(?:\.(\w+))?\}/g, (m, k, id) => {
    const v = st.inputs?.[k] ?? {}
    return id ? v[id] ?? '' : Object.values(v).find((x) => x) ?? ''
  })
  return fillPro(S, st.n, st.pro, text).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m))
}
function pushLog(S, st, item) {
  st.seq += 1
  const it = { id: st.seq, scene: st.sceneIdx, ...item }
  if (it.kind === 'read') {
    it.readerIdx = st.readIdx
    st.readIdx += 1
  }
  st.log.push(it)
}
function mediaId(S, st, id, byLight) {
  if (!byLight) return id
  const l = st.meters.light
  return `${id}${l >= 4 ? 'a' : l >= 2 ? 'b' : 'c'}`
}

// ───────── 효과 ─────────
function clampMeter(S, st, id, val) {
  const m = S.meters.find((x) => x.id === id)
  st.meters[id] = Math.max(m.min, Math.min(m.max, val))
}
function applyFx(S, st, fxList, ctx = {}) {
  for (const fx of fxList ?? []) {
    if (fx.v) {
      if (fx.v === 'light' && fx.d < 0) {
        const doa = Object.keys(st.chars).find((id) => canUse(S, st, id, st.n, 'blockLightLoss'))
        if (doa && !ctx.noBlock) {
          st.pending = { type: 'blockLight', by: doa, d: fx.d }
          continue
        }
      }
      const before = st.meters[fx.v]
      clampMeter(S, st, fx.v, before + fx.d)
      if (fx.v === 'clock' && st.meters.clock > before) tick(S, st)
    } else if (fx.flag === 'unsolved') {
      const place = fx.add
      if (!st.flags.unsolved.includes(place)) st.flags.unsolved.push(place)
    } else if (fx.flag && 'set' in fx) {
      st.flags[fx.flag] = fx.set === '{target}' ? st.flags.target : fx.set
    } else if (fx.status && ctx.char) {
      if (!immune(S, st, ctx.char, st.n)) st.chars[ctx.char].statuses[fx.status] = true
    } else if (fx.expose) {
      // 들킴: 스스로 말하지 않았지만 드러남. 특기는 맨얼굴로 바뀐다.
      const id = fx.expose
      const cs = st.chars[id]
      if (cs && !cs.confessed) {
        cs.confessed = true
        cs.exposed = true
        st.confessOrder.push(id)
        const c = charOf(S, id, st.n)
        if (fx.text && (c.confessText || c.confessLine)) pushLog(S, st, { kind: 'read', text: subst(S, st, c.confessText ?? c.confessLine), char: id, confession: true })
        pushLog(S, st, { kind: 'guide', text: `${c.name}의 비밀이 드러났습니다. (스스로 말한 것이 아니라 들킨 것으로 기록)` })
      }
    } else if (fx.confess) {
      if (st.chars[fx.confess] && !st.chars[fx.confess].confessed) confessSuccess(S, st, {}, fx.confess)
    } else if (fx.spendMask) {
      if (!st.chars[fx.spendMask]?.confessed && abilityLeft(S, st, fx.spendMask, st.n) > 0) spend(S, st, fx.spendMask, st.n)
    } else if (fx.broadcast) {
      const who = fx.broadcast === 'target' ? st.flags.target : ctx.char
      if (who && !st.flags.broadcastSent.includes(who)) st.flags.broadcastSent.push(who)
    }
  }
}
function tick(S, st) {
  const t = S.common?.tick
  if (t) pushLog(S, st, { kind: 'tick', text: t.text, media: t.media })
}

// ───────── 진행 ─────────
function sceneStart(S, st, idx) {
  st.sceneIdx = idx
  const sc = S.scenes[idx]
  st.flags.target = null
  pushLog(S, st, { kind: 'scene', text: sc.title })
  st.queue = sc.beats.map((_, i) => `s:${idx}/b:${i}`)
  if (idx < S.scenes.length - 1) st.queue.push(`s:${idx}/end`)
}

export function advance(S, st, roster) {
  let guard = 0
  while (!st.active && !st.pending && !st.ended && guard++ < 500) {
    if (!st.queue.length) {
      if (st.sceneIdx + 1 >= S.scenes.length) break
      sceneStart(S, st, st.sceneIdx + 1)
      continue
    }
    const path = st.queue[0]
    const b = getBeat(S, path)
    if (b.if && !cond(S, st, b.if)) {
      st.queue.shift()
      continue
    }
    switch (b.t) {
      case 'read':
      case 'guide':
        pushLog(S, st, { kind: b.t, text: subst(S, st, b.text), ...(b.style ? { style: b.style } : {}) })
        st.queue.shift()
        break
      case 'media':
        pushLog(S, st, { kind: 'media', media: mediaId(S, st, b.id, b.byLight) })
        st.queue.shift()
        break
      case 'private':
        // for: 그 캐릭터 화면에만(다른 사람에게는 아무것도 보이지 않음)
        if (!b.for || st.chars[b.for]) pushLog(S, st, { kind: 'private', text: subst(S, st, b.text), note: b.note, ...(b.for ? { for: b.for } : {}) })
        st.queue.shift()
        break
      case 'common': {
        const c = S.common?.[b.id]
        if (c) pushLog(S, st, { kind: 'tick', text: c.text, media: c.media })
        st.queue.shift()
        break
      }
      case 'effect':
        st.queue.shift()
        applyFx(S, st, b.fx)
        break
      case 'answerInputs': {
        // 함께 남긴 글을 종류별로 나눠 답 문단을 붙인다(낱말 찾기)
        st.queue.shift()
        for (const [id, q] of Object.entries(st.inputs?.[b.key] ?? {})) {
          if (!q) continue
          const cat = b.cats.find((ct) => ct.kw.some((w) => q.includes(w))) ?? b.other
          if (b.intro) pushLog(S, st, { kind: 'guide', text: subst(S, st, b.intro, { name: charName(S, id), q }) })
          pushLog(S, st, { kind: 'read', text: subst(S, st, cat.text), style: b.style })
        }
        break
      }
      case 'setRoofMode':
        st.flags.roofMode = b.mode
        st.queue.shift()
        break
      case 'roofEnd':
        st.queue.shift()
        if (st.confessOrder.length >= 2) {
          pushLog(S, st, { kind: 'read', text: S.confession.roofTwoPlus })
          applyFx(S, st, [{ v: 'clock', d: 1 }])
        }
        break
      case 'ending':
        st.queue.shift()
        st.ended = computeEnding(S, st)
        break
      default:
        st.active = makeActive(S, st, path, b, roster)
    }
  }
  return st
}

function makeActive(S, st, path, b, roster) {
  const a = { path, t: b.t, sceneIdx: st.sceneIdx }
  if (b.t === 'check') {
    a.rollers = {}
    if (b.who === 'all') for (const id of Object.keys(st.chars)) a.rollers[id] = { state: 'wait' }
    else if (b.who === 'target' && st.flags.target) a.rollers[st.flags.target] = { state: 'wait' }
    else if (b.who?.startsWith?.('char:')) a.rollers[b.who.slice(5)] = { state: 'wait' }
    a.help = {}
  }
  if (b.t === 'confess') {
    a.decided = {}
    a.rolls = {}
    a.boost = {}
    a.roof = !!b.roof
    a.mode = b.roof ? st.flags.roofMode ?? 'volunteer' : 'volunteer'
    if (a.mode === 'first') {
      const f = deciderOf(S, st.sceneIdx, st.n)
      // 이미 고백한 사람이면 '먼저 말하기'는 이미 이뤄진 것으로 본다
      if (st.chars[f] && !st.chars[f].confessed) a.first = f
      else a.firstOk = !!st.chars[f]?.confessed
    }
    pushLog(S, st, { kind: 'guide', text: S.confession.guide })
  }
  if (b.t === 'input' || b.t === 'finalInput') a.done = {}
  if (b.t === 'vote' || b.t === 'poll') a.votes = {}
  if (b.t === 'choice') a.proposal = null
  return a
}

// ───────── 판정 ─────────
export function rollTarget(S, st, b, id) {
  let t = b.target
  return t
}
export function rollMods(S, st, b, id, opts = {}) {
  const c = charOf(S, opts.statFrom ?? id, st.n)
  const stats = Array.isArray(b.stat) ? b.stat : [b.stat]
  const statVal = Math.max(...stats.map((s) => c.stats[s] ?? 0))
  const cs = st.chars[id] ?? { statuses: {} }
  let mod = statVal
  const parts = [`${stats.map((s) => S.stats.find((x) => x.id === s)?.name).join('/')} ${statVal}`]
  if (cs.statuses?.tired) {
    mod -= 1
    parts.push('지침 −1')
  }
  for (const bo of b.bonus ?? []) {
    if (cond(S, st, bo.if, { char: id })) {
      mod += bo.d
      parts.push(`${bo.label} ${bo.d > 0 ? '+' : '−'}${Math.abs(bo.d)}`)
    }
  }
  if (opts.plus2) {
    mod += 2
    parts.push(`${charName(S, opts.plus2)}의 도움 +2`)
  }
  const helpers = opts.helpers ?? []
  if (helpers.length) {
    mod += helpers.length
    parts.push(`도움 +${helpers.length}`)
  }
  return { mod, parts }
}
const d6 = () => 1 + Math.floor(Math.random() * 6)

function doRoll(S, st, a, b, id, opts = {}) {
  const r = a.rollers[id] ?? (a.rollers[id] = {})
  const helpers = a.help?.[id] ?? []
  const { mod, parts } = rollMods(S, st, b, id, { statFrom: opts.statFrom, helpers, plus2: a.plus2?.[id] })
  const die = opts.die ?? d6()
  Object.assign(r, { state: 'rolled', die, mod, parts, total: die + mod, target: b.target, ok: die + mod >= b.target, by: opts.by ?? id })
  if (opts.auto) Object.assign(r, { die: null, total: null, ok: true, auto: true, parts: [opts.auto] })
  if (st.chars[id]?.statuses?.tired) delete st.chars[id].statuses.tired
}

// ───────── 고백 ─────────
export function confessTarget(S, st, a, id) {
  const C = S.confession
  let t = st.meters.bond >= C.bondEase.bond ? C.bondEase.target : C.target
  const bn = S.meters.find((m) => m.id === 'bond')?.name ?? '유대'
  const parts = [`목표 ${t}${st.meters.bond >= C.bondEase.bond ? ` (${bn} ${C.bondEase.bond} 이상)` : ''}`]
  if (a.roof) {
    t += C.roofBonus
    parts.push(`옥상 ${C.roofBonus}`)
  }
  if (a.firstOk && id !== a.first) {
    t -= 1
    parts.push('먼저 말한 사람 덕분 −1')
  }
  const cs = st.chars[id]
  if (cs.statuses.half) {
    t -= 1
    parts.push('절반의 말 −1')
  }
  if (cs.statuses.swallowed) {
    t += 1
    parts.push('삼킨 말 +1')
  }
  return { t, parts }
}
function confessSuccess(S, st, a, id) {
  const cs = st.chars[id]
  cs.confessed = true
  delete cs.statuses.half
  delete cs.statuses.swallowed
  st.confessOrder.push(id)
  clampMeter(S, st, 'bond', st.meters.bond + 1)
  const c = charOf(S, id, st.n)
  if (a.roof) {
    pushLog(S, st, { kind: 'read', text: subst(S, st, c.roofLine), char: id, confession: true })
    if (c.roofLineIf && st.chars[c.roofLineIf.confessed]?.confessed) pushLog(S, st, { kind: 'read', text: c.roofLineIf.text })
  } else if (c.confessText) {
    pushLog(S, st, { kind: 'read', text: subst(S, st, c.confessText), char: id, confession: true })
  } else {
    pushLog(S, st, { kind: 'confession', char: id, text: `“${subst(S, st, c.confessLine)}”` })
  }
  if (c.confessTail) pushLog(S, st, { kind: 'read', text: subst(S, st, c.confessTail), char: id, confession: true })
  if (st.confessOrder.length === 1 && S.confession.firstAfter) pushLog(S, st, { kind: 'read', text: S.confession.firstAfter })
  if (st.confessOrder.length === 2 && S.confession.secondAfter) pushLog(S, st, { kind: 'read', text: S.confession.secondAfter })
}

// ───────── 엔딩 ─────────
export function computeEnding(S, st) {
  // 조건을 if(일반 조건식)로 적은 시나리오: 위에서부터 처음 맞는 엔딩
  if (S.endings.some((e) => e.if)) {
    const e = S.endings.find((x) => !x.if || cond(S, st, x.if))
    return { endingId: e?.id ?? S.endings[S.endings.length - 1].id }
  }
  const n = st.n
  const k = st.confessOrder.length
  const des = st.final.designate
  const all = des === 'all'
  const vote = st.final.voteResult
  const ratio = k === n ? 'all' : k >= Math.ceil(n / 2) ? 'half' : 'low'
  const e = S.endings.find((x) => {
    const w = x.when
    if (w.vote && w.vote !== vote) return false
    if (w.designate === 'all' && !all) return false
    if (w.designate === 'wrong' && all) return false
    if (w.confessRatio === 'all' && ratio !== 'all') return false
    if (w.confessRatio === '<half' && ratio !== 'low') return false
    if (w.designate === 'wrong' && ratio === 'low') return false
    return true
  })
  return { endingId: e?.id ?? S.endings[S.endings.length - 1].id }
}

// ───────── 행동 ─────────
// action: { type, by: charId(행동하는 사람), ...payload }
// 실시간 DB는 빈 배열·빈 객체·null을 저장하지 않으므로, 읽은 상태를 항상 이 함수로 채워 쓴다.
export function norm(src) {
  const st = structuredClone(src)
  st.flags ??= {}
  st.flags.unsolved ??= []
  st.flags.broadcastSent ??= []
  st.flags.choices ??= {}
  st.flags.targets ??= {}
  st.confessOrder ??= []
  st.log ??= []
  st.queue ??= []
  st.broadcast ??= {}
  st.carry ??= {}
  st.final ??= {}
  st.chars ??= {}
  st.pro ??= {}
  st.npc ??= []
  st.inputs ??= {}
  st.flags.polls ??= {}
  st.active ??= null
  st.pending ??= null
  st.ended ??= null
  for (const cs of Object.values(st.chars)) {
    cs.statuses ??= {}
    cs.uses ??= {}
    cs.sceneUses ??= {}
  }
  const a = st.active
  if (a) {
    a.rollers ??= {}
    a.help ??= {}
    a.decided ??= {}
    a.rolls ??= {}
    a.boost ??= {}
    a.done ??= {}
    a.votes ??= {}
    a.plus2 ??= {}
    a.proposal ??= null
  }
  return st
}

export function reduce(S, prev, action, roster) {
  const next = reduceCore(S, prev, action, roster)
  return next ? runNpc(S, next, roster) : null
}

// ───────── 동반자(사람이 맡지 않은 캐릭터) ─────────
// 지금 동반자가 할 차례면 그 행동을 돌려준다. 판단 규칙은 대본의 npc 목록(위에서부터 처음 맞는 것).
function npcPick(S, st, rules, id, fallback) {
  for (const r of rules ?? []) if (cond(S, st, r.if, { char: id })) return r.opt
  return fallback
}
export function npcAction(S, st) {
  const npc = st.npc ?? []
  if (!npc.length || st.ended) return null
  if (st.pending?.type === 'blockLight' && npc.includes(st.pending.by)) return { type: 'blockLight', by: st.pending.by, block: false }
  const a = st.active
  if (!a) return null
  const b = getBeat(S, a.path)
  switch (a.t) {
    case 'choice': {
      const d = chooserOf(S, st, b)
      if (!npc.includes(d)) return null
      if (a.proposal) return { type: 'confirm', by: d }
      const opt = npcPick(S, st, b.npc, d, b.options[0].id)
      const o = b.options.find((x) => x.id === opt) ?? b.options[0]
      return { type: 'propose', by: d, opt: o.id, target: o.pick ? humansOf(st)[0] : undefined }
    }
    case 'check': {
      const w = Object.entries(a.rollers).find(([id, r]) => r.state === 'wait' && npc.includes(id))
      if (w) return { type: 'roll', by: w[0] }
      const rs = Object.keys(a.rollers)
      if (rs.length && rs.every((id) => npc.includes(id)) && Object.values(a.rollers).every((r) => r.state !== 'wait')) return { type: 'resolve', by: rs[0] }
      return null
    }
    case 'input': {
      const id = writersOf(S, st, b).find((x) => npc.includes(x) && !a.done[x])
      const tx = b.npcText && typeof b.npcText === 'object' ? b.npcText[id] ?? '' : b.npcText ?? ''
      return id ? { type: 'inputDone', by: id, text: tx } : null
    }
    case 'confess': {
      const id = npc.find((x) => !a.decided[x] && !st.chars[x].confessed)
      if (!id) return null
      if (a.first && a.first !== id && !a.decided[a.first]) return null
      // 사람이 먼저 정한 뒤에 동반자가 정한다
      if (humansOf(st).some((h) => !a.decided[h] && !st.chars[h].confessed)) return null
      return cond(S, st, S.npcConfess, { char: id }) ? { type: 'confessNpc', by: id } : { type: 'confessSkip', by: id }
    }
    case 'poll': {
      const id = npc.find((x) => !a.votes[x])
      if (!id) return null
      let opt = npcPick(S, st, b.npc, id, b.options[0].id)
      if (opt === '$follow') {
        const h = humansOf(st).find((x) => a.votes[x])
        if (!h) return null
        opt = a.votes[h]
      }
      return { type: 'pollVote', by: id, opt }
    }
    case 'vote': {
      const id = npc.find((x) => !a.votes[x])
      return id ? { type: 'vote', by: id, yes: true } : null
    }
    case 'finalInput': {
      const id = npc.find((x) => !a.done[x])
      return id ? { type: 'finalDone', by: id } : null
    }
    default:
      return null
  }
}
export function runNpc(S, st, roster) {
  for (let g = 0; g < 60; g++) {
    const act = npcAction(S, st)
    if (!act) break
    const next = reduceCore(S, st, act, roster)
    if (!next) break
    st = next
  }
  return st
}

function reduceCore(S, prev, action, roster) {
  const st = norm(prev)
  const n = st.n
  const by = action.by
  const a = st.active

  if (action.type === 'blockLight' && st.pending?.type === 'blockLight') {
    if (action.by !== st.pending.by) return null
    if (action.block) {
      spend(S, st, by, n)
      pushLog(S, st, { kind: 'ability', char: by, text: `${charName(S, by)}의 맨얼굴 특기 「여기까지야」 — 불빛이 꺼지지 않았다.` })
    } else {
      clampMeter(S, st, 'light', st.meters.light + st.pending.d)
    }
    st.pending = null
    return advance(S, st, roster)
  }
  if (action.type === 'chooseFace') {
    const c = charOf(S, by, n)
    if (!c.faceChoice || !st.chars[by]?.confessed) return null
    st.chars[by].faceIdx = action.idx
    return st
  }
  if (!a) return null
  const b = getBeat(S, a.path)
  const finish = (inserted = []) => {
    st.queue.shift()
    st.queue.unshift(...inserted)
    st.active = null
    return advance(S, st, roster)
  }

  switch (action.type) {
    case 'continue': {
      if (!['pause', 'sceneEnd'].includes(a.t)) return null
      return finish()
    }

    // 선택: 결정권자가 고르고(proposal) 확정한다. 맨얼굴 「나는 이쪽」은 제안을 되돌려 다시 토론하게 한다.
    case 'propose': {
      if (a.t !== 'choice') return null
      const decider = chooserOf(S, st, b)
      if (decider && st.chars[decider] && by !== decider) return null
      const opt = b.options.find((o) => o.id === action.opt)
      if (!opt) return null
      if (opt.pick && !action.target) return null
      a.proposal = { opt: opt.id, target: action.target ?? null }
      return st
    }
    case 'object': {
      if (a.t !== 'choice' || !a.proposal || !canUse(S, st, by, n, 'objectDecision')) return null
      spend(S, st, by, n)
      pushLog(S, st, { kind: 'ability', char: by, text: `${charName(S, by)}의 맨얼굴 특기 「나는 이쪽」 — 이의를 걸었다. 다시 토론합니다.` })
      a.proposal = null
      return st
    }
    case 'confirm': {
      if (a.t !== 'choice' || !a.proposal) return null
      const decider = chooserOf(S, st, b)
      if (decider && st.chars[decider] && by !== decider) return null
      const opt = b.options.find((o) => o.id === a.proposal.opt)
      st.flags.choices[b.id] = opt.id
      if (a.proposal.target) {
        st.flags.target = a.proposal.target
        st.flags.targets[b.id] = a.proposal.target
      }
      pushLog(S, st, { kind: 'choice', text: `${opt.label}${a.proposal.target ? ` → ${charName(S, a.proposal.target)}` : ''}`, char: decider })
      const base = `${a.path}/o:${opt.id}`
      return finish(opt.beats.map((_, i) => `${base}/b:${i}`))
    }

    // 판정
    case 'claimRoll': {
      if (a.t !== 'check' || !['one'].includes(b.who)) return null
      const live = Object.entries(a.rollers).filter(([, r]) => r.state !== 'failedOut')
      if (live.length) return null
      if (!st.chars[by]) return null
      a.rollers[by] = { state: 'wait' }
      return st
    }
    case 'help': {
      if (a.t !== 'check') return null
      const target = action.target
      if (!a.rollers[target] || a.rollers[target].state !== 'wait' || target === by) return null
      if (st.meters.bond < S.dice.helpBond) return null
      const list = (a.help[target] ??= [])
      const max = canUse(S, st, target, n, 'doubleHelp') ? 2 : 1
      if (list.includes(by)) a.help[target] = list.filter((x) => x !== by)
      else if (list.length < max) list.push(by)
      else return null
      return st
    }
    case 'roll': {
      if (a.t !== 'check') return null
      const target = action.target ?? by
      const r = a.rollers[target]
      if (!r || r.state !== 'wait') return null
      let opts = {}
      if (action.mode === 'proxy') {
        if (target === by || !canUse(S, st, by, n, 'proxyRoll')) return null
        spend(S, st, by, n)
        opts = { statFrom: by, by }
      } else if (target !== by) return null
      if (action.mode === 'borrow') {
        if (!canUse(S, st, by, n, 'borrowStat') || !st.chars[action.from]) return null
        spend(S, st, by, n)
        opts = { statFrom: action.from }
      }
      if (action.mode === 'autoStat') {
        const ab = abilityOf(S, st, by, n)
        const stats = Array.isArray(b.stat) ? b.stat : [b.stat]
        if (!ab || ab.effect !== 'autoStat' || !stats.includes(ab.stat) || abilityLeft(S, st, by, n) <= 0) return null
        spend(S, st, by, n)
        opts = { auto: `「${ab.name}」 자동 성공` }
      }
      if (action.mode === 'auto') {
        if (!b.investigate || !canUse(S, st, by, n, 'autoInvestigate')) return null
        spend(S, st, by, n)
        opts = { auto: '「정답은 이거야」 자동 성공' }
      }
      doRoll(S, st, a, b, target, opts)
      return st
    }
    case 'plus2': {
      // 맨얼굴 특기: 상대의 판정에 +2 (장면당 1회)
      if (a.t !== 'check' || !canUse(S, st, by, n, 'plus2Other')) return null
      const t = action.target
      if (t === by || a.rollers[t]?.state !== 'wait' || a.plus2[t]) return null
      spend(S, st, by, n)
      a.plus2[t] = by
      return st
    }
    case 'setSix': {
      const r = a?.rollers?.[by]
      if (a.t !== 'check' || !r || r.state !== 'rolled' || r.auto || !canUse(S, st, by, n, 'setSix')) return null
      spend(S, st, by, n)
      r.die = 6
      r.total = 6 + r.mod
      r.ok = r.total >= r.target
      r.parts = [...r.parts, '「원래 잘하니까」 주사위 6']
      return st
    }
    case 'cancelFail': {
      const r = a?.rollers?.[action.target]
      if (a.t !== 'check' || !r || r.state !== 'rolled' || r.ok || !canUse(S, st, by, n, 'cancelFail')) return null
      spend(S, st, by, n)
      r.ok = true
      r.parts = [...r.parts, `${charName(S, by)}「에이, 농담이지」 실패를 없던 일로`]
      return st
    }
    case 'rerollOther': {
      const r = a?.rollers?.[action.target]
      if (a.t !== 'check' || !r || r.state !== 'rolled' || r.ok || action.target === by || !canUse(S, st, by, n, 'rerollOther')) return null
      spend(S, st, by, n)
      a.rollers[action.target] = { state: 'wait', rerolledBy: by }
      return st
    }
    case 'resolve': {
      if (a.t !== 'check') return null
      const rs = Object.entries(a.rollers)
      if (!rs.length || rs.some(([, r]) => r.state === 'wait')) return null
      const rolled = rs.filter(([, r]) => r.state === 'rolled')
      if (b.retryUntilSuccess && !rolled.some(([, r]) => r.ok)) {
        // 실패한 사람은 물러나고 다른 사람이 이어서 시도
        for (const [id, r] of rolled) {
          pushLog(S, st, { kind: 'roll', char: id, roll: r })
          applyFx(S, st, b.failEach, { char: id })
          a.rollers[id] = { ...r, state: 'failedOut' }
        }
        if (Object.keys(a.rollers).length >= Object.keys(st.chars).length) {
          // 모두 실패했으면 그래도 문은 열린다(실패해도 이야기는 멈추지 않는다)
        } else return st
      }
      for (const [id, r] of rolled) {
        if (r.state === 'failedOut') continue
        pushLog(S, st, { kind: 'roll', char: id, roll: r })
        applyFx(S, st, r.ok ? b.successEach : b.failEach, { char: id })
      }
      const oks = rolled.filter(([, r]) => r.ok).length
      const success = b.majority || b.who === 'all' ? oks > rolled.length / 2 : oks > 0
      pushLog(S, st, { kind: 'outcome', ok: success, text: success ? '판정 성공' : '판정 실패' })
      const key = success ? 'success' : 'fail'
      return finish(childPaths(a.path, key, b[key]))
    }

    // 개인 입력: 내용은 각자 기기에 두고, 방송 한마디처럼 공유가 필요한 것만 올린다.
    case 'inputDone': {
      if (a.t !== 'input' || !st.chars[by]) return null
      const W = writersOf(S, st, b)
      if (!W.includes(by)) return null
      a.done[by] = true
      if (b.shared) {
        const text = clean(action.text) || b.default
        st.broadcast[by] = text
      }
      if (b.store) {
        // 함께 남기는 글: 대본·엔딩에서 {in.키}로 쓴다. writer가 있으면 그 캐릭터 이름으로 저장
        const text = clean(action.text, b.max) || (b.optional ? '' : subst(S, st, b.defaultFor?.[by] ?? b.default ?? ''))
        st.inputs[b.key] ??= {}
        st.inputs[b.key][b.writer ?? by] = text
      }
      if (W.every((id) => a.done[id])) return finish()
      return st
    }
    case 'forceInput': {
      if (a.t !== 'input' && a.t !== 'finalInput') return null
      return finish()
    }

    case 'skipRead': {
      if (a.t !== 'skippable') return null
      if (by !== st.flags.target || !canUse(S, st, by, n, b.skipAbility)) return null
      spend(S, st, by, n)
      return finish(childPaths(a.path, 'skip', b.skip))
    }
    case 'readAloud': {
      if (a.t !== 'skippable') return null
      return finish(childPaths(a.path, 'read', b.read))
    }

    // 고백
    case 'confessBoost': {
      if (a.t !== 'confess' || !canUse(S, st, by, n, 'confessPlus2') || action.target === by) return null
      if (a.decided[action.target]) return null
      spend(S, st, by, n)
      a.boost[action.target] = by
      return st
    }
    case 'confessAuto': {
      if (a.t !== 'confess' || !a.roof || !canUse(S, st, by, n, 'autoConfess')) return null
      const t = action.target
      if (!st.chars[t] || st.chars[t].confessed || a.decided[t]) return null
      if (a.first && !a.decided[a.first] && t !== a.first) return null
      spend(S, st, by, n)
      a.decided[t] = 'auto'
      a.rolls[t] = { auto: true, ok: true, parts: [`${charName(S, by)}「기억해 줘」`] }
      if (t === a.first) a.firstOk = true
      confessSuccess(S, st, a, t)
      return st
    }
    case 'confessTry': {
      if (a.t !== 'confess' || !st.chars[by] || st.chars[by].confessed || a.decided[by]) return null
      if (a.first && by !== a.first && !a.decided[a.first]) return null
      const c = charOf(S, by, n)
      if (action.mode === 'autoStat') {
        // 가면 특기(예: 목소리 판정 자동 성공)로 고백 판정을 건너뛴다
        const ab = abilityOf(S, st, by, n)
        if (!ab || ab.effect !== 'autoStat' || ab.stat !== S.confession.stat || abilityLeft(S, st, by, n) <= 0) return null
        spend(S, st, by, n)
        a.decided[by] = 'ok'
        a.rolls[by] = { auto: true, ok: true, parts: [`「${ab.name}」 자동 성공`] }
        pushLog(S, st, { kind: 'roll', char: by, roll: a.rolls[by], confess: true })
        confessSuccess(S, st, a, by)
        return st
      }
      const { t, parts } = confessTarget(S, st, a, by)
      const stat = c.stats[S.confession.stat]
      let mod = stat
      const p = [`${S.stats.find((x) => x.id === S.confession.stat)?.name ?? '용기'} ${stat}`, ...parts]
      if (st.chars[by].statuses.tired) {
        mod -= 1
        p.push('지침 −1')
        delete st.chars[by].statuses.tired
      }
      if (a.boost[by]) {
        mod += 2
        p.push(`${charName(S, a.boost[by])}「진심인데」 +2`)
      }
      const die = d6()
      const ok = die + mod >= t
      a.decided[by] = ok ? 'ok' : 'fail'
      a.rolls[by] = { die, mod, total: die + mod, target: t, ok, parts: p }
      pushLog(S, st, { kind: 'roll', char: by, roll: a.rolls[by], confess: true })
      if (ok) {
        if (by === a.first) a.firstOk = true
        confessSuccess(S, st, a, by)
      } else {
        delete st.chars[by].statuses.swallowed
        st.chars[by].statuses.half = true
        pushLog(S, st, { kind: 'read', text: `${charName(S, by)}의 말은 절반만 나왔다.` })
      }
      return st
    }
    case 'confessNpc': {
      if (a.t !== 'confess' || !isNpc(st, by) || st.chars[by].confessed || a.decided[by]) return null
      a.decided[by] = 'auto'
      confessSuccess(S, st, a, by)
      return st
    }
    case 'confessSkip': {
      if (a.t !== 'confess' || !st.chars[by] || a.decided[by]) return null
      if (a.first && by === a.first) {
        // 먼저 말하겠다던 사람이 넘기면 일반 방식으로 돌아간다
        a.first = null
      }
      a.decided[by] = 'skip'
      if (a.mode === 'all') {
        clampMeter(S, st, 'bond', st.meters.bond - 1)
        pushLog(S, st, { kind: 'guide', text: `${charName(S, by)}은(는) 차례를 넘겼다. (유대 −1)` })
      }
      return st
    }
    case 'confessEnd': {
      if (a.t !== 'confess') return null
      const undecided = Object.keys(st.chars).filter((id) => !a.decided[id] && !st.chars[id].confessed)
      if (a.mode === 'all' && undecided.length) return null
      if (a.mode === 'first' && a.first && !a.decided[a.first]) return null
      return finish()
    }

    // 최종 지목·투표·입력
    case 'designate': {
      if (a.t !== 'designate') return null
      const writer = deciderOf(S, st.sceneIdx, n)
      if (st.chars[writer] && by !== writer) return null
      const ids = action.all ? 'all' : (action.chars ?? []).filter((id) => st.chars[id])
      if (ids !== 'all' && !ids.length) return null
      st.final.designate = ids !== 'all' && ids.length === Object.keys(st.chars).length ? 'all' : ids
      pushLog(S, st, { kind: 'choice', char: writer, text: st.final.designate === 'all' ? `답안: ${S.answerAll}` : `답안: ${ids.map((id) => charName(S, id)).join(', ')}` })
      return finish()
    }
    // 각자 고르는 질문(poll): 모두 고르면 정리. agree면 답이 갈릴 때 한 번 더, 그래도 갈리면 split.
    case 'pollVote': {
      if (a.t !== 'poll' || !st.chars[by] || a.votes[by]) return null
      if (!b.options.some((o) => o.id === action.opt)) return null
      a.votes[by] = action.opt
      const ids = Object.keys(st.chars)
      if (!ids.every((id) => a.votes[id])) return st
      const vals = ids.map((id) => a.votes[id])
      const same = vals.every((v) => v === vals[0])
      st.flags.polls ??= {}
      if (b.agree && !same && !a.round2) {
        a.round2 = true
        a.votes = {}
        pushLog(S, st, { kind: 'guide', text: b.againText ?? '답이 갈렸습니다. 한 번 더 상의한 뒤 다시 고릅니다.' })
        return st
      }
      const label = (v) => b.options.find((o) => o.id === v)?.label ?? v
      st.flags.polls[b.id] = { answers: { ...a.votes }, result: same ? vals[0] : null, split: !same }
      if (b.leaveOpt) st.flags.leaver = ids.find((id) => a.votes[id] === b.leaveOpt) ?? b.leaveDefault ?? null
      if (b.private) pushLog(S, st, { kind: 'guide', text: b.doneText ?? '모두 골랐습니다. 서로의 답은 엔딩에서 알게 됩니다.' })
      else pushLog(S, st, { kind: 'choice', text: same ? `${b.resultLabel ?? '결정'}: ${label(vals[0])}` : `${b.resultLabel ?? '결정'}: 끝내 갈렸습니다 (${ids.map((id) => `${charName(S, id)} ${label(a.votes[id])}`).join(' · ')})` })
      return finish()
    }
    case 'vote': {
      if (a.t !== 'vote' || !st.chars[by]) return null
      a.votes[by] = action.yes ? 'yes' : 'no'
      return st
    }
    case 'revote': {
      if (a.t !== 'vote' || !canUse(S, st, by, n, 'revote')) return null
      if (Object.keys(st.chars).some((id) => !a.votes[id])) return null
      spend(S, st, by, n)
      pushLog(S, st, { kind: 'ability', char: by, text: `${charName(S, by)}의 맨얼굴 특기 「같이 가자」 — 다시 투표합니다.` })
      a.votes = {}
      return st
    }
    case 'closeVote': {
      if (a.t !== 'vote' || Object.keys(st.chars).some((id) => !a.votes[id])) return null
      const yes = Object.values(a.votes).filter((v) => v === 'yes').length
      st.final.voteResult = yes > Object.keys(st.chars).length / 2 ? 'yes' : 'no'
      st.final.voteCount = { yes, no: Object.keys(st.chars).length - yes }
      pushLog(S, st, { kind: 'guide', text: st.final.voteResult === 'yes' ? `종을 울리기로 했습니다. (찬성 ${yes})` : `아직은 울리지 않기로 했습니다. (찬성 ${yes})` })
      return finish()
    }
    case 'finalDone': {
      if (a.t !== 'finalInput' || !st.chars[by]) return null
      a.done[by] = true
      st.carry[by] = action.shareGroup ? clean(action.take) || null : null
      if (Object.keys(st.chars).every((id) => a.done[id])) return finish()
      return st
    }
    default:
      return null
  }
}

// ───────── 입력 정리 ─────────
const BAD = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새', '좆', '존나', '미친놈', '미친년', '꺼져', '엿먹']
export function clean(text, max = MAX_INPUT) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  for (const w of BAD) t = t.split(w).join('○'.repeat(w.length))
  return t
}
const CRISIS = ['죽고 싶', '죽고싶', '자살', '자해', '사라지고 싶', '사라지고싶', '살기 싫', '살기싫', '끝내고 싶', '죽어버리', '죽을래']
export const hasCrisis = (...texts) => texts.some((t) => CRISIS.some((w) => String(t ?? '').includes(w)))

// 엔딩 조립(모둠 화면)
export function endingView(S, st) {
  const e = S.endings.find((x) => x.id === st.ended?.endingId)
  // 문단은 글 또는 {if, text}(조건이 맞을 때만)
  // {media}는 엔딩 중간에 넣는 이미지·영상(조건부 가능)
  const paras = (e?.paras ?? []).filter((p) => typeof p === 'string' || cond(S, st, p.if)).map((p) => (typeof p === 'string' ? subst(S, st, p) : p.media ? { media: p.media } : { text: subst(S, st, p.text), style: p.style }))
  // 엔딩 뒤에 덧붙는 문단(예: 숨김 지표에 따른 마지막 문단)
  if (!e?.noTail) for (const t of S.endingTails ?? []) if (cond(S, st, t.if)) paras.push(subst(S, st, t.text))
  const world = []
  const W = S.world ?? {}
  if (W.unsolved) for (const place of st.flags.unsolved ?? []) world.push(subst(S, st, W.unsolved, { place }))
  const sent = (st.flags.broadcastSent ?? []).map((id) => st.broadcast?.[id]).filter(Boolean)
  if (sent.length) world.push({ broadcast: sent, text: W.broadcast, tail: W.broadcastTail })
  if (st.flags.scoreReceiver) world.push(subst(S, st, W.score))
  const light = (W.light ?? []).find((x) => st.meters.light >= x.range[0] && st.meters.light <= x.range[1])?.text
  const carry = Object.keys(st.chars).map((id) => st.carry?.[id] ?? null)
  return { ending: e, paras, world, light, carry }
}
