import { useMemo } from 'react'
import { usePublicResource } from '../hooks/usePublicResource'
import { SiteContentContext } from './SiteContentContext'

export function SiteContentProvider({ children }) {
  const { data } = usePublicResource('site_content')
  const content = useMemo(() => new Map(
    data.map((item) => [`${item.section}.${item.field}`, item.value])
  ), [data])
  const value = useMemo(() => ({
    getContent: (section, field, fallback) => content.get(`${section}.${field}`) || fallback,
  }), [content])

  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>
}
