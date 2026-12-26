import { useDialog } from '../components/Dialog';
import { shareText } from '../lib/share';

/** Share some text, telling the person when it was copied instead. */
export function useShare() {
  const dialog = useDialog();
  return async (text: string) => {
    const result = await shareText(text);
    if (result === 'copied') dialog({ title: 'Copied', message: 'Paste it into a message to send it.', choices: [{ label: 'OK' }] });
    if (result === 'failed') dialog({ title: "Couldn't share", message: text, choices: [{ label: 'OK' }] });
  };
}
