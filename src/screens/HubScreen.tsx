// Your profile: who you are and your three headline numbers, then your climbing
// log, your gym, or your posts and settings.
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { PillTabs } from '../components/SegmentedTabs';
import { useGymName } from '../hooks/useGymName';
import { computeStats, gradeLabel } from '../lib/logic';
import { useNav, type HubSection } from '../lib/nav';
import { useStore } from '../lib/store';
import { GymSection } from './hub/GymSection';
import { LogSection } from './hub/LogSection';
import { MeSection } from './hub/MeSection';

const SECTIONS: { id: HubSection; label: string }[] = [
  { id: 'log', label: 'Log' },
  { id: 'gym', label: 'Gym' },
  { id: 'me', label: 'Me' },
];

export function HubScreen() {
  const gymName = useGymName();
  const { state } = useStore();
  const { hubSection, open, openHub } = useNav();
  const profile = state.profile!;
  const stats = computeStats(state.sessions);

  return (
    <div className="flex h-full flex-col pt-safe">
      <h1 className="truncate px-4 pb-2 text-center text-[17px] font-bold">@{profile.username}</h1>
      <div className="min-h-0 flex-1 overflow-y-auto pb-nav">
        <header className="flex flex-col items-center gap-3 px-4 pt-2 pb-4 text-center">
          <Avatar name={profile.name} size={88} />
          <div className="max-w-full">
            <p className="truncate text-[22px] leading-tight font-extrabold">{profile.name}</p>
            <p className="text-[13px] text-muted">{gymName(profile.gymId)}</p>
          </div>
          {profile.bio && <p className="max-w-80 text-[15px] leading-snug break-words whitespace-pre-line">{profile.bio}</p>}
          <div className="flex w-full gap-2">
            <Button className="flex-1" onClick={() => open({ kind: 'editProfile' })}>
              Edit Profile
            </Button>
            <Button kind="primary" className="flex-1" onClick={() => open({ kind: 'sheet', name: 'friends' })}>
              Add Friends
            </Button>
          </div>
          <div className="grid w-full grid-cols-3">
            <Stat label="Friends" value={String(state.friendIds.length)} />
            <Stat label="Sessions" value={String(stats.sessions)} />
            <Stat label="Highest V-Level" value={stats.hardest === null ? '–' : gradeLabel(stats.hardest)} />
          </div>
        </header>

        {/* stays in reach while the rest scrolls */}
        <div className="sticky top-0 z-10 bg-canvas pt-1 pb-3">
          <PillTabs label="Your pages" tabs={SECTIONS} selected={hubSection} onSelect={openHub} />
        </div>
        <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${hubSection}`} className="flex flex-col gap-3.5 px-4 pt-1">
          {hubSection === 'log' && <LogSection />}
          {hubSection === 'gym' && <GymSection />}
          {hubSection === 'me' && <MeSection />}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div role="group" aria-label={`${label}: ${value}`}>
      <p className="text-[22px] leading-tight font-extrabold tabular-nums">{value}</p>
      <p className="text-[13px] text-muted">{label}</p>
    </div>
  );
}
