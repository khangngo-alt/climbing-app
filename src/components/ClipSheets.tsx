// Panels opened from the edit screen: trim the clip, choose its cover, tag people.
import { useRef, useState } from 'react';

import { useClimbers } from '../hooks/useClimbers';
import { clock } from '../lib/logic';
import { useStore } from '../lib/store';
import type { Trim } from '../types';
import { Button } from './Button';
import { ClimberRow } from './ClimberRow';
import { ClipPlayer } from './ClipPlayer';
import { Sheet } from './Sheet';
import { TrimBar } from './TrimBar';

export function TrimSheet({ src, seconds, trim, onDone, onClose }: { src: string; seconds: number; trim: Trim; onDone: (trim: Trim) => void; onClose: () => void }) {
  const [next, setNext] = useState(trim);
  return (
    <Sheet
      title="Edit clip"
      onClose={onClose}
      footer={
        <Button kind="primary" onClick={() => onDone(next)}>
          Done
        </Button>
      }
    >
      <div className="h-72 shrink-0 overflow-hidden rounded-2xl bg-black">
        <ClipPlayer src={src} trim={next} music={{ kind: 'none' }} whole />
      </div>
      <TrimBar src={src} seconds={seconds} trim={next} onChange={setNext} />
    </Sheet>
  );
}

export function CoverSheet({ src, range, coverSec, onDone, onClose }: { src: string; range: Trim; coverSec: number; onDone: (coverSec: number) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(coverSec);
  return (
    <Sheet
      title="Choose a cover"
      onClose={onClose}
      footer={
        <Button kind="primary" onClick={() => onDone(at)}>
          Use this cover
        </Button>
      }
    >
      <video
        ref={video}
        src={src}
        muted
        playsInline
        preload="auto"
        onLoadedMetadata={(e) => (e.currentTarget.currentTime = at)}
        className="h-72 shrink-0 rounded-2xl bg-black object-contain"
      />
      <input
        type="range"
        aria-label="Cover moment"
        aria-valuetext={clock(at)}
        min={range.startSec}
        max={range.endSec}
        step={0.1}
        value={at}
        onChange={(e) => {
          const next = Number(e.target.value);
          setAt(next);
          if (video.current) video.current.currentTime = next;
        }}
        className="h-11 w-full shrink-0 accent-accent"
      />
    </Sheet>
  );
}

export function TagSheet({ tagged, onChange, onClose }: { tagged: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const { state } = useStore();
  const { climbers } = useClimbers();
  // friends, plus anyone already tagged who no longer is one
  const people = climbers.filter((c) => (state.friendIds.includes(c.id) || tagged.includes(c.id)) && !state.blockedIds.includes(c.id));
  return (
    <Sheet
      title="Tag people"
      onClose={onClose}
      footer={
        <Button kind="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {people.length === 0 && <p className="text-[15px] text-muted">Add friends from your profile to tag them here.</p>}
      {people.map((c) => {
        const on = tagged.includes(c.id);
        return (
          <ClimberRow key={c.id} name={c.name} photo={c.photo} detail={`@${c.username}`}>
            <Button
              kind={on ? 'secondary' : 'primary'}
              aria-label={`${on ? 'Untag' : 'Tag'} ${c.name}`}
              onClick={() => onChange(on ? tagged.filter((id) => id !== c.id) : [...tagged, c.id])}
            >
              {on ? 'Tagged' : 'Tag'}
            </Button>
          </ClimberRow>
        );
      })}
    </Sheet>
  );
}
