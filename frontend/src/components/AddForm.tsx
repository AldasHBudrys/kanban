import { useState, type FormEvent } from 'react'

type Props = { label: string; placeholder: string; maxLength: number; onAdd: (value: string) => Promise<boolean>; disabled?: boolean }

/** One-field "add" form (new board, column or card). Enter submits; blank input is ignored.
 *  The field clears only once the server saved it, so a failed save keeps your text for a retry. */
export default function AddForm({ label, placeholder, maxLength, onAdd, disabled }: Props) {
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return // a second Enter before the server answers would add the same thing twice
    const input = e.currentTarget.elements.namedItem('value') as HTMLInputElement
    const value = input.value.trim()
    if (!value) return
    setPending(true)
    try {
      if (await onAdd(value)) input.value = ''
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input name="value" aria-label={label} placeholder={placeholder} maxLength={maxLength} autoComplete="off"
        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" />
      <button disabled={disabled || pending} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
        Add
      </button>
    </form>
  )
}
