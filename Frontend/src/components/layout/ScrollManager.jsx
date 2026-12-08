import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

export default function ScrollManager() {
  const { pathname, search } = useLocation()
  const positions = useRef(new Map())
  const previousPage = useRef(null)

  useLayoutEffect(() => {
    const page = `${pathname}${search}`
    if (previousPage.current) {
      positions.current.set(previousPage.current, window.scrollY)
    }

    window.scrollTo(0, positions.current.get(page) || 0)
    previousPage.current = page
  }, [pathname, search])

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => {
      window.history.scrollRestoration = previousRestoration
    }
  }, [])

  return null
}
