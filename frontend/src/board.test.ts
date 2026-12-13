import { MutationObserver, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Board } from './api'
import { cardMoveMutation, columnMoveHint, columnMoveMutation, moveCard, moveColumn, moveHint } from './board'

const card = (id: number, column_id: number) => ({ id, column_id, title: `Card ${id}`, description: null, position: id * 1000 })
// Todo: 1, 2, 3 · Done: 4 · Empty: (none)
const board: Board = {
  id: 7,
  name: 'Test',
  columns: [
    { id: 10, board_id: 7, name: 'Todo', position: 1000, cards: [card(1, 10), card(2, 10), card(3, 10)] },
    { id: 20, board_id: 7, name: 'Done', position: 2000, cards: [card(4, 20)] },
    { id: 30, board_id: 7, name: 'Empty', position: 3000, cards: [] },
  ],
}
const ids = (b: Board) => b.columns.map((c) => c.cards.map((card) => card.id))

afterEach(() => vi.unstubAllGlobals())

describe('moveCard', () => {
  it('reorders within a column', () => {
    expect(ids(moveCard(board, 3, 10, 0))).toEqual([[3, 1, 2], [4], []])
    expect(ids(moveCard(board, 1, 10, 2))).toEqual([[2, 3, 1], [4], []])
  })

  it('moves to another column (top, bottom) and into an empty one', () => {
    expect(ids(moveCard(board, 2, 20, 0))).toEqual([[1, 3], [2, 4], []])
    expect(ids(moveCard(board, 2, 20, 1))).toEqual([[1, 3], [4, 2], []])
    const moved = moveCard(board, 2, 30, 0)
    expect(ids(moved)).toEqual([[1, 3], [4], [2]])
    expect(moved.columns[2].cards[0].column_id).toBe(30)
  })

  it('never changes the original board', () => {
    moveCard(board, 1, 20, 0)
    expect(ids(board)).toEqual([[1, 2, 3], [4], []])
  })
})

describe('moveHint', () => {
  it('names the column and the card below (null at the bottom)', () => {
    expect(moveHint(board, 1)).toEqual({ column_id: 10, before_id: 2 })
    expect(moveHint(board, 3)).toEqual({ column_id: 10, before_id: null })
    expect(moveHint(moveCard(board, 2, 30, 0), 2)).toEqual({ column_id: 30, before_id: null })
  })
})

describe('cardMoveMutation', () => {
  const run = async (status: number) => {
    const fetch = vi.fn(async () => new Response(status === 200 ? '{}' : null, { status }))
    vi.stubGlobal('fetch', fetch)
    const client = new QueryClient()
    client.setQueryData(['board', '7'], board)
    const after = moveCard(board, 1, 20, 0)
    // MutationObserver runs a mutation exactly like useMutation does, without React.
    await new MutationObserver(client, cardMoveMutation(client, '7')).mutate({ cardId: 1, before: board, after }).catch(() => {})
    return { cached: client.getQueryData<Board>(['board', '7'])!, fetch, after }
  }

  it('keeps the new order and sends the move hint when the server agrees', async () => {
    const { cached, fetch, after } = await run(200)
    expect(ids(cached)).toEqual(ids(after)) // [[2, 3], [1, 4], []]
    expect(fetch).toHaveBeenCalledWith('/api/cards/1/move', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ column_id: 20, before_id: 4 }) }))
  })

  it('rolls back to the board from before the drag when the server fails', async () => {
    const { cached } = await run(500)
    expect(ids(cached)).toEqual(ids(board)) // back to [[1, 2, 3], [4], []]
  })
})

const columnIds = (b: Board) => b.columns.map((c) => c.id)

describe('moveColumn + columnMoveHint', () => {
  it('reorders columns and names the column to the right (null at the far right)', () => {
    expect(columnIds(moveColumn(board, 30, 0))).toEqual([30, 10, 20])
    expect(columnIds(moveColumn(board, 10, 2))).toEqual([20, 30, 10])
    expect(columnIds(board)).toEqual([10, 20, 30]) // original untouched
    expect(columnMoveHint(moveColumn(board, 30, 0), 30)).toEqual({ before_id: 10 })
    expect(columnMoveHint(board, 30)).toEqual({ before_id: null })
  })
})

describe('columnMoveMutation', () => {
  it('sends the hint, and rolls back when the server fails', async () => {
    for (const status of [200, 500]) {
      const fetch = vi.fn(async () => new Response(status === 200 ? '{}' : null, { status }))
      vi.stubGlobal('fetch', fetch)
      const client = new QueryClient()
      client.setQueryData(['board', '7'], board)
      const after = moveColumn(board, 30, 0)
      await new MutationObserver(client, columnMoveMutation(client, '7')).mutate({ columnId: 30, before: board, after }).catch(() => {})
      expect(fetch).toHaveBeenCalledWith('/api/columns/30/move', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ before_id: 10 }) }))
      expect(columnIds(client.getQueryData<Board>(['board', '7'])!)).toEqual(status === 200 ? [30, 10, 20] : [10, 20, 30])
    }
  })
})
