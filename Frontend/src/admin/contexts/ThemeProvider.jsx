import { useLayoutEffect, useState } from 'react'
import { ThemeContext } from './themeContext'

function getInitialTheme() {
  const saved = localStorage.getItem('avenor-admin-theme')
  if (saved === 'light' || saved === 'dark') return saved

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getInitialAccent() {
  const saved = localStorage.getItem('avenor-admin-accent')
  return ['#003B3D', '#082B3B', '#065F46', '#1D4ED8'].includes(saved) ? saved : '#003B3D'
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme)
  const [accent, setAccent] = useState(getInitialAccent)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    localStorage.setItem('avenor-admin-theme', theme)
  }, [theme])

  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--admin-accent', accent)
    localStorage.setItem('avenor-admin-accent', accent)
  }, [accent])

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light')

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  )
}
