import { Alert, Platform, type AlertButton } from 'react-native';

export interface Asked {
  title: string;
  message?: string;
  buttons: AlertButton[];
}

type Listener = (a: Asked) => void;
let listener: Listener | null = null;

/** AskFirstHost (components/ask-first-host) listens here in the browser. */
export const onAsk = (l: Listener) => {
  listener = l;
  return () => {
    if (listener === l) listener = null;
  };
};

/**
 * Alert.alert that also works in the browser, where React Native's does nothing at
 * all: "Remove", "Leave" and "Block" would simply never happen there.
 */
export function askFirst(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS === 'web') listener?.({ title, message, buttons: buttons ?? [{ text: 'OK' }] });
  else if (buttons) Alert.alert(title, message, buttons);
  else Alert.alert(title, message);
}
