// Everything about you in one place: a short summary on top, then your climbing
// log, your gym, or your posts and settings.
import { Avatar } from '../components/Avatar';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { gymName } from '../data/seed';
import { computeStats, gradeLabel, plural } from '../lib/logic';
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
  const { state } = useStore();
  const { hubSection, openHub } = useNav();
  const profile = state.profile!;
  const stats = computeStats(state.sessions);
  const summary = [plural(stats.sessions, 'session'), plural(stats.sends, 'send')];
  if (stats.hardest !== null) summary.push(`hardest ${gradeLabel(stats.hardest)}`);

  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
      <header className="flex items-center gap-3 px-4 pt-3 pb-3.5">
        <Avatar name={profile.name} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] leading-tight font-extrabold">{profile.name}</h1>
          <p className="truncate text-[13px] text-muted">{gymName(profile.gymId)}</p>
          <p className="truncate text-[13px] tabular-nums">{summary.join(' · ')}</p>
        </div>
      </header>

      <SegmentedTabs label="Your pages" tabs={SECTIONS} selected={hubSection} onSelect={openHub}>
        {hubSection === 'log' && <LogSection />}
        {hubSection === 'gym' && <GymSection />}
        {hubSection === 'me' && <MeSection />}
      </SegmentedTabs>
    </div>
  );
}
