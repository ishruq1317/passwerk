import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onConsentChange, prefs } from './consent'

export type ThemeChoice = 'light' | 'dark' | 'system'
const KEY = 'passwerk.theme'

const Ctx = createContext<{ choice: ThemeChoice; dark: boolean; setChoice: (c: ThemeChoice) => void }>({
  choice: 'system', dark: false, setChoice: () => {},
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (prefs.get(KEY) as ThemeChoice) || 'system')
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const dark = choice === 'dark' || (choice === 'system' && systemDark)

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSystemDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.classList.toggle('cc--darkmode', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }, [dark])

  // When preferences consent arrives later, keep the current choice; when withdrawn it is cleared.
  useEffect(() => onConsentChange(() => { if (choice !== 'system') prefs.set(KEY, choice) }), [choice])

  const setChoice = (c: ThemeChoice) => {
    setChoiceState(c)
    if (c === 'system') localStorage.removeItem(KEY)
    else prefs.set(KEY, c)
  }
  return <Ctx.Provider value={{ choice, dark, setChoice }}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)
