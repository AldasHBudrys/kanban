/** A grey pulsing box shown where content will appear. Screen readers skip it; say "Loading…" next to it. */
export default function Skeleton({ className }: { className: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none ${className}`} />
}
