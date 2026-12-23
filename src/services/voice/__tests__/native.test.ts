/** Phones on 1.3.0 get the same updates but have no speech module: importing it there would crash Ask. */
let mockModule: object | null = null;
const mockLoaded = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => (name === 'ExpoSpeech' ? mockModule : null) }));
jest.mock('expo-speech', () => {
  mockLoaded();
  return {};
});
jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: { isRecognitionAvailable: () => true } }));

import { voiceAvailable } from '../native';

it('is off, and never loads speech, on a phone without it', () => {
  mockModule = null;
  expect(voiceAvailable()).toBe(false);
  expect(mockLoaded).not.toHaveBeenCalled();
});

it('is on when the phone has it', () => {
  mockModule = {};
  expect(voiceAvailable()).toBe(true);
});
