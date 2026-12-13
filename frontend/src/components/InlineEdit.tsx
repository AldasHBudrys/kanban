import { useEffect, useRef, useState } from 'react'

type Props = { value: string; label: string; maxLength: number; onSave: (value: string) => void; className?: string }

/**
 * Text that turns into an input when clicked. Enter or clicking away saves, Esc cancels.
 * Empty or unchanged text just closes the input. Every way of leaving goes through onBlur, so saving happens in one place.
 */
export default function InlineEdit({ value, label, maxLength, onSave, className = '' }: Props) {
  const [editing, setEditing] = useState(false)
  const cancelled = useRef(false)
  const viaKeyboard = useRef(false) // after Enter/Esc, put focus back on the text so keyboard users don't lose their place
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!editing && viaKeyboard.current) button.current?.focus()
    viaKeyboard.current = false
  }, [editing])

  if (!editing) {
    return (
      <button ref={button} type="button" aria-label={label} onClick={() => { cancelled.current = false; setEditing(true) }}
        className={`rounded px-1 text-left [overflow-wrap:anywhere] hover:bg-slate-200/70 ${className}`}>
        {value}
      </button>
    )
  }

  return (
    <input autoFocus defaultValue={value} maxLength={maxLength} aria-label={label}
      className={`w-full rounded border border-blue-500 bg-white px-1 ${className}`}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault() // otherwise the same Enter press "clicks" the text button we focus next, reopening the editor
        cancelled.current = e.key === 'Escape'
        viaKeyboard.current = true
        e.currentTarget.blur()
      }}
      onBlur={(e) => {
        setEditing(false)
        const next = e.currentTarget.value.trim()
        if (!cancelled.current && next && next !== value) onSave(next)
      }} />
  )
}
