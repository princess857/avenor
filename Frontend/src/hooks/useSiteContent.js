import { useContext } from 'react'
import { SiteContentContext } from '../contexts/SiteContentContext'

export function useSiteContent() {
  return useContext(SiteContentContext)
}
