/** A shape with light sweeping over it, where something is still loading. */
export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-skeleton
      className={`block animate-shimmer bg-raised bg-linear-100 from-transparent from-35% via-white/8 via-50% to-transparent to-65% bg-size-[200%_100%] motion-reduce:animate-none ${className}`}
    />
  );
}

/** The outline of a post, as PostCard will draw it: edge to edge. */
function PostSkeleton() {
  return (
    <div className="-mx-4 mb-3.5">
      <div className="relative">
        <Skeleton className="h-[clamp(340px,calc(100dvh-390px),600px)] rounded-3xl" />
        <span className="absolute top-3 left-4 size-10 rounded-full bg-white/8" />
        <span className="absolute top-4 left-17 h-3.5 w-28 rounded-full bg-white/8" />
        <span className="absolute top-9.5 left-17 h-3 w-40 rounded-full bg-white/8" />
        <span className="absolute bottom-4 left-4 h-14 w-24 rounded-xl bg-white/8" />
      </div>
      <div className="flex flex-col gap-3 px-4 pt-4">
        <div className="flex gap-5">
          <Skeleton className="size-6 rounded-full" />
          <Skeleton className="size-6 rounded-full" />
          <Skeleton className="ml-auto size-6 rounded-full" />
        </div>
        <Skeleton className="h-3.5 w-3/5 rounded-full" />
      </div>
    </div>
  );
}

/** The feed before anything has arrived. */
export function FeedSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading climbs…
      </p>
      <PostSkeleton />
      <PostSkeleton />
    </>
  );
}
