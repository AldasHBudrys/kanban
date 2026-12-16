import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

/** Explains a long wait on any page: the free server sleeps when unused and needs up to a minute to start. */
export default function WakingUp() {
  const busy = useIsFetching() + useIsMutating() > 0 // any request, loading or saving
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => { clearTimeout(timer); setSlow(false) }
  }, [busy])

  // The role="status" box is always there, so screen readers notice when text appears in it.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-10 mx-auto max-w-md">
      {slow && (
        <p className="rounded-md bg-slate-800 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          The server is waking up. This can take up to a minute.
        </p>
      )}
    </div>
  )
}
