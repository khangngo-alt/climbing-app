import type { ReactNode } from 'react';

import { CommentsSheet } from './components/CommentsSheet';
import { DialogProvider } from './components/Dialog';
import { DraftsSheet } from './components/DraftsSheet';
import { PhoneFrame } from './components/PhoneFrame';
import { TabBar } from './components/TabBar';
import { ToastProvider } from './components/Toast';
import { NavProvider, useNav, type SheetName } from './lib/nav';
import { StoreProvider, useStore } from './lib/store';
import { ClimbScreen } from './screens/ClimbScreen';
import { DetailsScreen } from './screens/DetailsScreen';
import { EditProfileScreen } from './screens/EditProfileScreen';
import { FriendsSheet, PeopleSheet } from './screens/feed/FriendSheets';
import { CreateGroupSheet, FindGroupsSheet, GroupSheet, JoinGroupSheet } from './screens/feed/GroupSheets';
import { FeedScreen } from './screens/FeedScreen';
import { HubScreen } from './screens/HubScreen';
import { Onboarding } from './screens/Onboarding';
import { RecorderScreen } from './screens/RecorderScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { WatchScreen } from './screens/WatchScreen';
import { WelcomeBack } from './screens/WelcomeBack';

const SHEETS: Record<SheetName, ReactNode> = {
  friends: <FriendsSheet />,
  people: <PeopleSheet />,
  createGroup: <CreateGroupSheet />,
  joinGroup: <JoinGroupSheet />,
  findGroups: <FindGroupsSheet />,
  drafts: <DraftsSheet />,
};

function Main() {
  const { tab, overlay } = useNav();
  const isSheet = overlay?.kind === 'sheet' || overlay?.kind === 'group' || overlay?.kind === 'comments';
  return (
    <>
      {/* invisible (not removed) under a full-screen overlay, so each tab keeps its scroll position */}
      <div className={`relative h-full ${overlay && !isSheet ? 'invisible' : ''}`}>
        <main className="h-full">
          {tab === 'feed' && <FeedScreen />}
          {tab === 'climb' && <ClimbScreen />}
          {tab === 'me' && <HubScreen />}
        </main>
        <TabBar />
      </div>
      {overlay?.kind === 'record' && <RecorderScreen problemId={overlay.problemId} />}
      {overlay?.kind === 'capture' && <RecorderScreen />}
      {overlay?.kind === 'details' && <DetailsScreen draft={overlay.draft} />}
      {overlay?.kind === 'settings' && <SettingsScreen />}
      {overlay?.kind === 'editProfile' && <EditProfileScreen />}
      {overlay?.kind === 'sheet' && SHEETS[overlay.name]}
      {overlay?.kind === 'group' && <GroupSheet groupId={overlay.groupId} />}
      {overlay?.kind === 'comments' && <CommentsSheet postId={overlay.postId} />}
      {overlay?.kind === 'watch' && <WatchScreen video={overlay.video} title={overlay.title} />}
    </>
  );
}

function Root() {
  const { state } = useStore();
  if (!state.profile) return <Onboarding />;
  if (state.signedOut) return <WelcomeBack profile={state.profile} />;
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
          <ToastProvider>
            <Root />
          </ToastProvider>
        </DialogProvider>
      </StoreProvider>
    </PhoneFrame>
  );
}
