/** Barrinha animada exibida enquanto o primeiro dado ainda não chegou (no lugar de "—") */
export function Skeleton({ className = 'w-14' }: { className?: string }) {
  return <span aria-hidden className={`inline-block h-3 animate-pulse rounded bg-card-hover align-middle ${className}`} />;
}
