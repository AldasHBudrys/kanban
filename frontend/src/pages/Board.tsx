import {
  closestCenter, closestCorners, DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, MouseSensor, TouchSensor, useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent, type KeyboardCoordinateGetter, type UniqueIdentifier,
} from '@dnd-kit/core'
import { horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import AddForm from '../components/AddForm'
import InlineEdit from '../components/InlineEdit'
import Skeleton from '../components/Skeleton'
import { api, ApiError, refusal, type Board, type Card, type Column } from '../api'
import { cardMoveMutation, columnMoveHint, columnMoveMutation, columnOf, moveCard, moveColumn, moveHint, reloadBoard, type CardMove, type ColumnMove } from '../board'

type Change = { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: unknown }
type Save = (change: Change) => Promise<boolean> // true = saved; never throws (the page shows the error)

// Drag ids: a card is its numeric id, a column "col-<id>" (the column itself, which can be dragged) and "list-<id>" (its
// card list, where cards are dropped). Different shapes, so they can never clash.
const columnDragId = (id: number) => `col-${id}`
const listDropId = (id: number) => `list-${id}`
const isColumnId = (id: UniqueIdentifier) => typeof id === 'string' && id.startsWith('col-')
const idNumber = (id: UniqueIdentifier) => Number(String(id).replace(/^\D+/, '')) // "col-5" / "list-5" / 5 → 5
const droppedColumnId = (id: UniqueIdentifier) => (typeof id === 'string' && id.startsWith('list-') ? idNumber(id) : null)

/**
 * /boards/:id: the whole board comes from one request (GET /boards/{id} nests columns and cards).
 * Edits are sent to the API, then the board is refetched. Card and column drags are optimistic: the cached board changes while
 * you drag, and rolls back if the server refuses the move (see board.ts).
 */
export default function BoardPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = ['board', id]

  // One mutation for every create/rename/delete on this page: send it, then reload the board (and the list, for renames).
  const change = useMutation({
    mutationKey: key,
    mutationFn: ({ path, method, body }: Change) => api(path, { method, body }),
    onSettled: () => {
      reloadBoard(queryClient, key, 1)
      queryClient.invalidateQueries({ queryKey: ['boards'] })
    },
  })
  // The message stays until it's dismissed or the next save starts. Set per save (not from change.isError, which only
  // knows the latest one), so a failed move is still reported when a later one succeeds.
  const [error, setError] = useState<string | null>(null)
  const failed = (message = "Couldn't save that change. Try again.") => setError(message)
  const save: Save = (c) => {
    setError(null)
    return change.mutateAsync(c).then(() => true, (e) => { failed(refusal(e)); return false })
  }

  const move = useMutation(cardMoveMutation(queryClient, id!))
  const moveCol = useMutation(columnMoveMutation(queryClient, id!))
  const drag = useBoardDrag(key,
    (m) => { setError(null); move.mutateAsync(m).catch(() => failed()) },
    (m) => { setError(null); moveCol.mutateAsync(m).catch(() => failed()) })

  const board = useQuery({
    queryKey: key,
    queryFn: () => api<Board>(`boards/${id}`),
    // No reloads mid-drag: one landing then would replace the board under the drag and lose the drop. Any reload
    // asked for meanwhile runs when the drag ends.
    enabled: !drag.dragging,
    // While something is saving, what's on screen is newer than the server's copy, so don't reload by yourself (after a
    // drag, or when the window gets focus). The last save to finish reloads the board (reloadBoard).
    staleTime: () => (queryClient.isMutating({ mutationKey: key }) > 0 ? Infinity : 0),
  })

  const remove = useMutation({
    mutationFn: () => api(`boards/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: key })
      queryClient.invalidateQueries({ queryKey: ['boards'] })
      navigate('/boards', { replace: true })
    },
    onError: () => failed(),
  })

  if (board.isPending) {
    return (
      <main className="px-4 py-6">
        <p role="status" className="sr-only">Loading…</p>
        <Skeleton className="h-8 w-48" />
        <div className="mt-5 flex items-start gap-3 overflow-hidden">
          {['h-48', 'h-36', 'h-40'].map((height) => <Skeleton key={height} className={`w-72 shrink-0 ${height}`} />)}
        </div>
      </main>
    )
  }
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
      {error && ( // fixed to the screen: on a long board the top of the page may be scrolled away
        <div role="alert" className="fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-md items-start gap-3 rounded-md bg-red-700 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          <p className="flex-1">{error}</p>
          <button onClick={() => setError(null)} aria-label="Dismiss message" className="rounded px-1 hover:bg-red-800">✕</button>
        </div>
      )}
      {b.columns.length === 0 && <p className="mt-5 text-slate-600">No columns yet. Add your first one below, for example "To do".</p>}

      {/* measuring Always: re-measure columns during a drag, since the row scrolls sideways and cards move between lists */}
      <DndContext sensors={drag.sensors} collisionDetection={drag.collisionDetection} accessibility={drag.accessibility}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        autoScroll={{ acceleration: 2 }} // about one column a second; the default (10) flies past whole columns on a phone
        onDragStart={drag.onDragStart} onDragOver={drag.onDragOver} onDragEnd={drag.onDragEnd} onDragCancel={drag.onDragCancel}>
        {/* Columns sit in a row that scrolls sideways when they don't fit; the page itself never scrolls sideways. */}
        <div className="mt-5 flex items-start gap-3 overflow-x-auto pb-4">
          <SortableContext items={b.columns.map((c) => columnDragId(c.id))} strategy={horizontalListSortingStrategy}>
            {b.columns.map((c) => <ColumnView key={c.id} column={c} save={save} />)}
          </SortableContext>
          <section aria-label="Add column" className="w-72 shrink-0 rounded-lg bg-slate-200/50 p-2">
            <AddForm label="New column name" placeholder="Add a column" maxLength={100}
              onAdd={(name) => save({ path: `boards/${b.id}/columns`, method: 'POST', body: { name } })} />
          </section>
        </div>
        {/* What's under the pointer while dragging; the original stays in place as a faded placeholder.
            No rotate: a tilted box confuses arrow-key moves. */}
        <DragOverlay>
          {drag.activeCard && <CardFace card={drag.activeCard} className="shadow-lg ring-2 ring-blue-500" />}
          {drag.activeColumn && (
            <div className="w-72 rounded-lg bg-slate-200 p-2 shadow-lg ring-2 ring-blue-500">
              <p className="font-semibold">{drag.activeColumn.name}</p>
              <p className="text-sm text-slate-600">{drag.activeColumn.cards.length} card{drag.activeColumn.cards.length === 1 ? '' : 's'}</p>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </main>
  )
}

/**
 * Drag-and-drop for cards and columns (one DndContext, so only one thing moves at a time). While a card is dragged
 * between columns it moves in the cached board (so the target column opens a gap); on drop the final spot is sent to the
 * server. `before` is the board from drag start, used for rollback.
 */
function useBoardDrag(key: unknown[], commitCard: (m: CardMove) => void, commitColumn: (m: ColumnMove) => void) {
  const queryClient = useQueryClient()
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null)
  const before = useRef<Board | null>(null)
  const current = () => queryClient.getQueryData<Board>(key)!
  // Put the board from drag start back, then reload: a save that finished mid-drag may have changed what the server has.
  const restore = (board: Board) => {
    queryClient.setQueryData(key, board)
    reloadBoard(queryClient, key)
  }

  // A column only lands between columns, a card only in card lists: each ignores the other's drop targets.
  // keyboardTarget: for Left/Right, dnd-kit guesses the neighbour from screen positions, which misfires in a
  // sideways-scrolling row, so we pick the neighbouring column from the board data and force it as the drop target.
  const keyboardTarget = useRef<string | null>(null)
  const collisionDetection: CollisionDetection = (args) => {
    if (keyboardTarget.current) return [{ id: keyboardTarget.current }]
    const column = isColumnId(args.active.id)
    const droppableContainers = args.droppableContainers.filter((c) => isColumnId(c.id) === column)
    return (column ? closestCenter : closestCorners)({ ...args, droppableContainers })
  }
  const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    keyboardTarget.current = null
    const active = args.context.active?.id ?? 0
    const sideways = event.code === 'ArrowLeft' || event.code === 'ArrowRight'
    if (!sideways) return isColumnId(active) ? undefined : sortableKeyboardCoordinates(event, args) // columns only move sideways
    event.preventDefault()
    const board = current()
    // A dragged column stays put in the data until it's dropped, so count from the column it's currently over.
    const over = args.context.over?.id
    const fromId = isColumnId(active) ? idNumber(over !== undefined && isColumnId(over) ? over : active) : columnOf(board, Number(active))?.id
    const target = board.columns[board.columns.findIndex((c) => c.id === fromId) + (event.code === 'ArrowRight' ? 1 : -1)]
    const targetId = target && (isColumnId(active) ? columnDragId(target.id) : listDropId(target.id))
    const node = targetId && args.context.droppableContainers.get(targetId)?.node.current
    if (!node) return undefined // no column that way: stay put
    keyboardTarget.current = targetId
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' }) // scroll first, then measure, so the numbers match the screen
    const rect = node.getBoundingClientRect()
    // A card lands at the bottom of that column's list; a column takes the neighbour's place.
    return isColumnId(active) ? { x: rect.left, y: rect.top } : { x: rect.left, y: rect.bottom }
  }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }), // a plain click still opens the editor
    // On a phone: hold, then drag. Moving right away (more than 8px) scrolls the page as usual; a quick tap opens the editor.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Space picks up / drops, Esc cancels. Enter is left alone because it opens the card editor.
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )

  // Screen reader messages with names instead of dnd-kit's default "draggable item 5".
  const findColumn = (id: UniqueIdentifier) => current().columns.find((c) => c.id === idNumber(id))
  const name = (id: UniqueIdentifier) => isColumnId(id)
    ? `column ${findColumn(id)?.name ?? ''}`
    : `card ${columnOf(current(), Number(id))?.cards.find((c) => c.id === id)?.title ?? ''}`
  // Where the item lands if dropped on `overId` (same rules as onDragEnd below).
  const landing = (activeId: UniqueIdentifier, overId: UniqueIdentifier) => {
    const board = current()
    if (isColumnId(activeId)) return `position ${board.columns.findIndex((c) => c.id === idNumber(overId)) + 1} of ${board.columns.length}`
    const column = board.columns.find((c) => c.id === (droppedColumnId(overId) ?? columnOf(board, Number(overId))?.id))
    if (!column) return 'nowhere'
    const own = column.cards.findIndex((c) => c.id === activeId)
    const hovered = column.cards.findIndex((c) => c.id === overId)
    const index = hovered >= 0 ? hovered : own >= 0 ? own : column.cards.length
    return `position ${index + 1} of ${column.cards.length + (own >= 0 ? 0 : 1)} in column ${column.name}`
  }
  const accessibility: { announcements: Announcements; screenReaderInstructions: { draggable: string } } = {
    screenReaderInstructions: { draggable: 'To move, press Space, use the arrow keys, then Space to drop or Escape to cancel. Press Enter on a card to edit it.' },
    announcements: {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
      onDragOver: ({ active, over }) => (over ? `The ${name(active.id)} is at ${landing(active.id, over.id)}.` : `The ${name(active.id)} is not over a drop area.`),
      onDragEnd: ({ active, over }) => (over ? `Dropped ${name(active.id)} at ${landing(active.id, over.id)}.` : `The ${name(active.id)} was put back.`),
      onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
    },
  }

  const onDragStart = ({ active }: DragStartEvent) => {
    keyboardTarget.current = null
    queryClient.cancelQueries({ queryKey: key }) // a background refetch mid-drag would undo the preview
    before.current = current()
    setActiveId(active.id)
  }

  // A card crossing into another column moves there now, so that column makes room for it.
  // (Columns, and cards within one column, need nothing here: SortableContext animates the gap itself.)
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || over.id === active.id || isColumnId(active.id)) return
    const board = current()
    const from = columnOf(board, Number(active.id))
    const to = board.columns.find((c) => c.id === (droppedColumnId(over.id) ?? columnOf(board, Number(over.id))?.id))
    if (!from || !to || from.id === to.id) return
    const overIndex = to.cards.findIndex((c) => c.id === over.id)
    queryClient.setQueryData(key, moveCard(board, Number(active.id), to.id, overIndex < 0 ? to.cards.length : overIndex))
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    keyboardTarget.current = null
    const start = before.current
    before.current = null
    setActiveId(null)
    if (!start) return
    if (!over) return restore(start) // dropped outside every drop area
    const board = current()

    if (isColumnId(active.id)) {
      const columnId = idNumber(active.id)
      const toIndex = board.columns.findIndex((c) => isColumnId(over.id) && c.id === idNumber(over.id))
      if (toIndex < 0) return restore(start) // not dropped on a column: leave it where it was
      const after = moveColumn(board, columnId, toIndex)
      if (JSON.stringify(columnMoveHint(start, columnId)) === JSON.stringify(columnMoveHint(after, columnId))) return restore(start) // didn't move
      queryClient.setQueryData(key, after) // now, not a moment later: a reload asked for mid-drag would start as the drag ends
      return commitColumn({ columnId, before: start, after })
    }

    const cardId = Number(active.id)
    const column = columnOf(board, cardId)!
    const overIndex = column.cards.findIndex((c) => c.id === over.id)
    const after = overIndex < 0 ? board : moveCard(board, cardId, column.id, overIndex) // reorder within the final column
    const same = JSON.stringify(moveHint(start, cardId)) === JSON.stringify(moveHint(after, cardId))
    if (same) return restore(start) // dropped where it started: nothing to save
    queryClient.setQueryData(key, after) // same reason as for columns above
    commitCard({ cardId, before: start, after })
  }

  const onDragCancel = () => { // Esc: put everything back
    keyboardTarget.current = null
    if (before.current) restore(before.current)
    before.current = null
    setActiveId(null)
  }

  const activeColumn = activeId !== null && isColumnId(activeId) ? findColumn(activeId) ?? null : null
  const activeCard = activeId === null || isColumnId(activeId) ? null
    : columnOf(current(), Number(activeId))?.cards.find((c) => c.id === activeId) ?? null
  return { sensors, collisionDetection, accessibility, dragging: activeId !== null, activeCard, activeColumn, onDragStart, onDragOver, onDragEnd, onDragCancel }
}

function ColumnView({ column: c, save }: { column: Column; save: Save }) {
  const n = c.cards.length
  const { setNodeRef: setListRef } = useDroppable({ id: listDropId(c.id) }) // lets a card be dropped on an empty column or below the last card
  // The whole column moves; only the grip button starts a drag (the name is click-to-rename).
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: columnDragId(c.id) })
  const confirmDelete = () =>
    confirm(n ? `Delete column "${c.name}" and its ${n} card${n === 1 ? '' : 's'}?` : `Delete column "${c.name}"?`)

  return (
    <section ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} aria-label={c.name}
      className={`relative w-72 shrink-0 rounded-lg bg-slate-200/70 p-2 ${isDragging ? 'opacity-40' : ''}`}>
      <div className="mb-2 flex items-start gap-1">
        <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Move column ${c.name}`} title="Drag to move column"
          className="cursor-grab touch-manipulation select-none rounded px-1 text-slate-500 hover:bg-slate-300">⋮⋮</button>
        <h2 className="min-w-0 flex-1 font-semibold">
          <InlineEdit value={c.name} label={`Rename column ${c.name}`} maxLength={100}
            onSave={(name) => save({ path: `columns/${c.id}`, method: 'PATCH', body: { name } })} />
        </h2>
        <span className="pt-0.5 text-sm text-slate-500"><span className="sr-only">Cards: </span>{n}</span>
        <button aria-label={`Delete column ${c.name}`} title="Delete column"
          onClick={() => confirmDelete() && save({ path: `columns/${c.id}`, method: 'DELETE' })}
          className="rounded px-1.5 text-slate-500 hover:bg-slate-300 hover:text-red-700">✕</button>
      </div>
      <SortableContext items={c.cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        {/* The list (not the whole column) is the drop target: its left edge lines up with the cards, which arrow-key
            moves rely on. min-h keeps an empty column droppable. */}
        <ul ref={setListRef} className="flex min-h-10 flex-col gap-2">
          {c.cards.map((card) => <CardView key={card.id} card={card} save={save} />)}
        </ul>
      </SortableContext>
      <div className="mt-2">
        <AddForm label={`New card in ${c.name}`} placeholder="Add a card" maxLength={200}
          onAdd={(title) => save({ path: `columns/${c.id}/cards`, method: 'POST', body: { title } })} />
      </div>
    </section>
  )
}

/** The card's look, shared by the list and the drag overlay. */
function CardFace({ card, className = '' }: { card: Card; className?: string }) {
  return (
    <div className={`w-full rounded-md bg-white p-2 text-left text-sm shadow-sm [overflow-wrap:anywhere] ${className}`}>
      <span className="block font-medium">{card.title}</span>
      {card.description && <span className="mt-1 line-clamp-3 whitespace-pre-line text-slate-600">{card.description}</span>}
    </div>
  )
}

/**
 * A card: drag it to move (mouse, touch or keyboard), click or Enter to edit it in place (title + description).
 * In the editor, Enter in the title saves and Esc cancels.
 */
function CardView({ card, save }: { card: Card; save: Save }) {
  const [editing, setEditing] = useState(false)
  // The <li> is what moves; the card button is what you grab. A card being edited can't be dragged.
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: card.id, disabled: editing })
  const style = { transform: CSS.Translate.toString(transform), transition }
  const opener = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  useEffect(() => { // when the editor closes, put focus back on the card so keyboard users keep their place
    if (!editing && wasEditing.current) opener.current?.focus()
    wasEditing.current = editing
  }, [editing])

  if (!editing) {
    return (
      <li ref={setNodeRef} style={style} className={isDragging ? 'opacity-40' : ''}>
        <button ref={(el) => { opener.current = el; setActivatorNodeRef(el) }} {...attributes} {...listeners}
          onClick={() => setEditing(true)} aria-label={`Edit card ${card.title}`}
          // select-none, no callout: holding a card to drag it must not select its text or open the phone's long-press menu
          className="block w-full touch-manipulation select-none rounded-md [-webkit-touch-callout:none] text-left hover:ring-2 hover:ring-blue-300">
          <CardFace card={card} />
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
    <li ref={setNodeRef} style={style}>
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
