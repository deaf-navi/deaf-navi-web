import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SettingsProvider } from '../../state/settings'
import type { EngineConfig, SoundEngineCallbacks } from '../../lib/audio/engine'
import { HISTORY_KEY } from './history'
import { useSoundWatch } from './useSoundWatch'

let callbacks: SoundEngineCallbacks
vi.mock('../../lib/audio/engine', () => ({
  SoundEngine: class {
    constructor(_: EngineConfig, cb: SoundEngineCallbacks) { callbacks = cb }
    start = async () => true
    stop = () => {}
  },
}))

it('保存済み履歴を保ち、保存を選んだ間の検知だけを次の画面にも表示する', async () => {
  const old = { id: 'old', at: 100, score: 1, category: 'loud' }
  localStorage.setItem(HISTORY_KEY, JSON.stringify([old, null, { ...old, id: 'invalid', at: 1e20 }]))
  const { result, unmount } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  expect(result.current.saveHistory).toBe(false)
  expect(result.current.savedEvents).toEqual([old])
  await act(() => result.current.start())
  const detect = () => act(() => callbacks.onEvent({ category: 'chime', score: 1 }))
  detect()
  act(() => result.current.toggleSaveHistory(true))
  detect()
  act(() => result.current.toggleSaveHistory(false))
  detect()
  expect(result.current.alertCount).toBe(3)
  expect(result.current.sessionEvents).toHaveLength(2)
  expect(result.current.savedEvents).toHaveLength(2)
  unmount()
  const next = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  expect(next.result.current.savedEvents).toHaveLength(2)
  expect(next.result.current.savedEvents[1]).toEqual(old)
  expect(next.result.current.sessionEvents).toHaveLength(0)
})

it.each(['null', '{}', '"text"'])('不正な履歴 %s は空欄で表示する', (data) => {
  localStorage.setItem(HISTORY_KEY, data)
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  expect(result.current.savedEvents).toEqual([])
})
