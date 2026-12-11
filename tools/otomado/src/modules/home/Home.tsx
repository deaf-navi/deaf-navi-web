import { useSettings } from '../../state/settings'
import { routeToHash } from '../../router'
import { IconCaptions, IconPen, IconSound } from '../../components/icons'
const tools = [
  { route: 'board', Icon: IconPen, hint: 'home.boardHint' },
  { route: 'captions', Icon: IconCaptions, hint: 'home.captionsHint' },
  { route: 'sound', Icon: IconSound, hint: 'home.micHint' },
] as const

export function Home() {
  const { t } = useSettings()
  return (
    <div className="page">
      <header className="hero">
        <h1 className="hero-title">{t('app.name')}</h1>
        <p className="hero-tagline">{t('app.tagline')}</p>
        <p className="hero-lead">{t('home.lead')}</p>
      </header>

      <nav className="tool-list" aria-label={t('nav.home')}>
        {tools.map(({ route, Icon, hint }) => (
          <a key={route} className="tool-card" data-tone={route} href={routeToHash(route)}>
            <span className="tool-card-icon" aria-hidden="true">
              <Icon size={26} />
            </span>
            <span className="tool-card-body">
              <span className="tool-card-title">{t(`nav.${route}` as const)}</span>
              <span className="tool-card-hint">{t(hint)}</span>
              <span className="tool-card-desc">{t(`home.${route}.desc` as const)}</span>
            </span>
          </a>
        ))}
      </nav>

      <section className="card home-privacy" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="card-heading">
          {t('home.privacyTitle')}
        </h2>
        <p>{t('home.privacy.sound')}</p>
        <p>{t('home.privacy.captions')}</p>
      </section>

      <p className="home-install">{t('home.install')}</p>
    </div>
  )
}
