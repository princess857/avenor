const apiBaseUrl = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '')
const accessTokenKey = 'avenor-admin-token'
const adminUserKey = 'avenor-admin-user'
export const patientSessionKey = 'avenor-patient-token'
const refreshPromises = new Map()

async function readResponse(response) {
  const responseText = await response.text()
  if (!responseText) return {}
  try {
    return JSON.parse(responseText)
  } catch {
    throw new Error('The server returned an invalid response.')
  }
}

function getUserStorageKey(tokenKey) {
  return tokenKey === accessTokenKey ? adminUserKey : `${tokenKey}-user`
}

function clearStoredSession(tokenKey, userKey) {
  localStorage.removeItem(tokenKey)
  localStorage.removeItem(userKey)
}

function refreshAccessToken(tokenKey, userKey) {
  if (!refreshPromises.has(tokenKey)) {
    const refreshPromise = (async () => {
      const response = await fetch(`${apiBaseUrl}/user/refresh-token`, {
        method: 'POST',
        credentials: 'include',
      })
      const result = await readResponse(response)

      if (response.status === 401 || response.status === 403) {
        clearStoredSession(tokenKey, userKey)
        return null
      }
      if (!response.ok) {
        throw new Error(result.message || `Token refresh failed (${response.status})`)
      }
      if (!result.accessToken) {
        throw new Error('The server did not return an access token.')
      }

      localStorage.setItem(tokenKey, result.accessToken)
      if (result.data) localStorage.setItem(userKey, JSON.stringify(result.data))
      return result.accessToken
    })().finally(() => {
      refreshPromises.delete(tokenKey)
    })
    refreshPromises.set(tokenKey, refreshPromise)
  }
  return refreshPromises.get(tokenKey)
}

export async function apiRequest(path, options = {}) {
  const { auth = true, sessionKey = accessTokenKey, sessionUserKey, ...requestOptions } = options
  const userKey = sessionUserKey || getUserStorageKey(sessionKey)
  const sendRequest = (token) => {
    const headers = new Headers(requestOptions.headers || {})

    if (requestOptions.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (auth && token) {
      headers.set('Authorization', `Bearer ${token}`)
    } else {
      headers.delete('Authorization')
    }

    return fetch(`${apiBaseUrl}${path}`, {
      ...requestOptions,
      headers,
      credentials: 'include',
    })
  }

  let response = await sendRequest(auth ? localStorage.getItem(sessionKey) : null)
  if (auth && response.status === 401 && path !== '/user/refresh-token') {
    const accessToken = await refreshAccessToken(sessionKey, userKey)
    if (accessToken) response = await sendRequest(accessToken)
  }

  const result = await readResponse(response)
  if (!response.ok) {
    throw new Error(result.message || `Request failed (${response.status})`)
  }
  return result
}
