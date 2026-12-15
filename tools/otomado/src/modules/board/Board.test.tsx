import { describe, expect, it } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsProvider } from '../../state/settings'
import { Board } from './Board'
import { BOARD_HISTORY_KEY, phrasesKey } from './phrases'

function renderBoard() {
  return render(
    <SettingsProvider>
      <Board />
    </SettingsProvider>,
  )
}

describe('Board', () => {
  it('restores a cleared draft in memory and forgets it after new input', async () => {
    const user = userEvent.setup()
    renderBoard()
    const input = screen.getByLabelText('ひつだん')
    await user.type(input, 'メモです')
    await user.click(screen.getByRole('button', { name: '消す' }))
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    await user.click(screen.getByRole('button', { name: '元に戻す' }))
    expect(input).toHaveValue('メモです')
    await user.click(screen.getByRole('button', { name: '消す' }))
    await user.type(input, '別の文')
    expect(screen.queryByRole('button', { name: '元に戻す' })).toBeNull()
    expect(Object.values(localStorage).join('')).not.toContain('メモです')
  })

  it('only saves displayed messages after opting in, and preserves prior history', async () => {
    const user = userEvent.setup()
    localStorage.setItem(BOARD_HISTORY_KEY, JSON.stringify(['以前の筆談']))
    renderBoard()
    const save = screen.getByRole('checkbox', { name: /履歴に残す/ })
    const input = screen.getByLabelText('ひつだん')
    expect(save).not.toBeChecked()
    await user.type(input, '今回の筆談')
    await user.click(screen.getByRole('button', { name: '大きく表示' }))
    await user.keyboard('{Escape}')
    expect(JSON.parse(localStorage.getItem(BOARD_HISTORY_KEY)!)).toEqual(['以前の筆談'])
    await user.click(save)
    await user.click(screen.getByRole('button', { name: '大きく表示' }))
    expect(JSON.parse(localStorage.getItem(BOARD_HISTORY_KEY)!)).toEqual(['今回の筆談', '以前の筆談'])
  })

  it('preserves the draft and returns focus to the quick phrase after showing it', async () => {
    const user = userEvent.setup()
    renderBoard()
    const input = screen.getByLabelText('ひつだん')
    await user.type(input, '下書き')
    const quick = screen.getByRole('button', { name: 'ゆっくり、はっきり話してください' })
    await user.click(quick)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleDescription('ゆっくり、はっきり話してください')
    expect(within(dialog).queryByRole('button', { name: '書き直す' })).toBeNull()
    await user.keyboard('{Escape}')
    expect(input).toHaveValue('下書き')
    expect(quick).toHaveFocus()
  })

  it('disables the show button until text is entered', async () => {
    const user = userEvent.setup()
    renderBoard()
    const show = screen.getByRole('button', { name: '大きく表示' })
    expect(show).toBeDisabled()
    await user.type(screen.getByLabelText('ひつだん'), 'こんにちは')
    expect(show).toBeEnabled()
  })

  it('shows text fullscreen and flips it', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.type(screen.getByLabelText('ひつだん'), 'トイレはどこですか')
    await user.click(screen.getByRole('button', { name: '大きく表示' }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('トイレはどこですか')).toBeInTheDocument()

    const flip = within(dialog).getByRole('button', { name: /反転/ })
    expect(flip).toHaveAttribute('aria-pressed', 'false')
    await user.click(flip)
    expect(flip).toHaveAttribute('aria-pressed', 'true')
    expect(dialog.querySelector('.board-show-stage')).toHaveClass('flipped')
  })

  it('closes with Escape and returns to compose', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.type(screen.getByLabelText('ひつだん'), 'テスト')
    await user.click(screen.getByRole('button', { name: '大きく表示' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // テキストは残る（続きから編集できる）
    expect(screen.getByLabelText('ひつだん')).toHaveValue('テスト')
  })

  it('shows a quick phrase directly', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.click(screen.getByRole('button', { name: 'ゆっくり、はっきり話してください' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('ゆっくり、はっきり話してください')).toBeInTheDocument()
  })

  it('shows English UI and English quick phrases when English is selected', () => {
    localStorage.setItem('otomado:settings:v1', JSON.stringify({ lang: 'en' }))
    renderBoard()

    expect(screen.getByRole('heading', { name: 'Writing' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Please write it down.' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ゆっくり、はっきり話してください' })).not.toBeInTheDocument()
  })

  it('shows with Ctrl+Enter', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.type(screen.getByLabelText('ひつだん'), '駅はどこですか')
    await act(async () => {
      await user.keyboard('{Control>}{Enter}{/Control}')
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('adds and deletes a phrase, persisting to localStorage', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.type(screen.getByLabelText('ひつだん'), '新しい定型文')
    await user.click(screen.getByRole('button', { name: 'いまの文を定型文に追加' }))
    expect(JSON.parse(localStorage.getItem(phrasesKey('ja'))!)).toContain('新しい定型文')

    await user.click(screen.getByRole('button', { name: '定型文を編集' }))
    await user.click(screen.getByRole('button', { name: '定型文「新しい定型文」を削除' }))
    expect(JSON.parse(localStorage.getItem(phrasesKey('ja'))!)).not.toContain('新しい定型文')
  })
})
