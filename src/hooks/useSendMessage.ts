import { useDialog } from '../components/Dialog';
import { isObjectionable, makeId } from '../lib/logic';
import { useStore } from '../lib/store';

/** Sends a message, a climb, or both. False: there was nothing to send, or the wording isn't OK. */
export function useSendMessage(): (withId: string, text: string, climbId?: string) => boolean {
  const { dispatch } = useStore();
  const dialog = useDialog();
  return (withId, text, climbId) => {
    const words = text.trim();
    if (!words && !climbId) return false;
    if (isObjectionable(words)) {
      dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
      return false;
    }
    dispatch({
      type: 'sendMessage',
      message: { id: makeId(), withId, mine: true, text: words, ...(climbId && { hasClimb: true as const, climbId }), at: Date.now() },
    });
    return true;
  };
}
