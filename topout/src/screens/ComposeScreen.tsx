import { useState } from 'react';

import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { OverlayScreen } from '../components/Screen';
import { VideoClip } from '../components/VideoClip';
import { LOOPS } from '../data/media';
import { gymName } from '../data/seed';
import { gradeLabel, isObjectionable, makeId, ME, plural } from '../lib/logic';
import { useNav, type Draft } from '../lib/nav';
import { useStore } from '../lib/store';
import type { LoopId, Music } from '../types';

export function ComposeScreen({ draft }: { draft: Draft }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const [caption, setCaption] = useState('');
  const [choice, setChoice] = useState<'none' | 'tag' | LoopId>('none');
  const [song, setSong] = useState('');

  const music: Music =
    choice === 'none'
      ? { kind: 'none' }
      : choice === 'tag'
        ? song.trim() ? { kind: 'tag', title: song.trim() } : { kind: 'none' }
        : { kind: 'loop', id: choice };

  const post = () => {
    if (isObjectionable(caption) || isObjectionable(song)) {
      return dialog({
        title: 'Check your wording',
        message: "That doesn't fit the community rules.",
        choices: [{ label: 'Edit' }],
      });
    }
    dispatch({
      type: 'addPost',
      post: {
        id: makeId(),
        authorId: ME,
        createdAt: Date.now(),
        gymId: draft.gymId,
        grade: draft.grade,
        color: draft.color,
        attempts: draft.attempts,
        sent: draft.sent,
        video: draft.video,
        caption: caption.trim(),
        music,
        bumps: [],
        comments: [],
      },
    });
    // make sure the new post is visible even if you climbed away from home
    nav.setFeedScope(draft.gymId === state.profile?.gymId ? 'gym' : 'all');
    nav.goTo('feed');
  };

  return (
    <OverlayScreen
      title="Share"
      onClose={nav.close}
      footer={
        <Button kind="primary" onClick={post}>
          Post to {gymName(draft.gymId)}
        </Button>
      }
    >
      {draft.video ? (
        <VideoClip
          key={choice}
          video={draft.video}
          music={music}
          active={nav.activeClip === 'compose'}
          onActivate={() => nav.setActiveClip('compose')}
          height={300}
        />
      ) : (
        <p className="text-[13px] text-muted">No clip for this one. It’ll post as text.</p>
      )}
      <p className="text-[17px] font-bold">
        {gradeLabel(draft.grade)} {draft.color} · {draft.sent ? 'sent' : 'projecting'},{' '}
        {plural(draft.attempts, 'try', 'tries')}
      </p>

      <textarea
        className="min-h-20 shrink-0 resize-none rounded-lg bg-raised p-3 text-base"
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder="Add a caption"
        maxLength={140}
        aria-label="Caption"
      />
      <p className="text-[13px] text-muted">{caption.length}/140</p>

      <h2 className="text-[17px] font-bold">Music</h2>
      <div className="flex flex-wrap gap-2">
        <Chip label="None" selected={choice === 'none'} onClick={() => setChoice('none')} />
        {(Object.keys(LOOPS) as LoopId[]).map((id) => (
          <Chip key={id} label={`${LOOPS[id].title} (${LOOPS[id].mood})`} selected={choice === id} onClick={() => setChoice(id)} />
        ))}
        <Chip label="Name a song" selected={choice === 'tag'} onClick={() => setChoice('tag')} />
      </div>
      {choice === 'tag' && (
        <>
          <input
            className="min-h-11 shrink-0 rounded-lg bg-raised px-3 text-base"
            value={song}
            onChange={(e) => setSong(e.target.value)}
            placeholder="Song and artist"
            maxLength={60}
            aria-label="Song name"
          />
          <p className="text-[13px] text-muted">Shows the song’s name only. Playing commercial music needs a license.</p>
        </>
      )}
    </OverlayScreen>
  );
}
