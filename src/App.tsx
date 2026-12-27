import type { ReactNode } from 'react';

import { CommentsSheet } from './components/CommentsSheet';
import { DialogProvider } from './components/Dialog';
import { DraftsSheet } from './components/DraftsSheet';
import { PhoneFrame } from './components/PhoneFrame';
import { TabBar } from './components/TabBar';
import { ToastProvider } from './components/Toast';
import { NavProvider, useNav, type Overlay, type SheetName } from './lib/nav';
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
import { ChatScreen } from './screens/messages/ChatScreen';
import { MessagesScreen, NewChatSheet } from './screens/messages/MessagesScreen';
import { SendClimbSheet } from './screens/messages/SendClimbSheet';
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
  newChat: <NewChatSheet />,
};

/** Overlays that leave what's behind them in view. */
const isSheet = ({ kind }: Overlay) => ['sheet', 'group', 'comments', 'sendClimb'].includes(kind);

function overlayFor(overlay: Overlay, onTop: boolean): ReactNode {
  switch (overlay.kind) {
    case 'record':
      return <RecorderScreen problemId={overlay.problemId} />;
    case 'capture':
      return <RecorderScreen />;
    case 'details':
      return <DetailsScreen draft={overlay.draft} />;
    case 'settings':
      return <SettingsScreen />;
    case 'editProfile':
      return <EditProfileScreen />;
    case 'sheet':
      return SHEETS[overlay.name];
    case 'group':
      return <GroupSheet groupId={overlay.groupId} />;
    case 'comments':
      return <CommentsSheet postId={overlay.postId} />;
    case 'watch':
      return <WatchScreen video={overlay.video} title={overlay.title} />;
    case 'climb':
      return <ClimbView id={overlay.id} single={overlay.single} onTop={onTop} />;
    case 'messages':
      return <MessagesScreen />;
    case 'chat':
      return <ChatScreen withId={overlay.withId} />;
    case 'sendClimb':
      return <SendClimbSheet postId={overlay.postId} />;
  }
}

function Main() {
  const { tab, stack } = useNav();
  return (
    <>
      {/* invisible (not removed) under a full-screen overlay, so each tab keeps its scroll position */}
      <div className={`relative h-full ${stack.every(isSheet) ? '' : 'invisible'}`}>
        <main className="h-full">
          {tab === 'feed' && <FeedScreen />}
          {tab === 'climb' && <ClimbScreen />}
          {tab === 'me' && <HubScreen />}
        </main>
        <TabBar />
      </div>
      {/* everything underneath stays put, to come back to */}
      {stack.map((overlay, i) => (
        <div
          key={`${i} ${overlay.kind} ${overlay.kind === 'chat' ? overlay.withId : ''}`}
          inert={i < stack.length - 1}
          className={`absolute inset-0 z-30 ${stack.slice(i + 1).every(isSheet) ? '' : 'invisible'}`}
        >
          {overlayFor(overlay, i === stack.length - 1)}
        </div>
      ))}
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
