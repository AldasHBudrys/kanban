import { useEffect, useRef, useState } from 'react'

type Props = { value: string; label: string; maxLength: number; onSave: (value: string) => Promise<boolean>; className?: string }

/**
 * Text that turns into an input when clicked. Enter or clicking away saves, Esc cancels.
 * Empty or unchanged text just closes the input. It closes only once saved (onSave gives true), so a failed save keeps
 * your text. Every way of leaving goes through onBlur, so saving happens in one place.
 */
export default function InlineEdit({ value, label, maxLength, onSave, className = '' }: Props) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const cancelled = useRef(false)
  const viaKeyboard = useRef(false) // after Enter/Esc, put focus back on the text so keyboard users don't lose their place
  const button = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (saving) return
    // Only if focus is still nowhere: don't pull it back from something the user clicked while we were saving.
    if (viaKeyboard.current && document.activeElement === document.body) (editing ? input : button).current?.focus()
    viaKeyboard.current = false
  }, [editing, saving])

  const finish = async (next: string) => {
    if (saving) return
    if (!cancelled.current && next && next !== value) {
      setSaving(true)
      const saved = await onSave(next)
      setSaving(false)
      if (!saved) return
    }
    setEditing(false)
  }

  if (!editing) {
    return (
      <button ref={button} type="button" aria-label={label} onClick={() => { cancelled.current = false; setEditing(true) }}
        className={`rounded px-1 text-left [overflow-wrap:anywhere] hover:bg-slate-200/70 ${className}`}>
        {value}
      </button>
    )
  }

  return (
    <input ref={input} autoFocus readOnly={saving} aria-busy={saving} defaultValue={value} maxLength={maxLength} aria-label={label}
      className={`w-full rounded border border-blue-500 bg-white px-1 read-only:opacity-60 ${className}`}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault() // otherwise the same Enter press "clicks" the text button we focus next, reopening the editor
        if (saving) return
        cancelled.current = e.key === 'Escape'
        viaKeyboard.current = true
        e.currentTarget.blur()
      }}
      onBlur={(e) => finish(e.currentTarget.value.trim())} />
  )
}
