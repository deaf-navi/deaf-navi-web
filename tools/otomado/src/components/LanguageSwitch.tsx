import { useSettings } from '../state/settings'

export function LanguageSwitch() {
  const { settings, update, t } = useSettings()
  return (
    <fieldset className="lang-toggle product-header-language">
      <legend className="visually-hidden">{t('settings.lang')}</legend>
      <label className={settings.lang === 'ja' ? 'lang-option selected' : 'lang-option'}>
        <input
          type="radio"
          name="app-lang"
          value="ja"
          checked={settings.lang === 'ja'}
          onChange={() => update({ lang: 'ja' })}
        />
        <span className="product-header-language-code">JP</span>
        <span className="language-name">日本語</span>
      </label>
      <label className={settings.lang === 'en' ? 'lang-option selected' : 'lang-option'}>
        <input
          type="radio"
          name="app-lang"
          value="en"
          checked={settings.lang === 'en'}
          onChange={() => update({ lang: 'en' })}
        />
        <span className="product-header-language-code">EN</span>
        <span className="language-name">English</span>
      </label>
    </fieldset>
  )
}
