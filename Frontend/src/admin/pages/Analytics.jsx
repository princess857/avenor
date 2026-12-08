import { useState } from 'react'
import { Users, Calendar, CreditCard, Clock, FileText } from 'lucide-react'
import { StatCard } from '../components/StatCard'
import { PatientTrendChart, RevenueChart, StatusChart } from '../components/charts'
import { useStats } from '../hooks/useStats'

const analyticsStatQueries = [
  { key: 'newPatients', table: 'patients', select: '*' },
  { key: 'appointments', table: 'appointments', select: '*' },
  { key: 'revenue', table: 'invoices', select: '*' },
  { key: 'completedAppointments', table: 'appointments', select: '*', filter: ['status', 'eq', 'completed'] },
]

const rangeDays = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 }
const csvValue = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`

function downloadCsv(rows, fileName) {
  const contents = rows.map((row) => row.map(csvValue).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${contents}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function Analytics() {
  const [dateRange, setDateRange] = useState('30d')
  const [metricFilter, setMetricFilter] = useState('All')
  const [exportError, setExportError] = useState('')
  const { stats, loading, error } = useStats(analyticsStatQueries, rangeDays[dateRange])

  const ranges = ['7d', '30d', '90d', '1y']
  const metrics = ['All', 'Patients', 'Appointments', 'Revenue']
  const newPatientsVal = stats?.newPatients ?? 0
  const appointmentsVal = stats?.appointments ?? 0
  const completionRate = appointmentsVal
    ? ((stats.completedAppointments / appointmentsVal) * 100).toFixed(1)
    : '0.0'
  const showPatients = metricFilter === 'All' || metricFilter === 'Patients'
  const showAppointments = metricFilter === 'All' || metricFilter === 'Appointments'
  const showRevenue = metricFilter === 'All' || metricFilter === 'Revenue'

  const exportReport = () => {
    setExportError('')
    try {
      const rows = [
        ['Avenor analytics report'],
        ['Range', ranges.find((range) => range === dateRange) || dateRange],
        ['Metric filter', metricFilter],
        ['Summary', 'Metric', 'Value'],
      ]
      if (showPatients) rows.push(['Summary', 'New patients', newPatientsVal])
      if (showAppointments) {
        rows.push(['Summary', 'Appointments', appointmentsVal])
        rows.push(['Summary', 'Completed appointments', stats.completedAppointments ?? 0])
        rows.push(['Summary', 'Completion rate (%)', completionRate])
      }
      if (showRevenue) rows.push(['Summary', 'Paid revenue (NGN)', stats.revenue ?? 0])
      rows.push([], ['Trend', 'Period', 'Patients', 'Appointments', 'Revenue (NGN)'])
      for (const point of stats.monthly || []) {
        rows.push([
          'Trend',
          point.month,
          showPatients ? point.patients : '',
          showAppointments ? point.appointments : '',
          showRevenue ? point.revenue : '',
        ])
      }
      if (showAppointments) {
        rows.push([], ['Appointment status', 'Status', 'Count'])
        for (const status of stats.appointmentStatuses || []) {
          rows.push(['Appointment status', status.name, status.value])
        }
      }
      downloadCsv(rows, `avenor-analytics-${dateRange}.csv`)
    } catch (downloadError) {
      setExportError(downloadError.message || 'Unable to export the report.')
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">Analytics &amp; Reports</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Track hospital performance and generate reports.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((index) => <StatCard key={index} title="Loading" value="—" trend={0} icon={Users} />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">Analytics &amp; Reports</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Track hospital performance and generate reports.</p>
        </div>
        <div role="alert" className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#1E3A3D] dark:bg-[#0F2B30]">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">Analytics require an available backend connection.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">Analytics &amp; Reports</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Live performance data for the selected period.</p>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          <label className="sr-only" htmlFor="analytics-range">Date range</label>
          <select
            id="analytics-range"
            value={dateRange}
            onChange={(event) => setDateRange(event.target.value)}
            className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 transition focus:border-[#003B3D] focus:outline-none dark:border-[#1E3A3D] dark:bg-[#163A3F] dark:text-white"
          >
            {ranges.map((range) => <option key={range} value={range}>{range === '1y' ? '1 Year' : range === '90d' ? '90 Days' : range === '30d' ? '30 Days' : '7 Days'}</option>)}
          </select>
          <label className="sr-only" htmlFor="analytics-metric">Metric filter</label>
          <select
            id="analytics-metric"
            value={metricFilter}
            onChange={(event) => setMetricFilter(event.target.value)}
            className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 transition focus:border-[#003B3D] focus:outline-none dark:border-[#1E3A3D] dark:bg-[#163A3F] dark:text-white"
          >
            {metrics.map((metric) => <option key={metric} value={metric}>{metric}</option>)}
          </select>
          <button type="button" onClick={exportReport} className="flex items-center gap-2 rounded-xl bg-[#003B3D] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#082B3B]">
            <FileText size={16} /> Export Report
          </button>
        </div>
      </div>
      {exportError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{exportError}</p>}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {showPatients && <StatCard title="New Patients" value={newPatientsVal.toLocaleString()} trend={0} icon={Users} />}
        {showAppointments && <StatCard title="Appointments" value={appointmentsVal.toLocaleString()} trend={0} icon={Calendar} />}
        {showRevenue && <StatCard title="Paid Revenue" value={`₦${(stats.revenue ?? 0).toLocaleString()}`} trend={0} icon={CreditCard} />}
        {showAppointments && <StatCard title="Completion Rate" value={`${completionRate}%`} trend={0} icon={Clock} />}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {(showPatients || showAppointments) && (
          <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#1E3A3D] dark:bg-[#0F2B30] lg:col-span-2">
            <h2 className="mb-4 font-serif text-lg font-bold text-[#0F172A] dark:text-white">
              {showPatients && showAppointments ? 'Patient & Appointment Trends' : showPatients ? 'Patient Registration Trends' : 'Appointment Trends'}
            </h2>
            <PatientTrendChart data={stats.monthly} showPatients={showPatients} showAppointments={showAppointments} />
          </div>
        )}
        {showRevenue && (
          <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#1E3A3D] dark:bg-[#0F2B30]">
            <h2 className="mb-4 font-serif text-lg font-bold text-[#0F172A] dark:text-white">Revenue Overview</h2>
            <RevenueChart data={stats.monthly} />
          </div>
        )}
        {showAppointments && (
          <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#1E3A3D] dark:bg-[#0F2B30]">
            <h2 className="mb-4 font-serif text-lg font-bold text-[#0F172A] dark:text-white">Appointment Status</h2>
            <StatusChart data={stats.appointmentStatuses} />
          </div>
        )}
      </div>
    </div>
  )
}
