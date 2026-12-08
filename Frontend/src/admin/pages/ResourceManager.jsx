import { useState } from 'react'
import { Eye, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { DataTable } from '../components/DataTable'
import { Modal } from '../components/Modal'
import { ResourceEditor } from '../components/ResourceEditor'
import { useResource } from '../hooks/useResource'

export default function ResourceManager({ resource, title, singular, description, fields, columns, allowDelete = true, allowEdit = true }) {
  const {
    data,
    loading,
    error,
    mutationLoading,
    refetch,
    createRecord,
    updateRecord,
    deleteRecord,
  } = useResource(resource, { orderBy: 'created_at', ascending: false })
  const [editor, setEditor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [actionError, setActionError] = useState('')

  const openEditor = (mode, record = null) => {
    setActionError('')
    setEditor({ mode, record })
  }

  const saveRecord = async (values) => {
    if (editor.mode === 'edit') {
      await updateRecord(editor.record.id, values)
    } else {
      await createRecord(values)
    }
    setEditor(null)
  }

  const confirmDelete = async () => {
    setActionError('')
    try {
      await deleteRecord(deleteTarget.id)
      setDeleteTarget(null)
    } catch (requestError) {
      setActionError(requestError.message || `Unable to delete ${title.toLowerCase()}.`)
      setDeleteTarget(null)
    }
  }

  const actionColumn = {
    key: 'actions',
    label: 'Actions',
    actions: [
      { label: 'View', icon: Eye, handler: (record) => openEditor('view', record) },
      ...(allowEdit ? [{ label: 'Edit', icon: Pencil, handler: (record) => openEditor('edit', record) }] : []),
      ...(allowDelete ? [{ label: 'Delete', icon: Trash2, handler: (record) => setDeleteTarget(record) }] : []),
    ],
  }
  const normalizedData = data.map((record) => ({
    ...record,
    ...Object.fromEntries(fields
      .filter((field) => record[field.key] === undefined)
      .map((field) => [field.key, field.aliases?.map((key) => record[key]).find((value) => value !== undefined) ?? ''])),
  }))

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">{title}</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">{description}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refetch} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-[#1E3A3D] dark:text-gray-300 dark:hover:bg-[#163A3F]">
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
          <button type="button" onClick={() => openEditor('create')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#003B3D] px-4 text-sm font-medium text-white hover:bg-[#082B3B]">
            <Plus size={16} aria-hidden="true" /> Add {singular}
          </button>
        </div>
      </div>

      <div className="admin-glass-surface rounded-2xl border border-[var(--border-default)] p-5">
        <p className="text-sm text-[var(--text-muted)]">Showing {data.length} live {title.toLowerCase()} record{data.length === 1 ? '' : 's'}.</p>
      </div>

      {(error || actionError) && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {actionError || error}
        </p>
      )}

      {loading ? (
        <div role="status" className="admin-glass-surface rounded-2xl border border-[var(--border-default)] p-10 text-center text-sm text-[var(--text-muted)]">
          Loading {title.toLowerCase()}…
        </div>
      ) : (
        <DataTable columns={[...columns, actionColumn]} data={normalizedData} emptyMessage={`No ${title.toLowerCase()} have been added yet.`} />
      )}

      {editor && (
        <ResourceEditor
          key={`${editor.mode}:${editor.record?.id || 'new'}`}
          open
          mode={editor.mode}
          title={editor.mode === 'create' ? `Add ${singular}` : `${editor.mode === 'edit' ? 'Edit' : 'View'} ${singular}`}
          fields={fields}
          record={editor.record}
          saving={mutationLoading}
          onClose={() => setEditor(null)}
          onSave={saveRecord}
        />
      )}

      <Modal isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={`Delete ${singular}?`} size="sm">
        <div className="space-y-5">
          <p className="text-sm text-gray-600 dark:text-gray-300">This will permanently delete this record from the backend.</p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-[#1E3A3D]">Keep record</button>
            <button type="button" onClick={confirmDelete} disabled={mutationLoading} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {mutationLoading ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
