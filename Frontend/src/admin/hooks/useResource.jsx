import { useState, useEffect, useCallback } from 'react'
import { apiRequest } from '../../lib/api'

export function useResource(resourceName, options = {}) {
  const { orderBy, ascending, limit } = options
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [mutationLoading, setMutationLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (orderBy) params.set('orderBy', orderBy)
      if (ascending === false) params.set('ascending', 'false')
      if (limit) params.set('limit', String(limit))
      const queryString = params.toString()
      const suffix = queryString ? `?${queryString}` : ''
      const result = await apiRequest(`/admin/resources/${encodeURIComponent(resourceName)}${suffix}`)
      if (!Array.isArray(result.data)) throw new Error('The server returned invalid resource data.')
      setData(result.data)
    } catch (err) {
      setError(err.message || 'Failed to load data')
      setData([])
    } finally {
      setLoading(false)
    }
  }, [resourceName, orderBy, ascending, limit])

  const createRecord = useCallback(async (record) => {
    setMutationLoading(true)
    try {
      const result = await apiRequest(`/admin/resources/${encodeURIComponent(resourceName)}`, {
        method: 'POST',
        body: JSON.stringify(record),
      })
      await fetchData()
      return result.data
    } finally {
      setMutationLoading(false)
    }
  }, [resourceName, fetchData])

  const updateRecord = useCallback(async (id, record) => {
    setMutationLoading(true)
    try {
      const result = await apiRequest(`/admin/resources/${encodeURIComponent(resourceName)}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(record),
      })
      await fetchData()
      return result.data
    } finally {
      setMutationLoading(false)
    }
  }, [resourceName, fetchData])

  const deleteRecord = useCallback(async (id) => {
    setMutationLoading(true)
    try {
      await apiRequest(`/admin/resources/${encodeURIComponent(resourceName)}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      await fetchData()
    } finally {
      setMutationLoading(false)
    }
  }, [resourceName, fetchData])

  useEffect(() => {
    ;(async () => {
      await fetchData()
    })()
  }, [fetchData])

  return {
    data,
    loading,
    error,
    mutationLoading,
    refetch: fetchData,
    createRecord,
    updateRecord,
    deleteRecord,
  }
}

export default useResource
