import { ToolHeading } from '../../components/ToolArt'
import { routeToHash } from '../../router'
import { useSettings } from '../../state/settings'
import { ALL_CATEGORIES, type Sensitivity } from '../../types'
import { CategoryIcon } from '../../components/icons'
import { formatTime } from '../../lib/format'
import { useSoundWatch } from './useSoundWatch'
import { LevelMeter } from './LevelMeter'
import { AlertOverlay } from './AlertOverlay'
import type { MsgKey } from '../../i18n'

export function SoundSentinel() {
  const { settings, update, setCategoryEnabled, t } = useSettings()
  const watch = useSoundWatch()
  const { status, ai, savedEvents, sessionEvents, activeAlert } = watch
  const eventGroups = [
    { label: t('sound.sessionHistory'), events: sessionEvents },
    { label: t('sound.savedHistory'), events: savedEvents },
  ]
  const hasEvents = savedEvents.length > 0 || sessionEvents.length > 0
  const running = status === 'running'
  const starting = status === 'starting'

  const catLabel = (c: string) => t(`cat.${c}` as MsgKey)

  const announceText =
    settings.srAnnounce && activeAlert
      ? `${activeAlert.preview ? t('sound.testAlert') : t('sound.detected', { name: catLabel(activeAlert.category) })} ${formatTime(activeAlert.at, settings.lang)} ${t('sound.alertNumber', { count: watch.alertCount })}`
      : ''

  return (
    <div className="page sound-page">
      <ToolHeading tool="sound" />

      <section className="card sound-main">
        <p className="start-note">{t('sound.limits')}</p>
        <p className="start-note">{t('sound.modelNetwork')}</p>
        {running || starting ? (
          <button
            type="button"
            className="btn btn-stop btn-xl"
            onClick={watch.stop}
          >
            {starting ? t('sound.cancelStart') : t('sound.stop')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-xl" onClick={() => void watch.start()}>
            {t('sound.start')}
          </button>
        )}

        {starting && <p className="hint">{t('sound.starting')}</p>}
        {status === 'mic-denied' && (
          <p className="error-note" role="alert">
            {t('sound.micDenied')}
          </p>
        )}
        {status === 'mic-unavailable' && (
          <p className="error-note" role="alert">
            {t('sound.micUnavailable')}
          </p>
        )}

        {(status === 'mic-denied' || status === 'mic-unavailable') && <a href={routeToHash('board')}>{t('captions.goBoard')}</a>}
        {running && (
          <div className="sound-status">
            <span className="live-dot" aria-hidden="true" />
            <span>{t('sound.listening')}</span>
            <span className="sound-ai-status">
              {ai === 'ready' && t('sound.aiReady')}
              {ai === 'loading' && t('sound.aiLoading')}
              {ai === 'unavailable' && t('sound.aiUnavailable')}
            </span>
          </div>
        )}

        <div className="sound-monitor">
          <LevelMeter levelRef={watch.levelRef} active={running} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={watch.testAlert}>
            {t('sound.testAlert')}
          </button>
        </div>
        {running && <p className="hint">{t('sound.wakeLockNote')}</p>}
      </section>

      <section className="card" aria-labelledby="sound-cats-heading">
        <h2 id="sound-cats-heading" className="card-heading">
          {t('sound.categories')}
          <span className="sound-count">{ALL_CATEGORIES.filter(id => settings.enabled[id]).length} / {ALL_CATEGORIES.length}</span>
        </h2>
        <div className="chip-grid">
          {ALL_CATEGORIES.map((id) => (
            <button
              key={id}
              type="button"
              className="chip"
              aria-pressed={settings.enabled[id]}
              onClick={() => setCategoryEnabled(id, !settings.enabled[id])}
            >
              <CategoryIcon category={id} size={20} />
              <span>{catLabel(id)}</span>
            </button>
          ))}
        </div>

        <div className="sensitivity-row">
          <label htmlFor="sensitivity">{t('sound.sensitivity')} <b>{settings.sensitivity} / 5</b></label>
          <div className="sensitivity-slider">
            <span aria-hidden="true">{t('sound.sensitivityLow')}</span>
            <input
              id="sensitivity"
              type="range"
              min={1}
              max={5}
              step={1}
              value={settings.sensitivity}
              onChange={(e) => update({ sensitivity: Number(e.target.value) as Sensitivity })}
              aria-valuetext={`${settings.sensitivity} / 5`}
            />
            <span aria-hidden="true">{t('sound.sensitivityHigh')}</span>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="sound-history-heading">
        <div className="card-heading-row">
          <h2 id="sound-history-heading" className="card-heading">
            {t('sound.history')}
          </h2>
          <div className="card-heading-actions">
            {hasEvents && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={watch.clearHistory}>
                {t('sound.historyClear')}
              </button>
            )}
          </div>
        </div>
        <label className="board-history-choice">
          <input type="checkbox" checked={watch.saveHistory}
            onChange={(event) => watch.toggleSaveHistory(event.target.checked)} />
          {' '}{t('sound.saveHistory')}
        </label>
        <p className="hint">{t('sound.historyHint')}</p>
        {!hasEvents ? (
          <p className="empty-note">{t('sound.historyEmpty')}</p>
        ) : eventGroups.filter((group) => group.events.length > 0).map(({ label, events }) => (
          <div key={label}>
          <h3>{label}</h3>
          <ol className="event-list">
            {events.map((ev) => (
              <li key={ev.id} className={`event-item cat-${ev.category}`}>
                <span className="event-icon" aria-hidden="true">
                  <CategoryIcon category={ev.category} size={22} />
                </span>
                <span className="event-name">{catLabel(ev.category)}</span>
                <time className="event-time" dateTime={new Date(ev.at).toISOString()}>
                  {formatTime(ev.at, settings.lang)}
                </time>
              </li>
            ))}
          </ol>
          </div>
        ))}
      </section>

      <p className="privacy-note">{t('sound.privacy')}</p>

      {activeAlert && <AlertOverlay event={activeAlert} onDismiss={watch.dismissAlert} />}
      <div aria-live="assertive" className="visually-hidden">
        {announceText}
      </div>
      {/* 稼働状態の通知は常設のライブリージョンで行う（内容ごと新規挿入だとSRが読まないため） */}
      <div aria-live="polite" className="visually-hidden">
        {starting ? t('sound.starting') : running ? t('sound.listening') : ''}
      </div>
    </div>
  )
}
