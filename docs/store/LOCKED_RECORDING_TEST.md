# Two-hour locked-phone recording test

**Status: not run yet.** Only real phones can answer this; the automated tests can't. Do it before the 1.4.0 build goes to everyone, and before you submit the [Play declaration](PLAY_FOREGROUND_SERVICE.md).

Allow about 2.5 hours. Run the phones side by side.

## What you need

- **A 1.4.0 build.** An over-the-air update can't add this: 1.3.1 and older record only with Zuri open.
  - Android: `npx eas-cli build --profile preview --platform android`
  - iPhone: `npx eas-cli build --profile preview --platform ios` (the phone must be registered), or TestFlight
- **Three phones**

  | | Phone | Why |
  |---|---|---|
  | A | A cheap Android with 2-3 GB of memory (Tecno, Infinix or itel) | These close background apps the hardest, and many students have one |
  | B | A recent Android on version 14 or later (Samsung, Pixel) | Has Google's newest rules for microphone use |
  | C | An iPhone | A different system with its own rules |

- **Something that talks for two hours:** a lecture on a laptop, about 2 metres away. Turn off autoplay ads if you can.
- A second phone to make a call from, and a clock.

## Before you start, on each phone

1. Charge to at least 80%, then unplug it. Have 500 MB free.
2. Keep the phone's battery settings as they came. Students won't change them, so don't either.
3. In Zuri, open a class to record and choose **Lock my phone** (also in Settings → Recording). Leave "Keep audio on my phone" on.
4. Allow the microphone, and notifications if asked.
5. Write down the phone, its system version, the battery % and the time.

## The two hours

| Time | Do this | You should see |
|---|---|---|
| 0:00 | Open a class, tap **Record**. Say aloud "start, zero minutes" | "You can lock your phone" Android: a "Recording audio" notification. iPhone: an orange dot |
| 0:01 | Lock the phone and put it face-up on the desk | |
| 0:30 | Say "thirty minutes". Unlock and look at Zuri, then lock again | The timer says about 30:00 and is still running |
| 0:45 | Use WhatsApp for 5 minutes. Don't record a voice note yet. Lock again | The notification (or orange dot) stays |
| 1:00 | Say "one hour". Call the phone, let it ring for 10 seconds and **decline** | |
| 1:05 | Open Zuri | Recording. If it says "Paused", write that down and tap Resume |
| 1:15 | Call again, **answer**, talk for 30 seconds and hang up. Wait 1 minute **without** opening Zuri | |
| 1:17 | Open Zuri | As above |
| 1:20 | Say "one hour twenty". Lock the phone and leave it alone | |
| 2:00 | Say "two hours, stop". Unlock, tap **Finish**, then **Finish and make notes**. Write down the battery % | The length is about 2:00:00 |

Then, on Wi-Fi with Zuri open, wait for the upload and the transcript. The transcript needs the backend change to be live.

## Listen to it

Go to 0:30, 1:00, 1:20 and 1:59 in the recording. You should hear yourself say each time. Then listen from 1:15 to 1:17 and note how much is missing or silent around the call.

## Three short tests afterwards

1. **Stop from the notification (Android).** Record locked for 3 minutes, then tap Stop in the notification. Open Zuri: the 3-minute recording is saved already.
2. **Another app takes the microphone.** While recording, record a 20-second WhatsApp voice note, then go back to Zuri. Note what the recording has for those 20 seconds.
3. **Zuri is closed.** Record for 3 minutes, then swipe Zuri away from the recent apps. Open it again and note whether the recording is there. **Android: it should be there**, with a message that your recording is safe. **iPhone: expect it to be lost,** with a message that says so: an iPhone recording is one file that is only finished on Stop.

## Pass or fail

A phone **passes** when all of these are true:

- [ ] The recording is at least 1 hour 58 minutes long.
- [ ] You hear all four spoken times, at the right place (within 5 seconds, plus any time it was paused).
- [ ] Nothing is missing except during the answered call, and Zuri was recording again or said "Paused".
- [ ] Zuri never closed by itself.
- [ ] It used no more than 25% of the battery.
- [ ] It saved, played back and uploaded.
- [ ] A transcript came back that covers the end of the lecture, not only the start.

**All three pass:** ship it. **Phone A fails but B and C pass:** don't switch this on for everyone; send the table below and we decide. **Any phone loses audio without saying so:** don't ship it.

Students choose between live text and locking the phone before their first recording, so a failure doesn't affect anyone who uses live text.

## Write down

| | Phone A | Phone B | Phone C |
|---|---|---|---|
| Model and system version | | | |
| Battery % at start / end | | | |
| Length Zuri shows | | | |
| Heard 0:30 / 1:00 / 1:20 / 1:59 | | | |
| After the declined call: recording or paused? | | | |
| After the answered call: recording or paused? Seconds missing | | | |
| File size (about 60 MB expected) | | | |
| Upload time, and time until the transcript | | | |
| Stop from the notification kept it? | | – | – |
| What the WhatsApp voice note did | | | |
| Recording there after swiping Zuri away? | | | |
| Anything odd (screenshot it) | | | |
| **Pass or fail** | | | |
