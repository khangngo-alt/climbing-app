// Your profile: who you are and your three headline numbers, then your climbing
// log, your gym, or your posts. Settings open from the menu icon.
import { Avatar } from '../components/Avatar';
import { Button, IconButton } from '../components/Button';
import { Icon } from '../components/Icon';
import { PillTabs } from '../components/SegmentedTabs';
import { useGymName } from '../hooks/useGymName';
import { useNow } from '../hooks/useNow';
import { computeStats, gradeLabel, plural, weekStreak } from '../lib/logic';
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
  const streak = weekStreak(state.sessions, useNow());

  return (
    <div className="flex h-full flex-col pt-safe">
      <header className="grid min-h-11 grid-cols-[2.75rem_1fr_2.75rem] items-center px-2">
        <h1 className="col-start-2 truncate text-center text-[22px] font-bold">@{profile.username}</h1>
        <IconButton icon="menu" label="Settings" onClick={() => open({ kind: 'settings' })} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto pb-nav">
        <section aria-label="Profile" className="flex flex-col gap-3 px-4 pt-2 pb-4">
          <div className="flex items-center gap-4">
            <Avatar name={profile.name} photo={profile.photo} size={80} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <p className="truncate text-[17px] font-semibold">{profile.name}</p>
                <button
                  type="button"
                  aria-label={`${plural(streak, 'week')} in a row. Open your log`}
                  onClick={() => openHub('log')}
                  className="-my-2 flex min-h-11 shrink-0 items-center active:opacity-70"
                >
                  <span className="flex h-7 items-center gap-1 rounded-full border border-line bg-raised/60 pr-1.5 pl-2 text-[13px] font-bold tabular-nums">
                    <Icon name="flame" size={14} filled className={streak > 0 ? 'text-accent' : 'text-muted'} />
                    {streak}
                    <Icon name="next" size={12} className="text-muted" />
                  </span>
                </button>
              </div>
              <div className="flex justify-between text-center">
                <Stat label="Friends" value={String(state.friendIds.length)} />
                <Stat label="Sessions" value={String(stats.sessions)} />
                <Stat label="Highest V-Level" value={stats.hardest === null ? '–' : gradeLabel(stats.hardest)} />
              </div>
            </div>
          </div>
          <div>
            {profile.bio && <p className="text-[15px] leading-snug break-words whitespace-pre-line">{profile.bio}</p>}
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
              <Icon name="pin" size={13} />
              {gymName(profile.gymId)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => open({ kind: 'editProfile' })}>
              Edit Profile
            </Button>
            <Button kind="primary" className="flex-1" onClick={() => open({ kind: 'sheet', name: 'friends' })}>
              Add Friends
            </Button>
          </div>
        </section>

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
      <p className="text-[18px] leading-tight font-bold tabular-nums">{value}</p>
      <p className="text-[13px] whitespace-nowrap text-muted max-[360px]:text-[11px]">{label}</p>
    </div>
  );
}
