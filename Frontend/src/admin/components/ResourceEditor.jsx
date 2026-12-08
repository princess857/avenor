import { useState } from 'react'
import { Modal } from './Modal'
import { useResource } from '../hooks/useResource'

const fieldClass = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 focus:border-[#003B3D] focus:outline-none focus:ring-1 focus:ring-[#003B3D] dark:border-[#1E3A3D] dark:bg-[#163A3F] dark:text-white'

function RelatedRecordSelect({ field, value, disabled, onChange }) {
  const resourceByType = {
    patient: 'patients',
    department: 'departments',
    staff: 'staff',
    inventory: 'inventory_items',
    medication: 'inventory_items',
    bed: 'beds',
  }
  const resource = resourceByType[field.type]
  const { data, loading, error } = useResource(resource, { limit: 500 })
  const valueFor = (record) => field.type === 'department' ? record.name : record.id
  const labelFor = (record) => {
    if (field.type === 'department') return record.name || record.id
    if (field.type === 'staff') {
      return [record.name || record.id, record.role, record.department].filter(Boolean).join(' · ')
    }
    if (field.type === 'bed') return `${record.ward || 'Ward'} · ${record.bed_number || record.id} (${record.status || 'Unknown'})`
    if (field.type === 'inventory') return `${record.sku || record.id} · ${record.name || 'Item'}`
    return record.name || record.patient_name || record.id
  }
  const availableRecords = field.type === 'bed'
    ? data.filter((record) => record.status === 'Available')
    : field.type === 'medication'
      ? data.filter((record) => record.stock_type === 'Medication' && record.status === 'Active')
    : data
  const selectedRecord = data.find((record) => String(valueFor(record)) === String(value))
  return (
    <>
      <select
        required={field.required}
        value={value ?? ''}
        disabled={disabled || loading || Boolean(error)}
        onChange={onChange}
        className={fieldClass}
      >
        <option value="">
          {loading
            ? `Loading ${resource}…`
            : error
              ? `Unable to load ${resource}`
              : availableRecords.length
                ? `Select ${field.label.toLowerCase()}`
                : `No ${resource} available`}
        </option>
        {availableRecords.map((record) => (
          <option key={record.id} value={valueFor(record)}>
            {labelFor(record)}
          </option>
        ))}
        {selectedRecord && !availableRecords.some((record) => String(valueFor(record)) === String(value)) && (
          <option value={value}>{labelFor(selectedRecord)}</option>
        )}
        {value && !selectedRecord && <option value={value}>{value}</option>}
      </select>
      {error && <span role="alert" className="block text-xs text-red-600">{error}</span>}
    </>
  )
}

export function ResourceEditor({ open, mode, title, fields, record, saving, onClose, onSave }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((field) => [
    field.key,
    record?.[field.key] ?? field.defaultValue ?? '',
  ])))
  const [error, setError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    try {
      await onSave(Object.fromEntries(fields.map((field) => [
        field.key,
        field.type === 'number' && values[field.key] !== '' ? Number(values[field.key]) : values[field.key],
      ])))
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this record.')
    }
  }

  const readOnly = mode === 'view'

  return (
    <Modal isOpen={open} onClose={onClose} title={title} size="lg">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.key} className={`space-y-2 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
              <span className="block text-sm font-medium text-gray-700 dark:text-gray-300">{field.label}</span>
              {readOnly ? (
                <p className={`${fieldClass} min-h-11 whitespace-pre-wrap`}>{values[field.key] || '—'}</p>
              ) : field.readOnly ? (
                <input type={field.type === 'number' ? 'number' : 'text'} value={values[field.key] ?? ''} readOnly className={`${fieldClass} cursor-not-allowed opacity-75`} />
              ) : ['patient', 'staff', 'inventory', 'medication', 'bed'].includes(field.type) || field.key === 'department' ? (
                <RelatedRecordSelect
                  field={field.key === 'department' ? { ...field, type: 'department' } : field}
                  value={values[field.key]}
                  disabled={saving}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                />
              ) : field.type === 'select' ? (
                <select
                  required={field.required}
                  value={values[field.key] ?? ''}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  className={fieldClass}
                >
                  <option value="">Select {field.label.toLowerCase()}</option>
                  {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  required={field.required}
                  rows={4}
                  value={values[field.key] ?? ''}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  className={fieldClass}
                />
              ) : (
                <input
                  required={field.required}
                  type={field.type || 'text'}
                  min={field.type === 'number' ? '0' : undefined}
                  value={values[field.key] ?? ''}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  className={fieldClass}
                />
              )}
            </label>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-3 border-t border-gray-200 pt-4 dark:border-[#1E3A3D]">
          <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-[#1E3A3D] dark:text-gray-300 dark:hover:bg-[#163A3F]">
            {readOnly ? 'Close' : 'Cancel'}
          </button>
          {!readOnly && (
            <button type="submit" disabled={saving} className="rounded-xl bg-[#003B3D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#082B3B] disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
