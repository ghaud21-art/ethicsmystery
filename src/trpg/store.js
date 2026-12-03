// TRPG 방 동기화. 보안 규칙을 새로 배포하지 않도록 미스터리룸과 같은 mysteryRooms/{code} 경로를 쓰고
// meta.kind = 'trpg'로 구분한다. 게임 상태는 rooms/{code}/trpg 하나에 두고 모든 행동을 트랜잭션으로 적용한다.
import { useEffect, useState, useCallback } from 'react'
import { ref, onValue, set, get, update, runTransaction, remove } from 'firebase/database'
import { db } from '../firebase/firebaseConfig'
import { newGame, reduce, activeChars, hasPrologue } from './engine.js'

const ROOT = 'mysteryRooms'
const roomRef = (code, sub = '') => ref(db, `${ROOT}/${code}${sub ? '/' + sub : ''}`)

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export async function createTrpgRoom({ scenarioId, playerCount, name, uid }) {
  for (let i = 0; i < 5; i++) {
    const code = randomCode()
    const snap = await get(roomRef(code, 'meta'))
    if (snap.exists()) continue
    await set(roomRef(code), {
      meta: { scenarioId, hostUid: uid, playerCount, status: 'waiting', kind: 'trpg', createdAt: Date.now() },
      players: { [uid]: { name, joinedAt: Date.now() } },
    })
    return code
  }
  throw new Error('방 코드를 만들지 못했습니다. 다시 시도해 주세요.')
}

// 관리자 테스트 방 — 가상의 모둠원으로 자리를 모두 채우고 바로 이야기를 시작한다.
// 관리자는 화면 위 전환 막대로 아무 캐릭터나 되어 볼 수 있고, 자리마다 새 탭으로 열 수도 있다(실시간 동기화).
export async function createTestRoom({ scenarioId, S, playerCount, uid }) {
  // 1인 플레이처럼 사람보다 캐릭터가 많으면 앞에서부터 사람 수만큼만 자리를 채운다(나머지는 대본이 움직임)
  const chars = activeChars(S, playerCount).slice(0, playerCount)
  for (let i = 0; i < 5; i++) {
    const code = randomCode()
    const snap = await get(roomRef(code, 'meta'))
    if (snap.exists()) continue
    const players = {}
    const claims = {}
    chars.forEach((c, k) => {
      const pid = k === 0 ? uid : `test-${k + 1}`
      players[pid] = { name: k === 0 ? '선생님' : `테스트 ${k + 1}`, charId: c.id, joinedAt: Date.now() }
      claims[c.id] = pid
    })
    // 개인 프롤로그가 있으면 프롤로그 단계(대기실)부터, 없으면 바로 이야기부터
    if (hasPrologue(S)) {
      await set(roomRef(code), {
        meta: { scenarioId, hostUid: uid, playerCount, status: 'waiting', kind: 'trpg', test: true, createdAt: Date.now() },
        players, claims,
      })
      return code
    }
    const roster = Object.fromEntries(Object.entries(players).map(([u, p]) => [u, p.charId]))
    const trpg = JSON.parse(JSON.stringify(newGame(S, roster)))
    await set(roomRef(code), {
      meta: { scenarioId, hostUid: uid, playerCount, status: 'playing', kind: 'trpg', test: true, createdAt: Date.now(), startedAt: Date.now() },
      players, claims, trpg,
    })
    return code
  }
  throw new Error('테스트 방을 만들지 못했습니다. 다시 시도해 주세요.')
}

export async function joinTrpgRoom({ code, name, uid }) {
  const snap = await get(roomRef(code))
  const room = snap.val()
  if (!room?.meta || room.meta.kind !== 'trpg') throw new Error('그런 방이 없습니다. 코드를 확인해 주세요.')
  if (room.players?.[uid]) return room.meta
  if (room.meta.status !== 'waiting') throw new Error('이미 시작한 방입니다.')
  if (Object.keys(room.players ?? {}).length >= room.meta.playerCount) throw new Error('방이 가득 찼습니다.')
  await set(roomRef(code, `players/${uid}`), { name, joinedAt: Date.now() })
  return room.meta
}

export async function peekTrpgRoom(code) {
  const snap = await get(roomRef(code, 'meta'))
  const meta = snap.val()
  if (!meta || meta.kind !== 'trpg') throw new Error('그런 방이 없습니다.')
  return meta
}

export function useTrpgRoom(code) {
  const [room, setRoom] = useState(undefined)
  const [error, setError] = useState(null)
  useEffect(() => {
    if (!code) return
    return onValue(roomRef(code), (s) => setRoom(s.val()), (e) => setError(e.message))
  }, [code])
  return { room, error }
}

// 캐릭터 고르기 — claims/{charId}에 먼저 쓴 사람이 가진다. 비밀 시트를 읽고 1회 바꿀 수 있다.
export async function claimChar(code, uid, charId, prevCharId, isSwap) {
  const r = await runTransaction(roomRef(code, `claims/${charId}`), (cur) => (cur && cur !== uid ? undefined : uid))
  if (!r.committed) throw new Error('다른 사람이 먼저 골랐어요.')
  const updates = { [`players/${uid}/charId`]: charId }
  if (prevCharId && prevCharId !== charId) updates[`claims/${prevCharId}`] = null
  if (isSwap) updates[`players/${uid}/swapUsed`] = true
  await update(roomRef(code), updates)
}
export async function releaseChar(code, uid, charId) {
  await update(roomRef(code), { [`claims/${charId}`]: null, [`players/${uid}/charId`]: null })
}

export function rosterOf(room) {
  return Object.fromEntries(Object.entries(room?.players ?? {}).filter(([, p]) => p.charId).map(([u, p]) => [u, p.charId]))
}

export async function startTrpg(code, S, room) {
  const roster = rosterOf(room)
  const st = JSON.parse(JSON.stringify(newGame(S, roster, room.prologue)))
  await update(roomRef(code), { trpg: st, 'meta/status': 'playing', 'meta/startedAt': Date.now() })
}

// 개인 프롤로그 — 고른 것·쓴 것·읽은 쪽. 캐릭터별로 따로 저장한다.
export async function savePrologue(code, charId, patch) {
  const updates = {}
  for (const [k, v] of Object.entries(patch)) updates[`prologue/${charId}/${k}`] = v
  await update(roomRef(code), updates)
}

// 모든 행동은 여기로 — 트랜잭션 안에서 엔진의 reduce를 실행한다. 거절된 행동(null)은 아무것도 바꾸지 않는다.
export async function dispatch(code, S, room, action) {
  const roster = rosterOf(room)
  let rejected = false
  await runTransaction(roomRef(code, 'trpg'), (cur) => {
    if (!cur) return cur
    const next = reduce(S, cur, action, roster)
    if (!next) {
      rejected = true
      return undefined
    }
    rejected = false
    return JSON.parse(JSON.stringify(next))
  })
  return !rejected
}

export async function finishRoom(code) {
  await update(roomRef(code, 'meta'), { status: 'ended', endedAt: Date.now() })
}
export async function deleteRoom(code) {
  await remove(roomRef(code))
}
export async function setAttention(code, on) {
  await update(roomRef(code), { attention: on ? Date.now() : null })
}

// ───────── 개인 입력 (내 기기에만) ─────────
const LKEY = (code, uid) => `ethicsmystery.trpg.${code}.${uid}`
export function usePrivate(code, uid) {
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(LKEY(code, uid))) ?? {}
    } catch {
      return {}
    }
  }
  const [data, setData] = useState(read)
  // 테스트 방에서 다른 캐릭터로 바꾸면 그 캐릭터의 개인 글을 다시 읽는다
  useEffect(() => {
    setData(read())
  }, [code, uid]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = useCallback(
    (patch) =>
      setData((d) => {
        const next = { ...d, ...patch }
        try {
          localStorage.setItem(LKEY(code, uid), JSON.stringify(next))
        } catch {
          // 저장소를 못 써도 이번 화면에서는 계속 쓸 수 있다
        }
        return next
      }),
    [code, uid],
  )
  return [data, save]
}
