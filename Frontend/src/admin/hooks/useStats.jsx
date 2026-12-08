import { useState, useEffect, useCallback } from 'react'
import { apiRequest } from '../../lib/api'

export function useStats(queries, rangeDays) {
  const [stats, setStats] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const rangeQuery = rangeDays ? `?rangeDays=${encodeURIComponent(rangeDays)}` : ''
      const { counts, statuses, todayAppointments, revenue, monthly } = await apiRequest(`/admin/stats${rangeQuery}`)
      const results = Object.fromEntries(queries.map(({ key, table, filter }) => {
        const status = filter?.[0] === 'status' && filter?.[1] === 'eq'
          ? filter[2]?.toLowerCase()
          : null
        if (key === 'todayAppointments') return [key, todayAppointments]
        if (key === 'totalRevenue' || key === 'revenue') return [key, revenue]
        return [key, status
          ? statuses[table]?.[status] || 0
          : counts[table] || 0]
      }))
      setStats({
        ...results,
        monthly,
        appointmentStatuses: Object.entries(statuses.appointments || {}).map(([name, value]) => ({
          name: name.charAt(0).toUpperCase() + name.slice(1),
          value,
        })),
      })
    } catch (err) {
      setError(err.message || 'Failed to load statistics')
      setStats({})
    } finally {
      setLoading(false)
    }
  }, [queries, rangeDays])

  useEffect(() => {
    ;(async () => {
      await fetchStats()
    })()
  }, [fetchStats])

  return { stats, loading, error, refetch: fetchStats }
}

export default useStats
