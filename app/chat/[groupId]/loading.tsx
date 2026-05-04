export default function Loading() {
  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center gap-3 border-b border-border p-4">
        <div className="h-6 w-6 animate-pulse rounded bg-muted" />
        <div className="h-5 w-40 animate-pulse rounded bg-muted" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`flex gap-3 ${i % 2 === 0 ? "flex-row-reverse" : ""}`}>
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-muted" />
            <div className="max-w-[70%] space-y-2">
              <div className="h-4 w-20 animate-pulse rounded bg-muted" />
              <div className="h-16 w-48 animate-pulse rounded-lg bg-muted" />
            </div>
          </div>
        ))}
      </div>
      <div className="border-t border-border p-4">
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
      </div>
    </div>
  );
}
