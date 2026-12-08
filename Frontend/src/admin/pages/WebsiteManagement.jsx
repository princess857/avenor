import { ExternalLink } from 'lucide-react'
import ResourceManager from './ResourceManager'
import { resourceDefinitions } from './resourceDefinitions'

export default function WebsiteManagement() {
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm text-gray-700 hover:bg-gray-50 dark:border-[#1E3A3D] dark:text-gray-300 dark:hover:bg-[#163A3F]"
        >
          <ExternalLink size={16} aria-hidden="true" /> Preview Site
        </a>
      </div>
      <ResourceManager resource="site_content" {...resourceDefinitions.site_content} />
    </div>
  )
}
