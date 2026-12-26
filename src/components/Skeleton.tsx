import { Card } from './Card';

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

/** The outline of a post, as PostCard will draw it. */
export function PostSkeleton() {
  return (
    <Card>
      <div className="flex items-center gap-2 py-1">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-3 w-20 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-[clamp(300px,calc(100dvh-520px),400px)] rounded-xl" />
      <div className="flex gap-4 py-2">
        <Skeleton className="size-6 rounded-full" />
        <Skeleton className="size-6 rounded-full" />
        <Skeleton className="size-6 rounded-full" />
      </div>
      <Skeleton className="h-3.5 w-3/5 rounded-full" />
    </Card>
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
