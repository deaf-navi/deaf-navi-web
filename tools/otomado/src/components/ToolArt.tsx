import { LanguageSwitch } from './LanguageSwitch'
import { useSettings } from '../state/settings'
import { IconSettings } from './icons'

type Tool = 'board' | 'captions' | 'sound'

export function ToolArt({ tool }: { tool: Tool }) {
  return (
    <svg className="tool-art" viewBox="0 0 80 80" aria-hidden="true" fill="none"
      stroke="#133d47" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      {tool === 'board' && <>
        <g transform="rotate(-9 37 40)">
          <rect x="15" y="12" width="44" height="57" rx="6" fill="#46b6a7" />
          <rect x="11" y="9" width="44" height="56" rx="6" fill="#fffefa" />
          <path d="M20 5v10M33 5v10M46 5v10M20 27h23M20 37h16M20 47h9"/>
        </g>
        <path d="M39 49 61 20q3-4 8 0l2 2q3 3 0 7L49 57l-15 8z" fill="#ffd069"/>
        <path d="m39 49 10 8-15 8z" fill="#fff8e6"/><path d="m57 26 10 8M34 65l5-3-3-3z" />
        <path d="m55 66 5 4m0-12 9 2" stroke="#168376"/>
      </>}
      {tool === 'captions' && <>
        <path d="M23 47v6q0 9 9 9h19l12 10V62q9 0 9-10V36q0-10-10-10H50" fill="#78b5fe"/>
        <path d="M17 10h34q10 0 10 10v20q0 9-10 9H30L16 60V49Q6 49 6 39V20q0-10 11-10Z" fill="#fffefa"/>
        <path d="M16 32h10m6 0h18M16 40h20m6 0h8"/>
        <path d="M21 21v2m6-6v10m6-13v15m6-12v10m6-6v2" stroke="#3376ba"/>
        <path d="m65 14 5-6m0 12 6-1" stroke="#3376ba"/>
      </>}
      {tool === 'sound' && <>
        <g transform="rotate(9 40 42)">
          <circle cx="40" cy="14" r="5" fill="#fffefa"/>
          <circle cx="40" cy="58" r="10" fill="#fffefa"/>
          <path d="M13 53q8-8 8-20a19 19 0 0 1 38 0q0 12 8 20 3 5-4 5H17q-7 0-4-5Z" fill="#ffb557"/>
          <path d="M29 33q0-8 8-10" stroke="#fff" strokeWidth="4"/>
        </g>
        <path d="M18 19q-5 5-5 12M11 12q-8 7-8 18m64-7q4 6 3 12m3-18q6 7 5 19" stroke="#bd5d2d"/>
      </>}
    </svg>
  )
}

export function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 226 126" fill="none" stroke="#163f4a" strokeWidth="3.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform="rotate(-8 78 59)">
        <path d="M50 17h64q22 0 22 22v29q0 21-22 21H76L49 107l3-18q-27 0-27-21V39q0-22 25-22Z" fill="#83dfcb"/>
        <path d="M46 55h6m7-10v19m9-31v41m9-32v22m9-28v35m9-24v14m7-7h6" strokeWidth="5"/>
      </g>
      <g transform="rotate(7 154 80)">
        <path d="M127 46h47q20 0 20 19v16q0 18-19 18l3 16-24-16h-27q-21 0-21-18V65q0-19 21-19Z" fill="#fffefa"/>
        <path d="M129 67v6m41-6v6m-28 4q7 9 15 0"/>
        <path d="M123 79h7m39 0h7" stroke="#fd9668" strokeWidth="5"/>
      </g>
      <path d="m159 8 4 12 11 4-11 4-4 12-5-12-11-4 11-4Z" fill="#ffc84c" strokeWidth="2.5"/>
      <path d="m195 41 9-10m-3 21 15-4M14 49l-7-6m7 17-9 1" stroke="#238777" strokeWidth="5"/>
      <circle cx="79" cy="108" r="5" fill="#ffa873" stroke="none"/>
    </svg>
  )
}

export function ToolHeading({ tool }: { tool: Tool | 'settings' }) {
  const { t } = useSettings()
  return (
    <header className="page-header" data-tone={tool}>
      {tool === 'settings' ? <IconSettings size={34} /> : <ToolArt tool={tool} />}
      <div>
        <h1>{t(`nav.${tool}`)}</h1>
        {tool !== 'settings' && <p>{t(`${tool}.desc`)}</p>}
      </div>
      <LanguageSwitch />
    </header>
  )
}

export function Chevron() {
  return (
    <svg className="chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}

export function ExpandIcon({ shrink = false }: { shrink?: boolean }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={shrink
        ? 'M3 9h6V3m6 0v6h6m0 6h-6v6M9 21v-6H3'
        : 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'} />
    </svg>
  )
}
