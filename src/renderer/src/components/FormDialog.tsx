import { useState, type FormEvent } from 'react'
import { filterOptions, visibleChoice } from '../optionFilter'
import type { DialogField, DialogRequest } from '../useRepositoryController'

export function FormDialog({ request, onClose }: { request: DialogRequest; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(request.fields.map((field) => [field.name, field.initial]))
  )

  // A search that hides every choice of a select leaves it without a value, and there is nothing to confirm.
  const hasEmptyChoice = request.fields.some((field) => field.type === 'select' && values[field.name] === '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (hasEmptyChoice) return
    onClose()
    request.onSubmit(values)
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <h2>{request.title}</h2>
        {request.description && <p className="muted">{request.description}</p>}
        {request.fields.map((field, index) =>
          field.type === 'checkbox' ? (
            <label key={field.name} className="checkbox-field">
              <input
                type="checkbox"
                checked={values[field.name] === true}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.checked })}
              />
              {field.label}
            </label>
          ) : field.type === 'select' ? (
            <SelectField
              key={field.name}
              field={field}
              autoFocus={index === 0}
              value={String(values[field.name])}
              onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
            />
          ) : field.type === 'textarea' ? (
            <label key={field.name} className="text-field">
              <span>{field.label}</span>
              <textarea
                autoFocus={index === 0}
                rows={8}
                value={String(values[field.name])}
                placeholder={field.placeholder}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
              />
            </label>
          ) : (
            <label key={field.name} className="text-field">
              <span>{field.label}</span>
              <input
                type={field.type}
                autoFocus={index === 0}
                value={String(values[field.name])}
                placeholder={field.placeholder}
                onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
              />
            </label>
          )
        )}
        <div className="modal-buttons">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={request.danger ? 'danger-button' : 'primary'}
            autoFocus={request.fields.length === 0}
            disabled={hasEmptyChoice}
          >
            {request.confirmLabel}
          </button>
        </div>
      </form>
    </div>
  )
}

interface SelectFieldProps {
  field: DialogField
  autoFocus: boolean
  value: string
  onChange: (value: string) => void
}

/** A select whose choices a searchable field narrows down by typing in a box above it. */
function SelectField({ field, autoFocus, value, onChange }: SelectFieldProps) {
  const [query, setQuery] = useState('')
  const options = field.options ?? []
  const shown = field.searchable ? filterOptions(options, query) : options

  const search = (text: string) => {
    setQuery(text)
    const choice = visibleChoice(value, filterOptions(options, text)) ?? ''
    if (choice !== value) onChange(choice)
  }

  return (
    <label className="text-field">
      <span>{field.label}</span>
      {field.searchable && (
        <input type="search" autoFocus={autoFocus} value={query} placeholder="Search…" onChange={(event) => search(event.target.value)} />
      )}
      <select autoFocus={autoFocus && !field.searchable} value={value} onChange={(event) => onChange(event.target.value)}>
        {shown.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {shown.length === 0 && <span className="muted">Nothing matches "{query}"</span>}
    </label>
  )
}
