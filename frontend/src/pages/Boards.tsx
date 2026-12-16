import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import AddForm from '../components/AddForm'
import Skeleton from '../components/Skeleton'
import { api, refusal, type Board } from '../api'

/** /boards: my boards as tiles + a "new board" form that opens the new board straight away. */
export default function Boards() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const boards = useQuery({ queryKey: ['boards'], queryFn: () => api<Board[]>('boards') })
  const create = useMutation({
    mutationFn: (name: string) => api<Board>('boards', { method: 'POST', body: { name } }),
    onSuccess: (board) => {
      queryClient.invalidateQueries({ queryKey: ['boards'] })
      navigate(`/boards/${board.id}`)
    },
  })

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <title>Boards | Kanban</title>
      <h1 className="text-2xl font-bold">Your boards</h1>

      <div className="mt-4 max-w-sm">
        <AddForm label="New board name" placeholder="New board name" maxLength={100} disabled={create.isPending}
          onAdd={(name) => create.mutateAsync(name).then(() => true, () => false)} />
        {create.isError && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{refusal(create.error) ?? "Couldn't create the board. Try again."}</p>}
      </div>

      {boards.isPending && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <p role="status" className="sr-only">Loading…</p>
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      )}
      {boards.isError && <p role="alert" className="mt-6 font-semibold text-red-700">Couldn't load your boards. Refresh to try again.</p>}
      {boards.data?.length === 0 && <p className="mt-6 text-slate-600">No boards yet. Create your first one above.</p>}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {boards.data?.map((b) => (
          <li key={b.id}>
            <Link to={`/boards/${b.id}`}
              className="block h-full rounded-lg bg-white p-4 font-semibold shadow-sm [overflow-wrap:anywhere] hover:shadow-md">
              {b.name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
