import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsProvider } from '../../state/settings'
import { useSoundWatch } from './useSoundWatch'

vi.mock('../../lib/audio/yamnet', () => ({
  YAMNET_INPUT_SAMPLES: 15600,
  YamnetClassifier: { load: async () => ({ classify: async () => [] }) },
}))

afterEach(() => vi.unstubAllGlobals())

function microphoneRequests() {
  const pending: Array<{
    resolve: (stream: MediaStream) => void
    reject: (error: DOMException) => void
  }> = []
  const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve, reject) => {
    pending.push({ resolve, reject })
  }))
  vi.stubGlobal('navigator', { language: 'ja', mediaDevices: { getUserMedia } })
  return pending
}

it('取消後の古い許可エラーで、次の開始処理やその停止を妨げない', async () => {
  const requests = microphoneRequests()
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  let first!: Promise<void>
  let second!: Promise<void>
  act(() => { first = result.current.start() })
  act(() => result.current.stop())
  act(() => { second = result.current.start() })
  await act(async () => {
    requests[0].reject(new DOMException('', 'NotAllowedError'))
    await first
  })
  expect(result.current.status).toBe('starting')
  act(() => result.current.stop())
  const stop = vi.fn()
  await act(async () => {
    requests[1].resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream)
    await second
  })
  expect(stop).toHaveBeenCalledOnce()
  expect(result.current.status).toBe('idle')
})

it.each([
  ['NotAllowedError', 'mic-denied'],
  ['NotFoundError', 'mic-unavailable'],
  ['NotReadableError', 'mic-unavailable'],
])('%s の原因に合うメッセージを選び、再試行できる', async (error, status) => {
  const requests = microphoneRequests()
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  await act(async () => {
    const started = result.current.start()
    requests[0].reject(new DOMException('', error))
    await started
  })
  expect(result.current.status).toBe(status)
  act(() => { void result.current.start() })
  expect(requests).toHaveLength(2)
})

it('画面離脱後にマイクが許可された場合も取得したトラックを閉じる', async () => {
  const requests = microphoneRequests()
  const { result, unmount } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  let started!: Promise<void>
  act(() => { started = result.current.start() })
  unmount()
  const stop = vi.fn()
  requests[0].resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream)
  await started
  expect(stop).toHaveBeenCalledOnce()
})

it('準備中にマイクが切断されたらトラックとAudioContextを解放し、再開できる', async () => {
  const requests = microphoneRequests()
  const close = vi.fn(async () => {})
  let resume!: () => void
  vi.stubGlobal('AudioContext', class extends EventTarget {
    resume = () => new Promise<void>((resolve) => { resume = resolve })
    close = close
  })
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  let started!: Promise<void>
  await act(async () => {
    started = result.current.start()
    requests[0].resolve({
      getAudioTracks: () => [track],
      getTracks: () => [track],
    } as unknown as MediaStream)
  })
  act(() => { track.dispatchEvent(new Event('ended')) })
  expect(result.current.status).toBe('mic-unavailable')
  expect(close).toHaveBeenCalledOnce()
  expect(track.stop).toHaveBeenCalledOnce()
  act(() => { void result.current.start() })
  await act(async () => {
    resume()
    await started
  })
  expect(result.current.status).toBe('starting')
  expect(requests).toHaveLength(2)
})

it('通知テストはプレビューを表示し、検知履歴に保存しない', () => {
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  act(() => result.current.testAlert())
  expect(result.current.activeAlert).toMatchObject({ preview: true, category: 'chime' })
  expect(result.current.savedEvents).toEqual([])
  expect(result.current.sessionEvents).toEqual([])
  expect(localStorage.getItem('otomado:soundHistory:v1')).toBeNull()
})

it.each(['suspended', 'interrupted'])('監視中に AudioContext が %s になったら停止する', async (state) => {
  const requests = microphoneRequests()
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const node = { connect: vi.fn(), disconnect: vi.fn() }
  class TestContext extends EventTarget {
    state = 'running'
    sampleRate = 48000
    resume = vi.fn(async () => {})
    close = vi.fn(async () => {})
    createMediaStreamSource = () => node
    createAnalyser = () => ({ ...node, fftSize: 2048 })
    createGain = () => ({ ...node, gain: { value: 1 } })
    createScriptProcessor = () => ({ ...node, onaudioprocess: null })
  }
  const ctx = new TestContext()
  vi.stubGlobal('AudioContext', class { constructor() { return ctx } })
  const { result } = renderHook(useSoundWatch, { wrapper: SettingsProvider })
  await act(async () => {
    const started = result.current.start()
    requests[0].resolve({
      getAudioTracks: () => [track],
      getTracks: () => [track],
    } as unknown as MediaStream)
    await started
  })
  expect(result.current.status).toBe('running')
  act(() => {
    ctx.state = state
    ctx.dispatchEvent(new Event('statechange'))
  })
  expect(result.current.status).toBe('mic-unavailable')
  expect(track.stop).toHaveBeenCalledOnce()
  expect(ctx.close).toHaveBeenCalledOnce()
})
