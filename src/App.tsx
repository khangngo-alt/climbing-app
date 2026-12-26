import type { ReactNode } from 'react';

import { CommentsSheet } from './components/CommentsSheet';
import { DialogProvider } from './components/Dialog';
import { DraftsSheet } from './components/DraftsSheet';
import { PhoneFrame } from './components/PhoneFrame';
import { TabBar } from './components/TabBar';
import { ToastProvider } from './components/Toast';
import { NavProvider, useNav, type SheetName } from './lib/nav';
import { AccountProvider, useAccount } from './lib/account';
import { StoreProvider, useStore } from './lib/store';
import { AuthScreen } from './screens/AuthScreen';
import { ClimbScreen } from './screens/ClimbScreen';
import { ClimbView } from './screens/ClimbView';
import { CloudGate, Splash } from './screens/CloudGate';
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
  const { tab, overlay, under } = useNav();
  const climb = overlay?.kind === 'climb' ? overlay : under;
  const isSheet = overlay?.kind === 'sheet' || overlay?.kind === 'group' || overlay?.kind === 'comments';
  return (
    <>
      {/* invisible (not removed) under a full-screen overlay, so each tab keeps its scroll position */}
      <div className={`relative h-full ${overlay && (climb || !isSheet) ? 'invisible' : ''}`}>
        <main className="h-full">
          {tab === 'feed' && <FeedScreen />}
          {tab === 'climb' && <ClimbScreen />}
          {tab === 'me' && <HubScreen />}
        </main>
        <TabBar />
      </div>
      {/* stays put beneath its comments and the editor */}
      {climb && <ClimbView key={climb.id} id={climb.id} onTop={climb === overlay} hidden={overlay?.kind === 'details'} />}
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

/** Which data to open: an account's, the demo's, or none yet. */
function Root() {
  const { mode, uid } = useAccount();
  if (mode === 'loading') return <Splash />;
  if (mode === 'out') {
    return (
      <StoreProvider key="out" keep={false}>
        <AuthScreen />
      </StoreProvider>
    );
  }
  // the key starts over with the other person's data when the account changes
  return uid ? (
    <StoreProvider key={uid} uid={uid}>
      <CloudGate>
        <Opened />
      </CloudGate>
    </StoreProvider>
  ) : (
    <StoreProvider key="demo">
      <Opened />
    </StoreProvider>
  );
}

function Opened() {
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
      <DialogProvider>
        <ToastProvider>
          <AccountProvider>
            <Root />
          </AccountProvider>
        </ToastProvider>
      </DialogProvider>
    </PhoneFrame>
  );
}
