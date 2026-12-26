import { HOLD_COLORS } from '../data/holds';
import { LOOPS } from '../data/media';
import { climberName, gymName } from '../data/seed';
import { useNow } from '../hooks/useNow';
import { gradeLabel, ME, plural, timeAgo } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { Card } from './Card';
import { useDialog } from './Dialog';
import { Icon } from './Icon';
import { SongCredit } from './SongCredit';
import { VideoClip } from './VideoClip';

/** `autoplay`: this card is in the feed, where clips play by themselves as you scroll. */
export function PostCard({ post, autoplay = false }: { post: Post; autoplay?: boolean }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const now = useNow();
  const mine = post.authorId === ME;
  const author = mine ? (state.profile?.name ?? 'You') : climberName(post.authorId);
  const tagged = (post.taggedIds ?? []).filter((id) => !state.blockedIds.includes(id));
  const bumped = post.bumps.includes(ME);
  const comments = post.comments.filter((c) => !state.blockedIds.includes(c.authorId)).length;
  const result = post.sent
    ? post.attempts === 1 ? 'Flash' : `Sent in ${post.attempts} tries`
    : `Projecting · ${plural(post.attempts, 'try', 'tries')}`;
  const { music } = post;
  // clips with music that plays show it in a badge on the video instead
  const musicLine =
    music.kind === 'tag'
      ? music.title
      : post.video || music.kind === 'none'
        ? null
        : music.kind === 'loop' ? LOOPS[music.id].title : `${music.title} · ${music.artist}`;

  const edit = () => {
    const { grade, color, attempts, sent, styles, caption, taggedIds, audience, gymId, video } = post;
    nav.open({
      kind: 'details',
      draft: {
        ...{ grade, color, attempts, sent, styles, caption, taggedIds, audience, gymId, music },
        clip: video && { kind: 'ref', video },
        postId: post.id,
        logged: true,
      },
    });
  };

  const openMenu = () =>
    dialog({
      title: mine ? 'Your post' : `${author}'s post`,
      choices: mine
        ? [
            { label: 'Edit post', kind: 'primary', onClick: edit },
            { label: 'Delete post', kind: 'danger', onClick: () => dispatch({ type: 'deletePost', postId: post.id }) },
            { label: 'Cancel' },
          ]
        : [
            {
              label: 'Report post',
              kind: 'danger',
              onClick: () => {
                dispatch({ type: 'report', postId: post.id });
                dialog({
                  title: 'Post hidden',
                  message: 'In this prototype the report stays on your phone. With a server it goes to a moderator.',
                  choices: [{ label: 'OK' }],
                });
              },
            },
            { label: `Block ${author}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: post.authorId }) },
            { label: 'Cancel' },
          ],
    });

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Avatar name={author} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold">{author}</p>
          <p className="text-[13px] text-muted">
            {gymName(post.gymId)} · {timeAgo(post.createdAt, now)}
            {post.audience === 'me' && ' · Only you'}
          </p>
        </div>
        <IconButton icon="more" label={`Options for ${author}'s post`} onClick={openMenu} className="text-muted" />
      </div>

      {post.video && (
        <VideoClip
          video={post.video}
          music={post.music}
          active={nav.activeClip === post.id}
          onActivate={() => nav.setActiveClip(post.id)}
          quiet={autoplay}
          watchId={autoplay ? post.id : undefined}
        />
      )}

      <div className="flex items-center gap-2">
        {post.color && <span className="size-3.5 rounded-full" style={{ background: HOLD_COLORS[post.color] }} />}
        <span className="text-[17px] font-bold">{gradeLabel(post.grade)}</span>
        <span className={`text-[13px] ${post.sent ? 'text-send' : 'text-muted'}`}>{result}</span>
      </div>
      {post.caption && <p className="text-[15px] leading-snug break-words">{post.caption}</p>}
      {post.styles && post.styles.length > 0 && <p className="text-[13px] text-muted">{post.styles.join(' · ')}</p>}
      {tagged.length > 0 && <p className="text-[13px] text-muted">With {tagged.map(climberName).join(', ')}</p>}
      {musicLine && (
        <p className="flex items-center gap-2 text-[13px] text-muted">
          <Icon name="music" size={16} />
          {musicLine}
        </p>
      )}
      {music.kind === 'song' && <SongCredit storeUrl={music.storeUrl} />}

      <div className="flex gap-5">
        <button
          type="button"
          aria-label={`Fist bump, ${post.bumps.length}`}
          aria-pressed={bumped}
          onClick={() => dispatch({ type: 'toggleBump', postId: post.id })}
          className={`flex min-h-11 items-center gap-1.5 text-[15px] ${bumped ? 'text-accent' : 'text-muted'}`}
        >
          <Icon name="bump" filled={bumped} />
          {post.bumps.length}
        </button>
        <button
          type="button"
          aria-label={`Comments, ${comments}`}
          onClick={() => nav.open({ kind: 'comments', postId: post.id })}
          className="flex min-h-11 items-center gap-1.5 text-[15px] text-muted"
        >
          <Icon name="comment" />
          {comments}
        </button>
      </div>
    </Card>
  );
}
