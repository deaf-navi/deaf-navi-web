import { describe, expect, it } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

describe('App shell', () => {
  it('keeps the same tool order and returns focus when the site menu closes', async () => {
    const user = userEvent.setup()
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'アプリ内ナビゲーション' })
    expect(within(nav).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual([
      '#/', '#/board', '#/captions', '#/sound', '#/settings',
    ])
    const toggle = screen.getByRole('button', { name: 'Deaf Navi メニュー' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    await user.click(toggle)
    await user.click(screen.getByRole('heading', { name: 'おとまど' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('offers writing first and explains microphone requirements before opening a tool', () => {
    render(<App />)
    const list = screen.getByRole('navigation', { name: 'ホーム' })
    const links = within(list).getAllByRole('link')
    expect(links.map(a => a.getAttribute('href'))).toEqual(['#/board', '#/captions', '#/sound'])
    expect(links[0]).toHaveTextContent('マイク不要')
    expect(links[1]).toHaveTextContent('対応ブラウザ')
    expect(links[2]).toHaveTextContent('火災警報器や緊急通報の代わりには使えません')
  })

  it('uses the shared text size preference and keeps it across tools and reloads', async () => {
    localStorage.setItem('dn-font', 'large')
    const user = userEvent.setup()
    const app = render(<App />)
    expect(document.documentElement.dataset.font).toBe('large')
    await user.click(screen.getByRole('button', { name: '文字をさらに大きく' }))
    expect(document.documentElement.dataset.font).toBe('xlarge')
    expect(localStorage.getItem('dn-font')).toBe('xlarge')
    await act(async () => {
      window.location.hash = '#/board'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(document.documentElement.dataset.font).toBe('xlarge')
    app.unmount()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '文字を標準に戻す' }))
    expect(document.documentElement.dataset.font).toBeUndefined()
    expect(localStorage.getItem('dn-font')).toBeNull()
  })

  it('keeps an unfinished board message across tools without saving it to storage', async () => {
    const user = userEvent.setup()
    const app = render(<App />)
    const navigate = async (route: string) => act(async () => {
      window.location.hash = `#/${route}`
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await navigate('board')
    await user.type(screen.getByLabelText('ひつだん'), '入力途中のメッセージ')
    await navigate('settings')
    await navigate('board')
    expect(screen.getByLabelText('ひつだん')).toHaveValue('入力途中のメッセージ')
    expect(Object.values(localStorage).join('')).not.toContain('入力途中のメッセージ')
    app.unmount()
    render(<App />)
    expect(screen.getByLabelText('ひつだん')).toHaveValue('')
  })

  it('renders the home screen with the three tools', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'おとまど' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'アプリ内ナビゲーション' })
    expect(nav).toBeInTheDocument()
  })

  it('renders the complete app shell in English and updates page metadata', () => {
    localStorage.setItem('otomado:settings:v1', JSON.stringify({ lang: 'en' }))
    render(<App />)

    expect(screen.getByRole('heading', { name: 'OtoMado' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'App navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Deaf Navi Web' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('OtoMado — A window to see sound.')
  })

  it('switches and persists the app language from the home screen', async () => {
    const user = userEvent.setup()
    render(<App />)

    const languageGroup = screen.getByRole('group', { name: '言語 / Language' })
    await user.click(within(languageGroup).getByRole('radio', { name: 'EN English' }))

    expect(screen.getByRole('heading', { name: 'OtoMado' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(JSON.parse(localStorage.getItem('otomado:settings:v1')!)).toMatchObject({ lang: 'en' })
  })

  it('has a skip link as the first focusable element', () => {
    render(<App />)
    expect(screen.getByText('本文へスキップ')).toHaveAttribute('href', '#main-content')
  })

  it('identifies itself as a Deaf Navi Web extension and links back', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'おとまど' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Deaf Navi Web へ戻る' })).toHaveAttribute(
      'href',
      '../index.html',
    )
  })

  it.each(['aurora', 'dark', 'light', 'green'])('applies the %s theme', (theme) => {
    localStorage.setItem('otomado:settings:v1', JSON.stringify({ lang: 'ja', theme }))
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe(theme)
  })

  it('navigates via hash changes and marks the current page', async () => {
    render(<App />)
    await act(async () => {
      window.location.hash = '#/board'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByRole('heading', { name: 'ひつだん' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '言語 / Language' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'アプリ内ナビゲーション' })
    const current = nav.querySelector('[aria-current="page"]')
    expect(current).toHaveTextContent('ひつだん')
  })

  it('falls back to home for unknown hashes', async () => {
    render(<App />)
    await act(async () => {
      window.location.hash = '#/unknown'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByRole('heading', { name: 'おとまど' })).toBeInTheDocument()
  })
})
