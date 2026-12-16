import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsProvider } from '../../state/settings'
import App from '../../App'
import { Captions } from './Captions'
import type { SpeechRecognitionEventLike } from '../../lib/speech/recognition'

class MockRecognition {
  static instances: MockRecognition[] = []
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  onresult: ((e: SpeechRecognitionEventLike) => void) | null = null
  onstart: (() => void) | null = null
  onend: (() => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  started = false

  constructor() {
    MockRecognition.instances.push(this)
  }

  start() {
    this.started = true
  }

  stop() {
    this.started = false
    this.onend?.()
  }

  abort() {}
}

function lastRec(): MockRecognition {
  return MockRecognition.instances[MockRecognition.instances.length - 1]
}

function fireResult(text: string, isFinal: boolean) {
  act(() => {
    lastRec().onresult?.({
      resultIndex: 0,
      results: [{ isFinal, 0: { transcript: text }, length: 1 }],
    })
  })
}

function renderCaptions() {
  return render(
    <SettingsProvider>
      <Captions />
    </SettingsProvider>,
  )
}

type W = { webkitSpeechRecognition?: unknown }

beforeEach(() => {
  MockRecognition.instances = []
  ;(window as unknown as W).webkitSpeechRecognition = MockRecognition
})

afterEach(() => {
  delete (window as unknown as W).webkitSpeechRecognition
})

describe('Captions', () => {
  it('keeps recognition, text, size and keyboard focus through the full-screen reader', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '全画面' }))
    expect(MockRecognition.instances).toHaveLength(0)
    expect(screen.getByRole('dialog', { name: 'じまく' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    act(() => lastRec().onstart?.())
    fireResult('こんにちは', true)
    await user.click(screen.getByRole('button', { name: '文字を大きく' }))
    const size = screen.getByRole('log').style.fontSize
    await user.click(screen.getByRole('button', { name: '全画面終了' }))
    expect(screen.getByRole('button', { name: '全画面' })).toHaveFocus()
    expect(screen.getByRole('log')).toHaveTextContent('こんにちは')
    expect(screen.getByRole('log').style.fontSize).toBe(size)
    await user.click(screen.getByRole('button', { name: '全画面' }))
    fireResult('お元気ですか', false)
    expect(screen.getByRole('log')).toHaveTextContent('お元気ですか')
    expect(MockRecognition.instances).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: '字幕をとめる' }))
    expect(screen.getByRole('button', { name: '字幕をはじめる' })).toBeVisible()
  })

  it.each(['language-not-supported', 'audio-capture'])('stops and offers writing for %s errors', async (error) => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    act(() => lastRec().onerror?.({ error }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ひつだんを開く' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '字幕をはじめる' })).toBeInTheDocument()
  })

  it('explains copy failure without losing captions', async () => {
    const user = userEvent.setup()
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    fireResult('保存したい字幕', true)
    await user.click(screen.getByRole('button', { name: '全文をコピー' }))
    expect(screen.getByRole('status')).toHaveTextContent('コピーできませんでした')
    expect(screen.getByText('保存したい字幕')).toBeInTheDocument()
    copy.mockRestore()
  })
  it('shows the unsupported message when SpeechRecognition is missing', () => {
    delete (window as unknown as W).webkitSpeechRecognition
    renderCaptions()
    expect(screen.getByText(/このブラウザは音声認識に対応していません/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ひつだんを開く' })).toBeInTheDocument()
  })

  it('starts recognition with continuous interim results in Japanese', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    const rec = lastRec()
    expect(screen.getAllByText('音声認識を開始しています…').length).toBeGreaterThan(0)
    act(() => rec.onstart?.())
    expect(screen.queryByText('音声認識を開始しています…')).toBeNull()
    expect(rec.started).toBe(true)
    expect(rec.continuous).toBe(true)
    expect(rec.interimResults).toBe(true)
    expect(rec.lang).toBe('ja-JP')
    expect(screen.getByRole('button', { name: '字幕をとめる' })).toBeInTheDocument()
  })

  it('renders interim then final captions', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))

    fireResult('こんに', false)
    expect(screen.getByText('こんに')).toHaveClass('cap-interim')

    fireResult('こんにちは', true)
    expect(screen.getByText('こんにちは')).not.toHaveClass('cap-interim')
    expect(screen.queryByText('こんに')).not.toBeInTheDocument()
  })

  it('keeps unchanged interim segments and appends each final only once', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    const result = (transcript: string, isFinal = false) => ({ 0: { transcript }, isFinal, length: 1 })
    const final = result('最初', true)
    const interim = result('途中')
    act(() => lastRec().onresult?.({ resultIndex: 0, results: [final, interim] }))
    act(() => lastRec().onresult?.({ resultIndex: 2, results: [final, interim, result('です')] }))
    expect(screen.getAllByText('最初')).toHaveLength(1)
    expect(screen.getByText('途中です')).toHaveClass('cap-interim')
  })

  it('ignores a late end and error from the previous language', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    const previous = lastRec()
    previous.stop = () => {}
    await user.click(screen.getByRole('radio', { name: 'English' }))
    fireResult('new words', false)
    act(() => {
      previous.onerror?.({ error: 'network' })
      previous.onend?.()
    })
    expect(screen.getByText('new words')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: '字幕をとめる' })).toBeInTheDocument()
  })

  it('retains only final captions between tools, clears on request and resets on remount', async () => {
    const user = userEvent.setup()
    const openRoute = (route: string) => act(() => {
      window.history.replaceState(null, '', '#/' + route)
      window.dispatchEvent(new Event('hashchange'))
    })
    openRoute('captions')
    const app = render(<App />)
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    const rec = lastRec()
    fireResult('確定した行', true)
    fireResult('暫定の行', false)
    openRoute('board')
    expect(rec.started).toBe(false)
    openRoute('captions')
    expect(screen.getByText('確定した行')).toBeVisible()
    expect(screen.queryByText('暫定の行')).toBeNull()
    expect(screen.getByRole('button', { name: '字幕をはじめる' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '字幕を消す' }))
    openRoute('board')
    openRoute('captions')
    expect(screen.queryByText('確定した行')).toBeNull()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    fireResult('再読み込み前', true)
    app.unmount()
    render(<App />)
    expect(screen.queryByText('再読み込み前')).toBeNull()
    openRoute('home')
  })

  it('clears captions', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    fireResult('テストです', true)
    await user.click(screen.getByRole('button', { name: '字幕を消す' }))
    expect(screen.queryByText('テストです')).not.toBeInTheDocument()
    expect(screen.getByText('ここに字幕が表示されます')).toBeInTheDocument()
  })

  it('changes the font size setting via the stepper', async () => {
    const user = userEvent.setup()
    renderCaptions()
    const bigger = screen.getByRole('button', { name: '文字を大きく' })
    await user.click(bigger)
    const saved = JSON.parse(localStorage.getItem('otomado:settings:v1')!)
    expect(screen.getByText('4 / 6')).toBeVisible()
    expect(screen.getByText('認識する言語')).toBeVisible()
    expect(saved.captionScale).toBe(4)
  })

  it('shows an error message on network failure', async () => {
    const user = userEvent.setup()
    renderCaptions()
    await user.click(screen.getByRole('button', { name: '字幕をはじめる' }))
    act(() => {
      lastRec().onerror?.({ error: 'network' })
    })
    expect(screen.getByRole('alert')).toHaveTextContent(/音声認識サービスに接続できませんでした/)
  })
})
