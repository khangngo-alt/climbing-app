import { DialogProvider } from './components/Dialog';
import { PhoneFrame } from './components/PhoneFrame';
import { TabBar } from './components/TabBar';
import { NavProvider, useNav } from './lib/nav';
import { StoreProvider, useStore } from './lib/store';
import { ClimbScreen } from './screens/ClimbScreen';
import { CommentsScreen } from './screens/CommentsScreen';
import { DetailsScreen } from './screens/DetailsScreen';
import { FeedScreen } from './screens/FeedScreen';
import { HubScreen } from './screens/HubScreen';
import { Onboarding } from './screens/Onboarding';
import { RecorderScreen } from './screens/RecorderScreen';
import { WatchScreen } from './screens/WatchScreen';

function Main() {
  const { tab, overlay } = useNav();
  return (
    <>
      {/* invisible (not removed) under an overlay, so each tab keeps its scroll position */}
      <div className={`flex h-full flex-col ${overlay ? 'invisible' : ''}`}>
        <main className="min-h-0 flex-1">
          {tab === 'feed' && <FeedScreen />}
          {tab === 'climb' && <ClimbScreen />}
          {tab === 'me' && <HubScreen />}
        </main>
        <TabBar />
      </div>
      {overlay?.kind === 'record' && <RecorderScreen problemId={overlay.problemId} />}
      {overlay?.kind === 'capture' && <RecorderScreen />}
      {overlay?.kind === 'details' && <DetailsScreen draft={overlay.draft} />}
      {overlay?.kind === 'comments' && <CommentsScreen postId={overlay.postId} />}
      {overlay?.kind === 'watch' && <WatchScreen video={overlay.video} title={overlay.title} />}
    </>
  );
}

function Root() {
  const { state } = useStore();
  if (!state.profile) return <Onboarding />;
  // reopening the app mid-session drops you straight back into it
  return (
    <NavProvider initialTab={state.activeSessionId ? 'climb' : 'feed'}>
      <Main />
    </NavProvider>
  );
}

export function App() {
  return (
    <PhoneFrame>
      <StoreProvider>
        <DialogProvider>
          <Root />
        </DialogProvider>
      </StoreProvider>
    </PhoneFrame>
  );
}
