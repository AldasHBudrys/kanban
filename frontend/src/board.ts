import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { api, type Board, type Card, type Column } from './api'

/** What the server needs for a move: the card's column and the card directly below it (null = bottom). */
export type MoveHint = { column_id: number; before_id: number | null }

/** The column a card is in, or undefined. */
export const columnOf = (board: Board, cardId: number) => board.columns.find((c) => c.cards.some((card) => card.id === cardId))

/**
 * A copy of the board with the card moved to `toIndex` in column `toColumnId`.
 * toIndex counts the target column's cards without the moved card (same as dnd-kit's arrayMove).
 */
export function moveCard(board: Board, cardId: number, toColumnId: number, toIndex: number): Board {
  const card = columnOf(board, cardId)?.cards.find((c) => c.id === cardId)
  if (!card || !board.columns.some((c) => c.id === toColumnId)) return board
  return {
    ...board,
    columns: board.columns.map((column) => {
      const cards = column.cards.filter((c) => c.id !== cardId)
      if (column.id === toColumnId) cards.splice(toIndex, 0, { ...card, column_id: toColumnId })
      return { ...column, cards }
    }),
  }
}

/** Where the card sits on this board, in the API's terms. */
export function moveHint(board: Board, cardId: number): MoveHint {
  const column = columnOf(board, cardId)
  if (!column) throw new Error(`Card ${cardId} is not on this board`)
  const index = column.cards.findIndex((c) => c.id === cardId)
  return { column_id: column.id, before_id: column.cards[index + 1]?.id ?? null }
}

export type CardMove = { cardId: number; before: Board; after: Board }
export type ColumnMove = { columnId: number; before: Board; after: Board }

/** A copy of the board with the column moved to `toIndex` (counted without the moved column, like arrayMove). */
export function moveColumn(board: Board, columnId: number, toIndex: number): Board {
  const column = board.columns.find((c) => c.id === columnId)
  if (!column) return board
  const columns = board.columns.filter((c) => c.id !== columnId)
  columns.splice(toIndex, 0, column)
  return { ...board, columns }
}

/** Where the column sits, in the API's terms: the column directly to its right (null = far right). */
export function columnMoveHint(board: Board, columnId: number): { before_id: number | null } {
  const index = board.columns.findIndex((c) => c.id === columnId)
  if (index < 0) throw new Error(`Column ${columnId} is not on this board`)
  return { before_id: board.columns[index + 1]?.id ?? null }
}

/**
 * Reload the board, unless another save on it is still running: the server doesn't have that one yet, so its old data
 * would undo it on screen. The last save to finish does the reload. Every save on a board has mutationKey = the board's
 * query key, which is how they're counted. `finishing` is 1 when called from a save's own onSettled (it still counts itself).
 */
export function reloadBoard(queryClient: QueryClient, key: QueryKey, finishing: 0 | 1 = 0) {
  if (queryClient.isMutating({ mutationKey: key }) === finishing) return queryClient.invalidateQueries({ queryKey: key })
}

/**
 * Mutation options for an optimistic move (per PLAN.md). `before` is the board when the drag started, `after` the
 * board with the item dropped. Plain options (no React), so the rollback can be unit-tested.
 */
function optimisticMove<M extends { before: Board; after: Board }>(queryClient: QueryClient, boardId: string, send: (move: M) => Promise<unknown>) {
  const key = ['board', boardId]
  return {
    mutationKey: key,
    scope: { id: key.join() }, // moves on one board are sent one at a time, so the server gets them in the order you made them
    mutationFn: send,
    onMutate: async ({ after }: M) => {
      await queryClient.cancelQueries({ queryKey: key }) // a refetch still in flight must not overwrite the new order
      queryClient.setQueryData(key, after) // screen updates now, before the server answers
    },
    onError: (_error: unknown, { before }: M) => {
      // Roll back, unless another save is running: `before` doesn't have that one. The reload after it puts this item back.
      if (queryClient.isMutating({ mutationKey: key }) === 1) queryClient.setQueryData(key, before)
    },
    onSettled: () => reloadBoard(queryClient, key, 1), // reload either way (a rebalance moves other items' numbers)
  }
}

export const cardMoveMutation = (queryClient: QueryClient, boardId: string) =>
  optimisticMove(queryClient, boardId, ({ cardId, after }: CardMove) =>
    api<Card>(`cards/${cardId}/move`, { method: 'PATCH', body: moveHint(after, cardId) }))

export const columnMoveMutation = (queryClient: QueryClient, boardId: string) =>
  optimisticMove(queryClient, boardId, ({ columnId, after }: ColumnMove) =>
    api<Column>(`columns/${columnId}/move`, { method: 'PATCH', body: columnMoveHint(after, columnId) }))
