export function SkeletonCard() {
  return (
    <article
      className="overflow-hidden rounded-2xl bg-white shadow-sm animate-pulse"
      aria-hidden="true"
    >
      <div className="h-40 bg-gray-200" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-3/4 rounded bg-gray-200" />
        <div className="h-4 w-1/2 rounded bg-gray-200" />
        <div className="h-4 w-2/3 rounded bg-gray-200" />
      </div>
    </article>
  );
}

export function SkeletonList({ count = 4 }: { count?: number }) {
  const itemCount = Math.min(5, Math.max(3, count));

  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: itemCount }, (_, index) => (
        <div
          key={index}
          className="flex animate-pulse items-center gap-3 rounded-2xl bg-white p-4 shadow-sm"
        >
          <div className="h-12 w-12 shrink-0 rounded-xl bg-gray-200" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-3/4 rounded bg-gray-200" />
            <div className="h-3 w-1/2 rounded bg-gray-200" />
          </div>
          <div className="h-5 w-14 rounded bg-gray-200" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonProfile() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse px-4 pb-8" aria-hidden="true">
      <div className="h-[212px] rounded-b-[32px] bg-gray-200" />
      <section className="relative z-10 -mt-[102px] text-center">
        <div className="mx-auto h-28 w-28 rounded-full border-[5px] border-white bg-gray-200" />
        <div className="mx-auto mt-5 h-7 w-48 rounded bg-gray-200" />
        <div className="mx-auto mt-2 h-4 w-56 rounded bg-gray-200" />
      </section>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-20 rounded-2xl bg-gray-200" />
        ))}
      </div>
      <div className="mt-5 h-48 rounded-2xl bg-gray-200" />
      <div className="mt-5 h-36 rounded-2xl bg-gray-200" />
    </div>
  );
}
