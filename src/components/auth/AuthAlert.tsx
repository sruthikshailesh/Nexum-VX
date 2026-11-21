export function AuthAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-evidence-conflicting bg-surface-2 px-3 py-2 text-sm text-evidence-conflicting"
    >
      {message}
    </div>
  )
}
