import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'

export function usePublicResource(resourceName) {
  const [requestVersion, setRequestVersion] = useState(0)
  const [response, setResponse] = useState(null)
  const refetch = useCallback(() => setRequestVersion((version) => version + 1), [])

  useEffect(() => {
    let active = true
    apiRequest(`/public/resources/${encodeURIComponent(resourceName)}`, { auth: false })
      .then((result) => {
        if (!Array.isArray(result.data)) throw new Error('The server returned invalid website content.')
        if (active) setResponse({ resourceName, requestVersion, data: result.data, error: null })
      })
      .catch((requestError) => {
        if (active) setResponse({
          resourceName,
          requestVersion,
          data: [],
          error: requestError.message || 'Unable to load website content.',
        })
      })
    return () => { active = false }
  }, [resourceName, requestVersion])

  const responseIsCurrent = response?.resourceName === resourceName && response.requestVersion === requestVersion
  return {
    data: responseIsCurrent ? response.data : [],
    loading: !responseIsCurrent,
    error: responseIsCurrent ? response.error : null,
    refetch,
  }
}

export default usePublicResource
