import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { usePublicResource } from '../hooks/usePublicResource'

export default function DirectoryPage({ resource, eyebrow, title, description, itemLabel, showSearch = false }) {
  const { data, loading, error } = usePublicResource(resource)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)

  const filtered = useMemo(() => data.filter((item) => {
    const text = [item.name, item.title, item.specialty, item.category, item.department]
      .filter(Boolean)
      .join(' ')
    return text.toLowerCase().includes(search.toLowerCase())
  }), [data, search])

  return (
    <div className="bg-white">
      <section className="pt-28 pb-10 text-white sm:pt-32 md:pt-[136px] sm:pb-12 bg-[#003B3D]">
        <div className="mx-auto max-w-6xl px-6">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-[#DFAF55]">{eyebrow}</p>
          <h1 className="mb-3 font-serif text-4xl">{title}</h1>
          <p className="max-w-2xl text-white/80">{description}</p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-6">
          {showSearch && (
            <label className="relative mb-8 block max-w-md">
              <span className="block mb-1 text-sm font-medium text-slate-700">Search {itemLabel}</span>
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${itemLabel.toLowerCase()}…`} className="w-full rounded-xl border border-slate-400 bg-white py-3 pl-10 pr-4 text-slate-900 shadow-sm focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/30" />
            </label>
          )}

          {loading ? (
            <p role="status" className="py-12 text-center text-gray-600">Loading {itemLabel.toLowerCase()}…</p>
          ) : error ? (
            <p role="alert" className="py-12 text-center text-red-700">{error}</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-slate-600">
              {search ? `No ${itemLabel.toLowerCase()} match your search.` : `No ${itemLabel.toLowerCase()} are currently listed.`}
            </p>
          ) : (
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => {
                const name = item.name || item.title
                const summary = item.description || item.bio || ''
                const image = item.image_url || item.image
                return (
                  <article key={item.id} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                    {image ? (
                      <img src={image} alt={name} loading="lazy" className="h-52 w-full object-cover" />
                    ) : (
                      <div className="flex h-52 items-center justify-center bg-slate-100 text-sm text-slate-500">Image not provided</div>
                    )}
                    <div className="p-6">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        {[item.specialty, item.category, item.department].filter(Boolean).join(' · ')}
                      </p>
                      <h2 className="mb-2 font-serif text-xl text-[#003B3D]">{name}</h2>
                      <p className="mb-4 line-clamp-3 text-sm text-gray-600">{summary || 'Contact the hospital for more information.'}</p>
                      {resource === 'services' && item.price != null && (
                        <p className="mb-4 font-semibold text-[#003B3D]">₦{Number(item.price).toLocaleString()}</p>
                      )}
                      <div className="flex gap-3">
                        <button type="button" onClick={() => setSelected(item)} className="flex-1 rounded-xl border border-[#003B3D] py-2 text-sm text-[#003B3D] transition hover:bg-[#003B3D] hover:text-white">
                          {resource === 'doctors' ? 'View Profile' : resource === 'services' ? 'Learn More' : 'Details'}
                        </button>
                        {resource !== 'facilities' && (
                          <Link
                            to={`/book-appointment?${resource === 'doctors' ? 'doctor' : resource === 'services' ? 'service' : 'department'}=${encodeURIComponent(resource === 'doctors' ? name : resource === 'services' ? name : item.department || name)}`}
                            className="flex-1 rounded-xl bg-[#F4BE65] py-2 text-center text-sm font-semibold text-[#002B30] transition hover:bg-[#FFD78D]"
                          >
                            Book
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {selected && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="directory-detail-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">{[selected.specialty, selected.category, selected.department].filter(Boolean).join(' · ')}</p>
                <h2 id="directory-detail-title" className="mt-1 font-serif text-2xl text-[#003B3D]">{selected.name || selected.title}</h2>
              </div>
              <button type="button" aria-label="Close details" onClick={() => setSelected(null)} className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-slate-100"><X size={20} /></button>
            </div>
            {selected.image_url && <img src={selected.image_url} alt="" className="mb-4 max-h-64 w-full rounded-xl object-cover" />}
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{selected.description || selected.bio || 'Contact the hospital for more information.'}</p>
            {selected.price != null && <p className="mt-4 font-semibold text-[#003B3D]">₦{Number(selected.price).toLocaleString()}</p>}
            <div className="mt-6 flex justify-end">
              <button type="button" onClick={() => setSelected(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Close</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
