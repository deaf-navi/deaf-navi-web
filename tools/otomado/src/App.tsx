import { useEffect, useRef, useState } from 'react'
import { SettingsProvider, useSettings } from './state/settings'
import { useRoute, routeToHash } from './router'
import { Home } from './modules/home/Home'
import { SoundSentinel } from './modules/sound/SoundSentinel'
import { Captions } from './modules/captions/Captions'
import { Board } from './modules/board/Board'
import { SettingsScreen } from './modules/settings/SettingsScreen'
import { RelatedStories } from './components/RelatedStories'
import {
  IconCaptions,
  IconHome,
  IconPen,
  IconSettings,
  IconSound,
} from './components/icons'
import type { Route } from './types'
import type { MsgKey } from './i18n'
import type { ComponentType } from 'react'
import { SiteHeader } from './components/SiteHeader'

const NAV_ITEMS: Array<[Route, MsgKey, ComponentType<{ size?: number }>]> = [
  ['home', 'nav.home', IconHome],
  ['board', 'nav.board', IconPen],
  ['captions', 'nav.captions', IconCaptions],
  ['sound', 'nav.sound', IconSound],
  ['settings', 'nav.settings', IconSettings],
]

function BottomNav({ route }: { route: Route }) {
  const { t } = useSettings()
  return (
    <nav className="bottom-nav" aria-label={t('a11y.appNav')}>
      <ul>
        {NAV_ITEMS.map(([r, key, Icon]) => (
          <li key={r}>
            <a
              href={routeToHash(r)}
              aria-current={route === r ? 'page' : undefined}
              className="nav-item"
            >
              <Icon size={24} />
              <span>{t(key)}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Shell() {
  const route = useRoute()
  // Keep an unfinished message only in memory while switching tools.
  const captionHistory = useRef<string[]>([])
  const [boardDraft, setBoardDraft] = useState('')
  const { t } = useSettings()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

  // ルート切替時: 先頭へスクロールし、フォーカスを本文へ移す（SPAのa11y定石）
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [route])

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        mainRef.current?.focus()
        mainRef.current?.scrollIntoView({ block: 'start' })
      }}>
        {t('a11y.skipToContent')}
      </a>
      <SiteHeader />
      <main id="main-content" ref={mainRef} tabIndex={-1} className="app-main">
        {route === 'home' && <Home />}
        {route === 'sound' && <SoundSentinel />}
        {route === 'captions' && <Captions history={captionHistory} />}
        {route === 'board' && <Board draft={boardDraft} onDraftChange={setBoardDraft} />}
        {route === 'settings' && <SettingsScreen />}
        {route === 'home' && <RelatedStories />}
      </main>
      <BottomNav route={route} />
    </>
  )
}

export default function App() {
  return (
    <SettingsProvider>
      <Shell />
    </SettingsProvider>
  )
}
