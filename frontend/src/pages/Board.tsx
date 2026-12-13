import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import AddForm from '../components/AddForm'
import InlineEdit from '../components/InlineEdit'
import { api, ApiError, type Board, type Card, type Column } from '../api'

type Change = { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: unknown }
type Save = (change: Change) => Promise<boolean> // true = saved; never throws (the page shows the error)

/**
 * /boards/:id: the whole board comes from one request (GET /boards/{id} nests columns and cards).
 * Every edit is sent to the API, then the board is refetched. shortcut: not optimistic yet; the screen updates after the
 * server answers (a fraction of a second). Step 6 adds optimistic updates with rollback for dragging.
 */
export default function BoardPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = ['board', id]
  const board = useQuery({ queryKey: key, queryFn: () => api<Board>(`boards/${id}`) })

  // One mutation for every create/rename/delete on this page: send it, then reload the board (and the list, for renames).
  const change = useMutation({
    mutationFn: ({ path, method, body }: Change) => api(path, { method, body }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key })
      queryClient.invalidateQueries({ queryKey: ['boards'] })
    },
  })
  const save: Save = (c) => change.mutateAsync(c).then(() => true, () => false)

  const remove = useMutation({
    mutationFn: () => api(`boards/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: key })
      queryClient.invalidateQueries({ queryKey: ['boards'] })
      navigate('/boards', { replace: true })
    },
  })

  if (board.isPending) return <main className="px-4 py-8 text-slate-600">Loading…</main>
  if (board.isError) {
    const missing = board.error instanceof ApiError && [403, 404].includes(board.error.status) // someone else's board looks the same as no board
    return (
      <main className="px-4 py-8">
        <title>Board not found | Kanban</title>
        <p role="alert" className="font-semibold">{missing ? 'Board not found.' : "Couldn't load this board. Refresh to try again."}</p>
        <Link to="/boards" className="mt-2 inline-block font-semibold text-blue-700 hover:underline">Back to your boards</Link>
      </main>
    )
  }

  const b = board.data
  return (
    <main className="px-4 py-6">
      <title>{`${b.name} | Kanban`}</title>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 text-2xl font-bold">
          <InlineEdit value={b.name} label={`Rename board ${b.name}`} maxLength={100}
            onSave={(name) => save({ path: `boards/${b.id}`, method: 'PATCH', body: { name } })} />
        </h1>
        <button disabled={remove.isPending}
          onClick={() => confirm(`Delete board "${b.name}" with all its columns and cards?`) && remove.mutate()}
          className="ml-auto rounded-md border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
          Delete board
        </button>
      </div>
      {(change.isError || remove.isError) && (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">Couldn't save that change. Try again.</p>
      )}

      {/* Columns sit in a row that scrolls sideways when they don't fit; the page itself never scrolls sideways. */}
      <div className="mt-5 flex items-start gap-3 overflow-x-auto pb-4">
        {b.columns.map((c) => <ColumnView key={c.id} column={c} save={save} />)}
        <section aria-label="Add column" className="w-72 shrink-0 rounded-lg bg-slate-200/50 p-2">
          <AddForm label="New column name" placeholder="Add a column" maxLength={100}
            onAdd={(name) => save({ path: `boards/${b.id}/columns`, method: 'POST', body: { name } })} />
        </section>
      </div>
    </main>
  )
}

function ColumnView({ column: c, save }: { column: Column; save: Save }) {
  const n = c.cards.length
  const confirmDelete = () =>
    confirm(n ? `Delete column "${c.name}" and its ${n} card${n === 1 ? '' : 's'}?` : `Delete column "${c.name}"?`)

  return (
    <section aria-label={c.name} className="relative w-72 shrink-0 rounded-lg bg-slate-200/70 p-2">
      <div className="mb-2 flex items-start gap-1">
        <h2 className="min-w-0 flex-1 font-semibold">
          <InlineEdit value={c.name} label={`Rename column ${c.name}`} maxLength={100}
            onSave={(name) => save({ path: `columns/${c.id}`, method: 'PATCH', body: { name } })} />
        </h2>
        <span className="pt-0.5 text-sm text-slate-500"><span className="sr-only">Cards: </span>{n}</span>
        <button aria-label={`Delete column ${c.name}`} title="Delete column"
          onClick={() => confirmDelete() && save({ path: `columns/${c.id}`, method: 'DELETE' })}
          className="rounded px-1.5 text-slate-500 hover:bg-slate-300 hover:text-red-700">✕</button>
      </div>
      <ul className="flex flex-col gap-2">
        {c.cards.map((card) => <CardView key={card.id} card={card} save={save} />)}
      </ul>
      <div className="mt-2">
        <AddForm label={`New card in ${c.name}`} placeholder="Add a card" maxLength={200}
          onAdd={(title) => save({ path: `columns/${c.id}/cards`, method: 'POST', body: { title } })} />
      </div>
    </section>
  )
}

/** A card: click to edit it in place (title + description). Enter in the title saves, Esc cancels. */
function CardView({ card, save }: { card: Card; save: Save }) {
  const [editing, setEditing] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  useEffect(() => { // when the editor closes, put focus back on the card so keyboard users keep their place
    if (!editing && wasEditing.current) opener.current?.focus()
    wasEditing.current = editing
  }, [editing])

  if (!editing) {
    return (
      <li>
        <button ref={opener} onClick={() => setEditing(true)} aria-label={`Edit card ${card.title}`}
          className="w-full rounded-md bg-white p-2 text-left text-sm shadow-sm [overflow-wrap:anywhere] hover:ring-2 hover:ring-blue-300">
          <span className="font-medium">{card.title}</span>
          {card.description && <span className="mt-1 line-clamp-3 whitespace-pre-line text-slate-600">{card.description}</span>}
        </button>
      </li>
    )
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title')).trim()
    const description = String(form.get('description')).trim() || null // empty textarea clears the description
    if (!title) return
    const changed = title !== card.title || description !== card.description
    // Close only once saved: if the save fails, the editor stays open with your text so nothing typed is lost.
    if (!changed || (await save({ path: `cards/${card.id}`, method: 'PATCH', body: { title, description } }))) setEditing(false)
  }

  return (
    <li>
      <form onSubmit={submit} onKeyDown={(e) => {
        if (e.key === 'Escape') setEditing(false)
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { // Enter in the title saves (in the description it's a new line)
          e.preventDefault() // stop the same Enter press from "clicking" the card button that gets focus after closing
          e.currentTarget.requestSubmit()
        }
      }}
        className="flex flex-col gap-2 rounded-md bg-white p-2 shadow-md ring-2 ring-blue-500">
        <input name="title" defaultValue={card.title} autoFocus required maxLength={200} aria-label="Card title"
          className="rounded border border-slate-300 px-2 py-1 text-sm font-medium" />
        <textarea name="description" defaultValue={card.description ?? ''} rows={4} maxLength={10000} aria-label="Card description"
          placeholder="Description (optional)" className="rounded border border-slate-300 px-2 py-1 text-sm" />
        <div className="flex gap-2">
          <button className="rounded-md bg-blue-600 px-3 py-1 text-sm font-semibold text-white hover:bg-blue-700">Save</button>
          <button type="button" onClick={() => setEditing(false)} className="rounded-md px-3 py-1 text-sm font-semibold hover:bg-slate-100">Cancel</button>
          <button type="button" onClick={() => confirm(`Delete card "${card.title}"?`) && save({ path: `cards/${card.id}`, method: 'DELETE' })}
            className="ml-auto rounded-md px-3 py-1 text-sm font-semibold text-red-700 hover:bg-red-50">Delete</button>
        </div>
      </form>
    </li>
  )
}
