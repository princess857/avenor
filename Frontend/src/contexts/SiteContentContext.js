import { createContext } from 'react'

export const SiteContentContext = createContext({ getContent: (_section, _field, fallback) => fallback })
