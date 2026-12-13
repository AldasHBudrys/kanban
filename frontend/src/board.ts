import type { QueryClient } from '@tanstack/react-query'
import { api, type Board, type Card } from './api'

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

/**
 * Mutation options for a card move (optimistic, per PLAN.md). `before` is the board when the drag started,
 * `after` the board with the card dropped. Plain options (no React), so the rollback can be unit-tested.
 */
export function cardMoveMutation(queryClient: QueryClient, boardId: string) {
  const key = ['board', boardId]
  return {
    mutationFn: ({ cardId, after }: CardMove) =>
      api<Card>(`cards/${cardId}/move`, { method: 'PATCH', body: moveHint(after, cardId) }),
    onMutate: async ({ after }: CardMove) => {
      await queryClient.cancelQueries({ queryKey: key }) // a refetch still in flight must not overwrite the new order
      queryClient.setQueryData(key, after) // screen updates now, before the server answers
    },
    onError: (_error: unknown, { before }: CardMove) => queryClient.setQueryData(key, before), // roll back
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }), // reload either way (a rebalance moves other cards' numbers)
  }
}
