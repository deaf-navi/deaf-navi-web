import { ToolHeading, Chevron, ExpandIcon } from '../../components/ToolArt'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSettings } from '../../state/settings'
import { AutoFitText } from './AutoFitText'
import { loadJSON, saveJSON } from '../../lib/storage'
import { IconFlip, IconPlus, IconX } from '../../components/icons'
import {
  addPhrase,
  MAX_PHRASES,
  loadBoardHistory,
  loadPhrases,
  pushHistory,
  removePhraseAt,
  saveBoardHistory,
  savePhrases,
} from './phrases'

export function Board({ draft = '', onDraftChange }: { draft?: string; onDraftChange?: (value: string) => void }) {
  const { settings, t } = useSettings()
  const [text, setLocalText] = useState(draft)
  const setText = (value: string) => { setLocalText(value); onDraftChange?.(value) }
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [clearedDraft, setClearedDraft] = useState('')
  const clearOrUndo = () => {
    setClearedDraft(text)
    setText(text ? '' : clearedDraft)
    textareaRef.current?.focus()
  }
  const [mode, setMode] = useState<'compose' | 'draft' | 'saved'>('compose')
  const [displayText, setDisplayText] = useState('')
  const [flipped, setFlipped] = useState(false)
  const [phrases, setPhrases] = useState<string[]>(() => loadPhrases(settings.lang))
  const [editing, setEditing] = useState(false)
  const phraseSaved = phrases.includes(text.trim())
  const phrasesFull = phrases.length >= MAX_PHRASES
  const [history, setHistory] = useState<string[]>(loadBoardHistory)
  const [saveHistory, setSaveHistory] = useState(() => loadJSON<unknown>('otomado:saveBoardHistory:v1', false) === true)
  const [announce, setAnnounce] = useState('')

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const overlayRef = useRef<HTMLDialogElement>(null)
  const flipBtnRef = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  // 反転状態は表示のたびにリセットしない — 窓口での連続筆談で毎回反転し直すのを防ぐ
  const show = (value: string, trigger?: HTMLButtonElement) => {
    const v = value.trim()
    if (!v) return
    setDisplayText(v)
    returnTo.current = trigger ?? textareaRef.current
    setMode(trigger ? 'saved' : 'draft')
    if (!saveHistory) return
    setHistory((prev) => {
      const next = pushHistory(prev, v)
      saveBoardHistory(next)
      return next
    })
  }

  const back = useCallback(() => {
    setMode('compose')
    setAnnounce('')
    // 表示前に書いていた続きから編集できるようフォーカスを戻す
    setTimeout(() => (returnTo.current?.isConnected ? returnTo.current : textareaRef.current)?.focus(), 0)
  }, [])

  const clearAndBack = () => {
    setClearedDraft(text)
    setText('')
    back()
  }

  const toggleFlip = () => {
    setFlipped(!flipped)
    setAnnounce(t(flipped ? 'a11y.unflipped' : 'a11y.flipped'))
  }

  const addCurrent = () => {
    setPhrases((prev) => {
      const next = addPhrase(prev, text)
      if (next !== prev) savePhrases(settings.lang, next)
      return next
    })
  }

  const removeAt = (index: number) => {
    setPhrases((prev) => {
      const next = removePhraseAt(prev, index)
      savePhrases(settings.lang, next)
      return next
    })
  }

  const clearHistory = () => {
    setHistory([])
    saveBoardHistory([])
  }

  // スマホのキーボードが開いたら、入力欄と表示ボタンを一緒に見せる。
  useEffect(() => {
    const viewport = window.visualViewport
    const field = textareaRef.current
    if (!viewport || !field) return
    let initialHeight = viewport.height
    const rememberHeight = () => { initialHeight = viewport.height }
    const onBlur = () => setKeyboardOpen(false)
    const revealComposer = () => {
      const input = textareaRef.current
      if (!input || document.activeElement !== input || viewport.scale !== 1) return
      setKeyboardOpen(viewport.height + 100 < Math.max(initialHeight, window.innerHeight))
      const composer = input.parentElement
      if (composer && composer.getBoundingClientRect().bottom > viewport.offsetTop + viewport.height) {
        composer.scrollIntoView({ block: 'start' })
      }
    }
    field.addEventListener('focus', rememberHeight)
    field.addEventListener('blur', onBlur)
    viewport.addEventListener('resize', revealComposer)
    return () => {
      field.removeEventListener('focus', rememberHeight)
      field.removeEventListener('blur', onBlur)
      viewport.removeEventListener('resize', revealComposer)
    }
  }, [])

  // UI言語ごとに、その言語の定型文へ切り替える
  useEffect(() => {
    setPhrases(loadPhrases(settings.lang))
    setEditing(false)
  }, [settings.lang])

  // 表示モード: Esc で戻る・フォーカスをダイアログ内に閉じ込める
  useLayoutEffect(() => {
    if (mode === 'compose') return
    const dialog = overlayRef.current
    if (!dialog) return
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.open = true
    flipBtnRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        back()
        return
      }
      if (e.key === 'Tab') {
        const overlay = overlayRef.current
        if (!overlay) return
        const focusables = overlay.querySelectorAll<HTMLElement>('button, [tabindex="0"]')
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (dialog.open) dialog.close?.()
    }
  }, [mode, back])

  return (
    <div className="page board-page" data-keyboard={keyboardOpen}>
      <ToolHeading tool="board" />

      <section className="card board-compose">
        <label htmlFor="board-input" className="visually-hidden">
          {t('nav.board')}
        </label>
        <textarea
          id="board-input"
          name="board-message"
          autoComplete="off"
          ref={textareaRef}
          className="board-input"
          value={text}
          rows={3}
          placeholder={t('board.placeholder')}
          onChange={(e) => { setClearedDraft(''); setText(e.target.value) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
              e.preventDefault()
              show(text)
            }
          }}
        />
        <div className="board-actions">
          <button type="button" className="btn btn-primary btn-xl" disabled={!text.trim()} onClick={() => show(text)}>
            <ExpandIcon />
            {t('board.show')}
          </button>
          <button type="button" className="btn btn-ghost" disabled={!text && !clearedDraft} onClick={clearOrUndo}>
            {t(!text && clearedDraft ? 'board.undo' : 'board.clear')}
          </button>
        </div>
        <p className="hint keyboard-hint">{t('board.showHint')}</p>
      </section>

      <section className="card" aria-labelledby="phrases-heading">
        <div className="card-heading-row">
          <h2 id="phrases-heading" className="card-heading">
            {t('board.phrases')}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
          >
            {editing ? t('board.donePhrases') : t('board.editPhrases')}
          </button>
        </div>
        <ul className="phrase-list">
          {phrases.map((phrase, i) => (
            <li key={`${phrase}-${i}`} className={phrase.length > 6 ? 'phrase-wide' : undefined}>
              {editing ? (
                <span className="phrase-chip editing">
                  <span className="phrase-text">{phrase}</span>
                  <button
                    type="button"
                    className="phrase-remove"
                    onClick={() => removeAt(i)}
                    aria-label={t('board.removePhrase', { text: phrase })}
                  >
                    <IconX size={16} />
                  </button>
                </span>
              ) : (
                <button type="button" className="phrase-chip" onClick={e => show(phrase, e.currentTarget)}>
                  <span>{phrase}</span><Chevron />
                </button>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={addCurrent}
          disabled={!text.trim() || phraseSaved || phrasesFull}
        >
          <IconPlus size={18} />
          {phraseSaved ? t('board.phraseSaved') : phrasesFull ? t('board.phrasesFull', { limit: MAX_PHRASES }) : t('board.addPhrase')}
        </button>
      </section>

      <section className="card" aria-labelledby="board-history-heading">
        <div className="card-heading-row">
          <h2 id="board-history-heading" className="card-heading">
            {t('board.history')}
          </h2>
          {history.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearHistory}>
              {t('board.historyClear')}
            </button>
          )}
        </div>
        <p className="hint">{t('board.draftHint')}</p>
        <label className="board-history-choice">
          <input type="checkbox" checked={saveHistory} onChange={(event) => {
            setSaveHistory(event.target.checked)
            saveJSON('otomado:saveBoardHistory:v1', event.target.checked)
          }} />
          {t('board.saveHistory')}
        </label>
        {history.length === 0 ? (
          <p className="empty-note">{t('board.historyEmpty')}</p>
        ) : (
          <ul className="phrase-list">
            {history.map((item) => (
              <li key={item} className="phrase-wide">
                <button type="button" className="phrase-chip" onClick={e => show(item, e.currentTarget)}>
                  <span>{item}</span><Chevron />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mode !== 'compose' && (
        <dialog
          ref={overlayRef}
          className="board-show"
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.board')}
          aria-describedby="board-message"
          onCancel={e => { e.preventDefault(); back() }}
        >
          <div className={flipped ? 'board-show-stage flipped' : 'board-show-stage'}>
            <AutoFitText text={displayText} />
          </div>
          <div className="board-show-controls">
            <button
              ref={flipBtnRef}
              type="button"
              className="btn btn-ghost"
              onClick={toggleFlip}
              aria-pressed={flipped}
            >
              <IconFlip size={20} />
              {t('board.flip')}
            </button>
            {mode === 'draft' && <button type="button" className="btn btn-ghost" onClick={clearAndBack}>
              <IconX size={20} />
              {t('board.clearShow')}
            </button>}
            <button type="button" className="btn btn-primary" onClick={back}>
              {t('common.back')}
            </button>
          </div>
        </dialog>
      )}
      <div aria-live="polite" className="visually-hidden">
        {announce}
      </div>
    </div>
  )
}
