# Google Play: foreground service declaration

**Status: ready to submit, not submitted.** Google asks for this because Zuri 1.4.0 can record with the phone locked, which uses Android's *microphone foreground service*. The owner submits it: it needs the Play Console account and a video from a real phone.

**Where:** Play Console → Zuri → Policy → App content → Foreground service permissions. It appears after you upload a build that has the permission. Google's page: https://support.google.com/googleplay/android-developer/answer/13392821

**When:** as soon as a 1.4.0 build exists. Google reviews it and we can't control how long that takes, so don't leave it until the week of 12 January. Google's page doesn't say how closed testing is treated: if the Console asks for the form when you upload to the closed test, fill it in then.

## Answers to paste

**Which type?** Microphone (`FOREGROUND_SERVICE_MICROPHONE`)

**Use case:** Background Audio Access (voice recording). If the Console words it differently, pick the choice about recording audio or voice, not calls.

**Describe the functionality that uses this permission**

> Zuri is a study app for students. A student can record a lecture and get a written transcript and study notes from it. Lectures last one to three hours, so students lock their phone or put it on the desk while it records. The student starts each recording by tapping Record while the app is open on screen. While it records, a notification says "Recording audio" and has a Stop button, and Android's microphone indicator is shown. Recording stops when the student taps Stop in the app or in the notification. Zuri never starts recording by itself and never uses the microphone in the background for anything else.

**What happens to the user if the task is deferred or interrupted?**

> A lecture happens once. If recording is delayed, the student misses the start of the lecture, and if it is interrupted, they lose everything said until they notice. That audio can't be recovered, so the transcript and notes would have gaps. The recording has to start when the student taps Record and continue until they tap Stop, including when the phone is locked.

**Video link:** the link to the video below. YouTube, set to **Unlisted**, works. Open it in a private browser window first to check that anyone with the link can watch.

**If the Console lists other foreground service types:** stop and check. Zuri should have only Microphone. `FOREGROUND_SERVICE_MEDIA_PLAYBACK` should not be in the build, because playback in the background is off.

## The video

30-60 seconds, one take, filmed on a real Android phone. Google says the video must show the user starting the microphone. Use another phone to film it: a screen recording can't show a locked phone. Use the review account, so no real student's name is on screen. Turn on **Record with the phone locked** before filming.

| | Show | Why |
|---|---|---|
| 1 | Zuri opened from the home screen, then a class | Which app it is |
| 2 | A finger tapping **Record** | **Required:** the user starts it |
| 3 | The timer running and the bars moving while you speak | It is recording |
| 4 | Pull down the notifications: "Recording audio" with **Stop** | The user can see it and stop it |
| 5 | Press the power button. Wait 5 seconds with the phone locked, and keep speaking | Why the permission is needed |
| 6 | Unlock. The timer has carried on | It recorded while locked |
| 7 | Tap **Finish**, then **Finish and make notes** | The user ends it |
| 8 | The notification is gone | Nothing keeps running |

## Before you submit

- [ ] The build is 1.4.0 or later. In App bundle explorer → Permissions, `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MICROPHONE` are there, and `FOREGROUND_SERVICE_MEDIA_PLAYBACK` is not.
- [ ] The [two-hour test](LOCKED_RECORDING_TEST.md) passed.
- [ ] The video link opens in a private window.
- [ ] The privacy policy at https://zurilearn.com/app-privacy says that lecture audio is recorded and uploaded, and nothing in it says recording only works with the app open.
- [ ] The reviewer notes are the current ones from [REVIEWER_NOTES.md](REVIEWER_NOTES.md).
