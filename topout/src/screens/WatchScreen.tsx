import { OverlayScreen } from '../components/Screen';
import { VideoClip } from '../components/VideoClip';
import { useNav } from '../lib/nav';
import type { VideoRef } from '../types';

export function WatchScreen({ video, title }: { video: VideoRef; title: string }) {
  const nav = useNav();
  return (
    <OverlayScreen title="Your attempt" onClose={nav.close}>
      <p className="text-[13px] text-muted">{title}</p>
      <VideoClip
        video={video}
        music={{ kind: 'none' }}
        active={nav.activeClip === 'watch'}
        onActivate={() => nav.setActiveClip('watch')}
        height={480}
      />
    </OverlayScreen>
  );
}
