import { usePublicResource } from '../../hooks/usePublicResource'
import { Activity, Stethoscope, Heart } from 'lucide-react'

export default function HeroStats() {
  const { data: doctors, loading: doctorsLoading, error: doctorsError } = usePublicResource('doctors')
  const { data: departments, loading: departmentsLoading, error: departmentsError } = usePublicResource('departments')
  const { data: services, loading: servicesLoading, error: servicesError } = usePublicResource('services')
  const stats = [
    { value: doctorsLoading ? '…' : doctorsError ? '—' : doctors.length, label: 'Doctors listed', icon: Activity },
    { value: departmentsLoading ? '…' : departmentsError ? '—' : departments.length, label: 'Departments', icon: Stethoscope },
    { value: servicesLoading ? '…' : servicesError ? '—' : services.length, label: 'Services', icon: Heart },
  ]

  return (
    <div className="bg-[#003B3D]/70 backdrop-blur-md rounded-2xl p-4 sm:p-6 grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6 w-full max-w-4xl">
      {stats.map((s) => {
        const Icon = s.icon
        return (
          <div key={s.label} className="text-center">
            <Icon className="text-[#F4BE65] mx-auto mb-2" size={22} />
            <div className="text-white font-serif text-xl sm:text-2xl">{s.value}</div>
            <div className="text-white/70 text-[11px] sm:text-xs">{s.label}</div>
          </div>
        )
      })}
    </div>
  )
}
