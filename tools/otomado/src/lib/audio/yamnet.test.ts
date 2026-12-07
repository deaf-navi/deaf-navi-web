import { afterEach, expect, it, vi } from 'vitest'

const model = vi.hoisted(() => ({ dispose: vi.fn() }))
const loadGraphModel = vi.hoisted(() => vi.fn(async () => model))
vi.mock('@tensorflow/tfjs', () => ({ ready: async () => {}, loadGraphModel }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
  model.dispose.mockClear()
  loadGraphModel.mockClear()
})

it('ローカルが200のHTMLを返しても公式クラスマップを試す', async () => {
  vi.stubEnv('OTOMADO_LOCAL_CLASS_MAP', '1')
  vi.stubEnv('OTOMADO_LOCAL_MODEL', '1')
  const { YamnetClassifier, NUM_CLASSES } = await import('./yamnet')
  const csv = Array.from({ length: NUM_CLASSES }, (_, i) => `${i},id,Sound ${i}`).join('\n')
  const fetchMap = vi.fn()
    .mockResolvedValueOnce(new Response('<!doctype html>'))
    .mockResolvedValueOnce(new Response(csv))
  vi.stubGlobal('fetch', fetchMap)
  vi.spyOn(YamnetClassifier.prototype, 'classify').mockResolvedValue([])
  await expect(YamnetClassifier.load()).resolves.toBeInstanceOf(YamnetClassifier)
  expect(fetchMap).toHaveBeenCalledTimes(2)
  expect(loadGraphModel).toHaveBeenCalledWith('model/yamnet/model.json')
  expect(model.dispose).not.toHaveBeenCalled()
})

it('欠損したクラスマップが両配信元で返ればモデルを解放する', async () => {
  vi.stubEnv('OTOMADO_LOCAL_CLASS_MAP', '1')
  const { YamnetClassifier } = await import('./yamnet')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('520,id,Last')))
  await expect(YamnetClassifier.load()).rejects.toThrow('Missing class name')
  expect(model.dispose).toHaveBeenCalledOnce()
})

it('未同梱のビルドはモデルとクラス表を公式配信元から一度ずつ読む', async () => {
  vi.stubEnv('OTOMADO_LOCAL_MODEL', '0')
  vi.stubEnv('OTOMADO_LOCAL_CLASS_MAP', '0')
  const { YamnetClassifier, NUM_CLASSES } = await import('./yamnet')
  const csv = Array.from({ length: NUM_CLASSES }, (_, i) => `${i},id,Sound ${i}`).join('\n')
  const fetchMap = vi.fn(async () => new Response(csv))
  vi.stubGlobal('fetch', fetchMap)
  vi.spyOn(YamnetClassifier.prototype, 'classify').mockResolvedValue([])
  await YamnetClassifier.load()
  expect(loadGraphModel).toHaveBeenCalledExactlyOnceWith('https://tfhub.dev/google/tfjs-model/yamnet/tfjs/1', { fromTFHub: true })
  expect(fetchMap).toHaveBeenCalledExactlyOnceWith('https://raw.githubusercontent.com/tensorflow/models/master/research/audioset/yamnet/yamnet_class_map.csv')
})
