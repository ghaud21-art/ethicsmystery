// 윤리미스터리 시나리오 JSON 검사기
// 사용: node .claude/skills/ethicsmystery-content-json/scripts/validate.mjs <파일.json> [...]
// 저장소 루트에서 실행한다(미스터리룸은 src/mysteryroom/schema.js 검사기를 그대로 쓴다).
import fs from 'fs'
import path from 'path'

const SUPPORTED = ['1.0', '1.1', '1.2', 'tanmun-1.0', 'tanmun-2.0', 'room-2.0', 'missedscene-1.0', 'missedscene-2.0', 'trpg-1.0']

function nestedArrays(x, p = '$', out = []) {
  if (Array.isArray(x)) x.forEach((v, i) => { if (Array.isArray(v)) out.push(`${p}[${i}]`); nestedArrays(v, `${p}[${i}]`, out) })
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) nestedArrays(v, `${p}.${k}`, out)
  return out
}
const str = (v) => typeof v === 'string' && v.trim().length > 0

function common(s, E, W) {
  if (!str(s.scenarioId) || !/^[a-z0-9_]+$/.test(s.scenarioId)) E('scenarioId는 영문 소문자·숫자·_ 조합이어야 합니다')
  if (!SUPPORTED.includes(s.schemaVersion)) E(`schemaVersion '${s.schemaVersion}'은 지원하지 않습니다 (${SUPPORTED.join(', ')})`)
  if (!str(s.meta?.title)) E('meta.title이 필요합니다')
  if (s.published !== false) W('published는 false로 두고 관리자가 확인 후 공개하는 것을 권장합니다')
  // 미스터리룸은 저장할 때 firestoreCodec이 배열 안 배열을 감싸 주므로 검사하지 않는다
  if (s.contentType !== 'mysteryroom') for (const p of nestedArrays(s)) E(`배열 안에 배열이 있습니다(Firestore 저장 불가): ${p}`)
}

function tanmun(s, E, W) {
  if (s.contentType !== 'tanmun') E("contentType은 'tanmun'이어야 합니다")
  for (const k of ['publicInfo', 'truth']) if (!str(s[k])) E(`${k}가 필요합니다`)
  if (!Array.isArray(s.canonicalFacts) || s.canonicalFacts.length < 5) E('canonicalFacts가 5개 이상 필요합니다')
  const V = ['네', '아니오', '그럴수도', '중요하지않음', '반려']
  ;(s.fewShots ?? []).forEach((f, i) => { if (!str(f.question) || !V.includes(f.verdict)) E(`fewShots[${i}]: question과 verdict(${V.join('/')})가 필요합니다`) })
  if (!Array.isArray(s.slots) || !s.slots.length) E('slots가 필요합니다')
  ;(s.slots ?? []).forEach((x, i) => { if (!str(x.name) || !str(x.criteria)) E(`slots[${i}]: name, criteria가 필요합니다`) })
  ;(s.clues ?? []).forEach((c, i) => { if (!str(c.title) || !str(c.content)) E(`clues[${i}]: title, content가 필요합니다`) })
  if (!Array.isArray(s.reflectionPrompts) || !s.reflectionPrompts.length) E('reflectionPrompts가 필요합니다')
  if (s.endings?.length) {
    const opts = new Set((s.epilogue?.options ?? []).map((o) => o.id))
    s.endings.forEach((e) => {
      if (!str(e.id) || !str(e.title) || !str(e.text)) E(`endings ${e.id}: id, title, text가 필요합니다`)
      if (e.when?.choice && !opts.has(e.when.choice)) E(`endings ${e.id}: when.choice '${e.when.choice}'가 epilogue.options에 없습니다`)
    })
    const ns = s.endings.findIndex((e) => e.when?.noSubmit)
    if (ns > 0) W('noSubmit 결말은 endings 맨 앞에 두세요')
  }
  if (s.guestAllowed === undefined) W('guestAllowed가 없습니다 (aiOpenAccess면 true)')
  if (s.schemaVersion === 'tanmun-2.0') tanmunCase(s, E, W)
}

// 탐문 수사 2.0 — 장소·핫스팟·퍼즐·용의자의 연결을 검사한다
function tanmunCase(s, E, W) {
  const clueIds = new Set((s.clues ?? []).map((c) => c.id))
  const puzzleIds = new Set((s.puzzles ?? []).map((p) => p.id))
  ;(s.clues ?? []).forEach((c, i) => { if (!str(c.id)) E(`clues[${i}]: id가 필요합니다`) })
  if (!(s.locations ?? []).length) E('locations가 필요합니다')
  if (!(s.suspects ?? []).length) E('suspects가 필요합니다')
  if (s.blurMode && !['always', 'tap', 'off'].includes(s.blurMode)) E("blurMode는 always/tap/off 중 하나입니다")
  const reach = new Set()
  for (const l of s.locations ?? []) {
    if (!str(l.id) || !str(l.name)) E('locations: id, name이 필요합니다')
    for (const c of [...(l.unlock?.clues ?? []), ...(l.unlock?.anyClues ?? [])]) if (!clueIds.has(c)) E(`locations ${l.id}.unlock: 없는 단서 ${c}`)
    for (const h of l.hotspots ?? []) {
      const r = h.rect ?? {}
      if (![r.x, r.y, r.w, r.h].every((n) => typeof n === 'number' && n >= 0 && n <= 1)) E(`hotspot ${h.id}: rect x,y,w,h는 0~1 비율이어야 합니다`)
      if (h.clueId) { if (!clueIds.has(h.clueId)) E(`hotspot ${h.id}: 없는 단서 ${h.clueId}`); reach.add(h.clueId) }
      else if (h.puzzleId) { if (!puzzleIds.has(h.puzzleId)) E(`hotspot ${h.id}: 없는 퍼즐 ${h.puzzleId}`) }
      else E(`hotspot ${h.id}: clueId나 puzzleId가 필요합니다`)
    }
    if (l.sensitive && !l.imageBlur) W(`locations ${l.id}: 민감 장면인데 imageBlur(블러 사본) 파일 이름이 없습니다`)
  }
  for (const p of s.puzzles ?? []) {
    if (!['code', 'choice'].includes(p.type)) E(`puzzle ${p.id}: type은 code/choice`)
    if (!str(p.answer)) E(`puzzle ${p.id}: answer가 필요합니다`)
    if (p.type === 'choice' && !(p.options ?? []).some((o) => o.id === p.answer)) E(`puzzle ${p.id}: answer가 options에 없습니다`)
    for (const c of [...(p.needs ?? []), ...(p.rewards ?? [])]) if (!clueIds.has(c)) E(`puzzle ${p.id}: 없는 단서 ${c}`)
    for (const c of p.rewards ?? []) reach.add(c)
  }
  for (const c of clueIds) if (!reach.has(c)) E(`단서 ${c}: 핫스팟이나 퍼즐로 얻을 방법이 없습니다`)
  for (const sp of s.suspects ?? []) {
    for (const k of ['id', 'name', 'role', 'persona', 'publicStatement']) if (!str(sp[k])) E(`suspect ${sp.id}: ${k}가 필요합니다`)
    const secretIds = new Set((sp.secrets ?? []).map((x) => x.id))
    for (const x of sp.secrets ?? []) {
      if (!str(x.text)) E(`${sp.id}.${x.id}: text가 필요합니다`)
      const u = x.unlock ?? {}
      for (const c of [...(u.clues ?? []), ...(u.anyClues ?? [])]) if (!clueIds.has(c)) E(`${sp.id}.${x.id}: 없는 단서 ${c}`)
      for (const r of u.requires ?? []) if (!secretIds.has(r)) E(`${sp.id}.${x.id}: 없는 비밀 ${r}`)
      if (!u.clues && !u.anyClues && u.minTrust == null && !u.requires) W(`${sp.id}.${x.id}: 열리는 조건이 없어 첫 질문에 바로 열릴 수 있습니다`)
    }
    for (const l of sp.lies ?? []) for (const c of l.brokenBy ?? []) if (!clueIds.has(c)) E(`${sp.id}.${l.id}: 없는 단서 ${c}`)
  }
}

function murder(s, E, W) {
  if (s.contentType && s.contentType !== 'murder') E("contentType은 'murder'여야 합니다")
  const chars = s.characters ?? []
  const charIds = new Set(chars.map((c) => c.id))
  const npcIds = new Set([...chars.filter((c) => c.npcCard).map((c) => c.id), ...(s.npcs ?? []).map((n) => n.id)])
  const items = [...(s.clues?.phase1?.items ?? []), ...(s.clues?.phase2?.items ?? [])]
  const clueIds = new Set(items.map((c) => c.id))
  if (chars.filter((c) => c.isCulprit).length !== 1) E('isCulprit: true인 인물이 정확히 1명이어야 합니다')
  if (!(s.meta?.supportedPlayerCounts ?? []).length) E('meta.supportedPlayerCounts가 필요합니다')
  const mask = chars.some((c) => c.minPlayers != null)
  if (mask) {
    for (const n of s.meta.supportedPlayerCounts) {
      const players = chars.filter((c) => (c.minPlayers ?? 0) <= n)
      if (players.length !== n) E(`${n}인일 때 플레이어 배역이 ${players.length}명입니다 (minPlayers 확인)`)
      chars.filter((c) => (c.minPlayers ?? 0) > n && !c.npcCard).forEach((c) => E(`${n}인에서 ${c.id}가 NPC가 되는데 npcCard가 없습니다`))
    }
    if (chars.find((c) => c.isCulprit)?.minPlayers > Math.min(...s.meta.supportedPlayerCounts)) E('범인은 모든 인원에서 플레이어 배역이어야 합니다(minPlayers)')
  }
  items.forEach((c) => {
    if (c.owner && !charIds.has(c.owner) && !npcIds.has(c.owner)) E(`단서 ${c.id}: 없는 owner '${c.owner}'`)
    ;(c.requiresClueIds ?? []).forEach((r) => !clueIds.has(r) && E(`단서 ${c.id}: requiresClueIds에 없는 단서 '${r}'`))
    if (c.npcMode && !['investigation', 'keyEvidence'].includes(c.npcMode)) E(`단서 ${c.id}: npcMode는 investigation/keyEvidence`)
  })
  const npcs = [...chars.filter((c) => c.npcCard).map((c) => ({ id: c.id, ...c.npcCard })), ...(s.npcs ?? [])]
  npcs.forEach((n) => {
    if (n.investigationClueId && !clueIds.has(n.investigationClueId)) E(`NPC ${n.id}: 없는 조사 카드 '${n.investigationClueId}'`)
    const levels = (n.keys ?? []).map((k) => k.level)
    if (!levels.includes(1) || !levels.includes(2)) W(`NPC ${n.id}: 1차·2차 열쇠(level 1, 2)를 모두 두는 것을 권장합니다`)
    ;(n.keys ?? []).forEach((k) => {
      ;(k.clueIds ?? []).forEach((id) => !clueIds.has(id) && E(`NPC ${n.id} 열쇠: 없는 단서 '${id}'`))
      ;(k.npcSecrets ?? []).forEach((x) => !npcIds.has(x.split(':')[0]) && E(`NPC ${n.id} 열쇠: 없는 NPC 비밀 '${x}'`))
      if (!str(k.secret)) E(`NPC ${n.id} level ${k.level}: secret이 필요합니다`)
    })
  })
  const steps = s.resolutionPhase?.steps ?? []
  const acc = steps.find((x) => x.id === 'accusation')
  if (!acc) E("resolutionPhase.steps에 id 'accusation'이 필요합니다")
  const verdict = steps.find((x) => x.id === 'verdict')
  const verdictIds = new Set((verdict?.options ?? []).map((o) => o.id))
  if (verdict && !str(s.truth)) E('판결(verdict) 스텝이 있으면 진상 요약 truth가 필요합니다')
  if (!verdict && !steps.find((x) => x.id === 'moral_choice')) W('moral_choice 또는 verdict 스텝이 없습니다')
  const endings = s.endings ?? []
  if (endings.some((e) => e.condition && !e.when)) E('endings에 옛 형식 condition 문자열이 있습니다. when 객체로 바꾸세요')
  if (endings.filter((e) => e.when?.fallback).length !== 1) E('when.fallback: true 결말이 정확히 1개 있어야 합니다')
  endings.forEach((e) => {
    const w = e.when ?? {}
    ;[...(w.cluesFound ?? []), ...(w.cluesNotFound ?? [])].forEach((id) => !clueIds.has(id) && E(`결말 ${e.id}: 없는 단서 '${id}'`))
    ;(w.revealed ?? []).forEach((alt) => alt.split('|').forEach((a) => !clueIds.has(a) && !npcIds.has(a.split(':')[0]) && E(`결말 ${e.id}: revealed의 '${a}'가 없습니다`)))
    if (w.accused && !charIds.has(w.accused) && !(acc?.options ?? []).some((o) => (o.id ?? o) === w.accused)) E(`결말 ${e.id}: accused '${w.accused}'가 없습니다`)
    if (w.verdict && !verdictIds.has(w.verdict)) E(`결말 ${e.id}: verdict '${w.verdict}'가 판결안에 없습니다`)
    if (!str(e.title) || !str(e.message)) E(`결말 ${e.id}: title, message가 필요합니다`)
  })
  chars.forEach((c) => {
    if (c.secretRevealClueId && !clueIds.has(c.secretRevealClueId)) E(`인물 ${c.id}: secretRevealClueId '${c.secretRevealClueId}'가 없습니다`)
    if ((c.secretLayers ?? []).length < 2) W(`인물 ${c.id}: 비밀 2층(secretLayers)을 권장합니다`)
  })
}

function missed(s, E, W) {
  if (s.contentType !== 'missedscene') E("contentType은 'missedscene'이어야 합니다")
  if (s.schemaVersion === 'missedscene-1.0') {
    if (!Array.isArray(s.scenes) || !s.scenes.length) E('scenes가 필요합니다')
    return
  }
  if (s.mode !== 'investigation') E("missedscene-2.0은 mode: 'investigation'이 필요합니다")
  const locs = s.locations ?? []
  const clueIds = new Set([...(s.startClues ?? []).map((c) => c.id), ...locs.flatMap((l) => (l.clues ?? []).map((c) => c.id))])
  const charIds = new Set((s.characters ?? []).map((c) => c.id))
  const locIds = new Set(locs.map((l) => l.id))
  locs.forEach((l) => {
    if (l.character && !charIds.has(l.character)) E(`장소 ${l.id}: 없는 인물 '${l.character}'`)
    ;(l.unlock?.anyClue ?? []).forEach((id) => !clueIds.has(id) && E(`장소 ${l.id} unlock: 없는 단서 '${id}'`))
    if (l.unlock?.anyClueFrom && !locIds.has(l.unlock.anyClueFrom)) E(`장소 ${l.id} unlock: 없는 장소 '${l.unlock.anyClueFrom}'`)
    ;(l.unlock?.visited ?? []).forEach((id) => !locIds.has(id) && E(`장소 ${l.id} unlock: 없는 장소 '${id}'`))
    ;(l.clues ?? []).forEach((c) => {
      if (!['easy', 'normal', 'hard', 'fake'].includes(c.difficulty)) E(`단서 ${c.id}: difficulty는 easy/normal/hard/fake`)
      if (c.kind === 'image' && !str(c.image)) E(`단서 ${c.id}: image 파일 이름이 필요합니다`)
    })
  })
  const placed = locs.flatMap((l) => l.clues ?? []).filter((c) => c.hotspot?.at?.length).length
  if (placed) W(`단서 ${placed}개에 hotspot.at(위치)이 들어 있습니다 — 다시 올리면 관리자가 '단서 위치 지정'에서 찍은 위치를 덮어씁니다`)
  ;(s.characters ?? []).forEach((c) => {
    ;(c.flip?.anyOf ?? []).forEach((g, i) => {
      if (Array.isArray(g)) E(`인물 ${c.id} flip.anyOf[${i}]: {clues:[...]} 객체로 써야 합니다`)
      ;(g.clues ?? []).forEach((id) => !clueIds.has(id) && E(`인물 ${c.id} flip: 없는 단서 '${id}'`))
    })
  })
  ;(s.links ?? []).forEach((l) => l.clues.forEach((id) => !clueIds.has(id) && E(`잇기 ${l.id}: 없는 단서 '${id}'`)))
  ;(s.timeline?.cards ?? []).forEach((t) => [...(t.revealBy ?? []), ...(t.altBy ?? [])].forEach((id) => !clueIds.has(id) && !charIds.has(id) && E(`시간표 ${t.id}: 없는 단서/인물 '${id}'`)))
  const need = ['convenient', 'machine', 'half', 'anonymous', 'whole']
  const have = new Set((s.endings ?? []).map((e) => e.id))
  need.forEach((id) => !have.has(id) && E(`결말 id '${id}'가 필요합니다`))
  const q = Object.fromEntries((s.report?.questions ?? []).map((x) => [x.id, x]))
  ;['who', 'when', 'why'].forEach((k) => { if (!q[k]) E(`report.questions에 '${k}'가 필요합니다`); else if (!q[k].options?.some((o) => o.id === q[k].answer)) E(`report ${k}: answer가 options에 없습니다`) })
  if (q.who && !q.who.options?.some((o) => o.id === q.who.machineOption)) W('report who: machineOption(비인간 선택지)이 options에 없습니다')
  const dids = (s.decisions ?? []).map((d) => d.id)
  ;['d3', 'd4', 'd5'].forEach((id) => !dids.includes(id) && W(`결정 ${id}가 없습니다 (결말 판정에 쓰임)`))
}

async function room(s, E) {
  const schema = path.resolve('src/mysteryroom/schema.js')
  if (!fs.existsSync(schema)) return E('저장소 루트에서 실행하세요 (src/mysteryroom/schema.js가 필요)')
  const { validateRoom } = await import(schema)
  validateRoom(s).forEach(E)
}

let failed = 0
function trpg(s, E, W) {
  if (s.schemaVersion !== 'trpg-1.0') E("schemaVersion은 'trpg-1.0'이어야 합니다")
  for (const k of ['meta', 'rules', 'dice', 'stats', 'meters', 'confession', 'characters', 'scenes', 'endings', 'world', 'epilogue', 'reflectionPrompts', 'media']) if (s[k] == null) E(`${k} 필드가 없습니다`)
  const media = s.media ?? {}
  const ids = new Set((s.characters ?? []).map((c) => c.id))
  const need = (id, where) => { if (id && !media[id]) W(`media 표에 없는 미디어 id ${id} (${where})`) }
  for (const c of s.characters ?? []) {
    need(c.portrait, c.id); need(c.sheetMedia, c.id); need(c.epilogueMedia, c.id)
    if (!c.mask || !(c.face || c.faceChoice)) E(`${c.id}: mask와 face(또는 faceChoice)가 필요합니다`)
    if (!Array.isArray(c.epilogue) || c.epilogue.length !== 2) E(`${c.id}: epilogue는 [고백함, 안 함] 두 문단`)
    const pros = [c.prologue, ...Object.values(c.variants ?? {}).map((v) => v.prologue)].filter(Boolean)
    for (const pr of pros) {
      if (!Array.isArray(pr.pages) || !pr.pages.length) E(`${c.id}: prologue.pages가 비었습니다`)
      const keys = new Set()
      for (const pg of pr.pages ?? []) for (const b of pg.blocks ?? []) {
        if (!['p', 'choice', 'input'].includes(b.t)) E(`${c.id}: prologue 블록 종류 ${b.t}`)
        if (b.t === 'choice' && !(b.key && (b.options ?? []).length >= 2)) E(`${c.id}: prologue 고르기에는 key와 보기 2개 이상`)
        if (b.t === 'input' && !(b.key && b.default)) E(`${c.id}: prologue 쓰기에는 key와 default가 필요합니다`)
        if (b.key) keys.add(b.key)
      }
      for (const [k, ln] of Object.entries(pr.lines ?? {})) if (!keys.has(ln.by)) E(`${c.id}: prologue.lines.${k}의 by(${ln.by})가 고르기 key가 아닙니다`)
    }
  }
  // {pro.캐릭터.키}가 실제 프롤로그의 key나 lines를 가리키는지
  for (const m of JSON.stringify(s).matchAll(/\{pro\.(\w+)\.(\w+)(?::[가-힣]+)?\}/g)) {
    const c = (s.characters ?? []).find((x) => x.id === m[1])
    const prs = c ? [c.prologue, ...Object.values(c.variants ?? {}).map((v) => v.prologue)].filter(Boolean) : []
    const ok = prs.some((pr) => pr.lines?.[m[2]] || (pr.pages ?? []).some((pg) => (pg.blocks ?? []).some((b) => b.key === m[2])))
    if (!ok) E(`${m[0]}: 그런 캐릭터·프롤로그 key가 없습니다`)
  }
  for (const n of s.meta?.supportedPlayerCounts ?? []) {
    const active = new Set((s.characters ?? []).filter((c) => (c.minPlayers ?? 0) <= n).map((c) => c.id))
    // 활성 캐릭터가 인원보다 많으면 남는 캐릭터는 대본이 움직이는 동반자(npc)가 된다
    if (active.size < n) E(`${n}인일 때 활성 캐릭터 수가 ${active.size}명입니다`)
    if (active.size > n) W(`${n}인일 때 캐릭터 ${active.size - n}명은 동반자(대본)가 맡습니다. 선택에 npc 규칙이 없으면 사람이 대신 고릅니다`)
    for (const sc of s.scenes ?? []) { const d = typeof sc.decider === 'string' ? sc.decider : sc.decider?.[String(n)]; if (d && !active.has(d)) E(`${sc.id}: ${n}인 결정권자 ${d}가 활성 캐릭터가 아닙니다`) }
  }
  const T = new Set(['read', 'guide', 'media', 'private', 'common', 'effect', 'setRoofMode', 'roofEnd', 'ending', 'pause', 'choice', 'check', 'input', 'skippable', 'confess', 'designate', 'vote', 'finalInput', 'poll', 'answerInputs'])
  const walk = (bs, where) => (bs ?? []).forEach((b, i) => {
    if (!T.has(b.t)) E(`${where}[${i}]: 알 수 없는 beat 종류 ${b.t}`)
    if (b.t === 'media' && !b.byLight) need(b.id, where)
    if (b.t === 'choice') { if (b.decider && b.decider !== 'scene' && !ids.has(b.decider)) E(`${where}: decider ${b.decider} 없음`); (b.options ?? []).forEach((o) => walk(o.beats, `${where}/${o.id}`)) }
    if (b.t === 'check') { for (const k of ['success', 'fail']) walk(b[k], `${where}/${k}`); if (!b.stat || !b.target) E(`${where}: check에는 stat, target이 필요합니다`) }
    if (b.t === 'skippable') { walk(b.read, `${where}/read`); walk(b.skip, `${where}/skip`) }
    if (b.t === 'poll' && !(b.id && (b.options ?? []).length >= 2)) E(`${where}: poll에는 id와 보기 2개 이상`)
    if (b.t === 'answerInputs' && !(b.key && b.cats?.length && b.other)) E(`${where}: answerInputs에는 key, cats, other가 필요합니다`)
    if (b.t === 'input' && b.store && !b.key) E(`${where}: store 입력에는 key가 필요합니다`)
    if (b.t === 'input' && b.writer && !ids.has(b.writer)) E(`${where}: writer ${b.writer} 없음`)
  })
  for (const sc of s.scenes ?? []) walk(sc.beats, sc.id)
  if (!(s.scenes ?? []).some((sc) => (sc.beats ?? []).some((b) => b.t === 'ending'))) E('ending beat가 없습니다')
  for (const e of s.endings ?? []) need(e.media, e.id)
  // if로 고르는 엔딩: 마지막 하나는 조건 없이(그 밖의 경우) 두는 것이 안전하다
  if ((s.endings ?? []).some((e) => e.if) && s.endings[s.endings.length - 1].if) W('엔딩을 if로 고를 때 마지막 엔딩은 if 없이 두세요(아무것도 맞지 않을 때)')
  const meterIds = new Set((s.meters ?? []).map((m) => m.id))
  if (!meterIds.has('bond')) W("신뢰·유대 지표 id는 'bond'여야 고백 난이도와 도와주기가 작동합니다")
}

for (const f of process.argv.slice(2)) {
  const errors = [], warns = []
  const E = (m) => errors.push(m), W = (m) => warns.push(m)
  let s
  try { s = JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { console.log(`✗ ${f}\n  JSON 파싱 실패: ${e.message}`); failed++; continue }
  common(s, E, W)
  if (s.contentType === 'trpg' || s.schemaVersion === 'trpg-1.0') trpg(s, E, W)
  else if (s.contentType === 'tanmun' || String(s.schemaVersion).startsWith('tanmun-')) tanmun(s, E, W)
  else if (s.contentType === 'mysteryroom' || String(s.schemaVersion).startsWith('room-')) await room(s, E)
  else if (s.contentType === 'missedscene' || String(s.schemaVersion).startsWith('missedscene')) missed(s, E, W)
  else murder(s, E, W)
  console.log(`${errors.length ? '✗' : '✓'} ${f} (${s.contentType ?? 'murder'} / ${s.schemaVersion})`)
  errors.forEach((m) => console.log('  오류: ' + m))
  warns.forEach((m) => console.log('  참고: ' + m))
  if (errors.length) failed++
}
process.exit(failed ? 1 : 0)
