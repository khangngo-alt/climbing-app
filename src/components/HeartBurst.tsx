import { Icon } from './Icon';

/** The heart that jumps out of a clip when you double-tap it. Taking a like back is a quieter, empty one. */
export function HeartBurst({ liked, onDone }: { liked: boolean; onDone: () => void }) {
  return (
    <span aria-hidden="true" data-burst={liked ? 'like' : 'unlike'} className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      <span
        onAnimationEnd={onDone}
        className={`drop-shadow-[0_6px_24px_rgb(0_0_0/0.55)] motion-reduce:animate-burst-still ${liked ? 'animate-burst text-danger' : 'animate-unburst text-white'}`}
      >
        <Icon name="like" size={liked ? 112 : 84} filled={liked} />
      </span>
    </span>
  );
}
