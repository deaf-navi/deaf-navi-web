import { afterEach, expect, it, vi } from 'vitest'

const model = vi.hoisted(() => ({ dispose: vi.fn() }))
vi.mock('@tensorflow/tfjs', () => ({ ready: async () => {}, loadGraphModel: async () => model }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetModules()
  model.dispose.mockClear()
})

it('ローカルが200のHTMLを返しても公式クラスマップを試す', async () => {
  const { YamnetClassifier, NUM_CLASSES } = await import('./yamnet')
  const csv = Array.from({ length: NUM_CLASSES }, (_, i) => `${i},id,Sound ${i}`).join('\n')
  const fetchMap = vi.fn()
    .mockResolvedValueOnce(new Response('<!doctype html>'))
    .mockResolvedValueOnce(new Response(csv))
  vi.stubGlobal('fetch', fetchMap)
  vi.spyOn(YamnetClassifier.prototype, 'classify').mockResolvedValue([])
  await expect(YamnetClassifier.load()).resolves.toBeInstanceOf(YamnetClassifier)
  expect(fetchMap).toHaveBeenCalledTimes(2)
  expect(model.dispose).not.toHaveBeenCalled()
})

it('欠損したクラスマップが両配信元で返ればモデルを解放する', async () => {
  const { YamnetClassifier } = await import('./yamnet')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('520,id,Last')))
  await expect(YamnetClassifier.load()).rejects.toThrow('Missing class name')
  expect(model.dispose).toHaveBeenCalledOnce()
})
