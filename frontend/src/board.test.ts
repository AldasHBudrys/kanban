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

describe('two quick moves', () => {
  // Two drags where the second is dropped before the first is saved. Each request waits until the test answers it.
  const start = async () => {
    const answers: ((status: number) => void)[] = []
    const fetch = vi.fn((_url: string) => new Promise<Response>((resolve) => {
      answers.push((status) => resolve(new Response(status === 200 ? '{}' : null, { status })))
    }))
    vi.stubGlobal('fetch', fetch)
    const client = new QueryClient()
    client.setQueryData(['board', '7'], board)
    const reload = vi.spyOn(client, 'invalidateQueries')
    const afterCard = moveCard(board, 1, 20, 0)
    const afterBoth = moveColumn(afterCard, 30, 0)
    const first = new MutationObserver(client, cardMoveMutation(client, '7')).mutate({ cardId: 1, before: board, after: afterCard }).catch(() => {})
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    const second = new MutationObserver(client, columnMoveMutation(client, '7')).mutate({ columnId: 30, before: afterCard, after: afterBoth }).catch(() => {})
    const cached = () => client.getQueryData<Board>(['board', '7'])!
    await vi.waitFor(() => expect(cached()).toEqual(afterBoth)) // shown right away, though not sent yet
    return { answers, fetch, reload, afterCard, afterBoth, first, second, cached }
  }

  it.each([200, 500])('first answers %i: the second stays on screen, is sent after it, and only then the board reloads', async (status) => {
    const { answers, fetch, reload, afterBoth, first, second, cached } = await start()
    expect(fetch).toHaveBeenCalledTimes(1)
    answers[0](status)
    await first
    expect(cached()).toEqual(afterBoth)
    expect(reload).not.toHaveBeenCalled()

    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    expect(fetch.mock.calls[1][0]).toBe('/api/columns/30/move')
    answers[1](200)
    await second
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('second fails: only the second is rolled back', async () => {
    const { answers, fetch, reload, afterCard, first, second, cached } = await start()
    answers[0](200)
    await first
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    answers[1](500)
    await second
    expect(cached()).toEqual(afterCard)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
