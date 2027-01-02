# Privacy forms: what to answer

Checked against the app, the server code and the live pages on 16 Dec 2026; updated for course groups, contacts and recording uploads on 19 Dec 2026. **UNKNOWN** means the code can't prove it: ask the owner, don't guess. If you add a feature that collects something new, update this file, the policy and both forms.

## Google Play: App content

### Data safety
**Does your app collect or share any of the required user data types?** Yes.
**Is all of the user data collected by your app encrypted in transit?** Yes.
**Do you provide a way for users to request that their data is deleted?** Yes. Delete-account URL: https://zurilearn.com/delete-account

**Data collected.** "Required" means users can't turn it off.

| Category → type | Required? | Purposes | Notes |
|---|---|---|---|
| Personal info → Name | Required | App functionality, Account management | |
| Personal info → Email address | Required | App functionality, Account management | Also an optional school email. |
| Personal info → User IDs | Required | App functionality, Account management | Zuri ID, the username if they set one, and the Google / Apple / Clerk account ID if they sign in that way. |
| Personal info → Other info | Required | App functionality, Personalisation | School, department and level. |
| Financial info → Purchase history | Optional | App functionality, Account management | Declare it once Zuri Plus is on sale. The server keeps Google Play purchase records. Card details never reach Zuri. |
| Audio → Voice or sound recordings | Optional | App functionality | Only when the user taps record. With the `recording` flag on, each recording is uploaded to Zuri by itself and kept for 10 days on the free plan, 150 days for a paying student, and until deleted for a paying lecturer; the user can share it with a course or a contact. |
| Photos and videos → Photos | Optional | App functionality | Timetable photos. Do **not** mark "processed ephemerally": they go to an AI company and how long it keeps them is UNKNOWN. |
| Files and docs → Files and docs | Optional | App functionality | Uploaded PDF and text files, and the ones they share or put in a bubble. |
| Contacts → Contacts | Optional | App functionality | The people they add **inside Zuri** (requests, contacts, who they blocked) and the course groups they join. Google counts this "social graph" as Contacts. The app never reads the phone's address book. |
| Messages → Other in-app messages | Optional | App functionality | The note they can write when they send something to one contact. |
| App activity → App interactions | Required | App functionality, Personalisation | Quiz results, progress and streaks for the study plan. |
| App activity → In-app search history | Optional | App functionality | Paper searches are sent to OpenAlex. |
| App activity → Other user-generated content | Optional | App functionality, Personalisation | Questions and AI chats, notes, research projects, what they share with a course, and reports about AI answers, posts and people. |
| App info and performance → Crash logs | Required | Analytics | Sentry, with no personal info sent. There is no off switch. |
| App info and performance → Diagnostics | Required | Analytics | App version, errors, and performance traces from 10% of sessions. |
| Device or other IDs | Required | App functionality | An ID the app makes for itself, sent with every change it saves. Also the push token, if the user allows notifications. |

Not collected: location, the phone's address book, calendar, SMS, call logs, card or bank details, health, web history, installed apps, advertising ID, date of birth (sign-up only asks people to confirm they're 18 or over; nothing about age is stored).

**Data shared:** probably none. Sending data to a company that only processes it for us (hosting, AI, sign-in, crash reports) isn't "sharing" under Google's definition. What a person shares with their course or a contact isn't "sharing" either: it's their own specific action, and they expect those people to see it. That relies on the privacy policy saying who sees what (below). Two open points before you answer:
- **Live transcription** hands lecture audio to the phone's own speech recognition (Google on most Android phones), which may use the cloud. The microphone screen, the recording screen and the privacy policy now say so. If you want to be strict, declare voice recordings as shared.
- **AI companies:** whether the OpenRouter account has training and data logging turned off is **UNKNOWN**.

**The live policy (https://zurilearn.com/app-privacy) must match this form before you submit.** The version dated 16 Dec 2026 says nothing about course groups, contacts, usernames, sharing, or reports about posts and people. The terms don't set rules for what people share, which Google Play requires. The wording for both is ready in the `zuri-web` repo, branch `claude/course-groups-policy`: publish it first.

### Other App content items
- **Privacy policy:** https://zurilearn.com/app-privacy (not `/privacy`, which covers only the waitlist). The app links to it from the welcome, create-account and sign-in screens, Settings → Privacy & data, and Zuri Plus.
- **Ads:** No, the app does not contain ads.
- **App access:** All or some functionality is restricted. Add the reviewer email and password from `infra/scripts/create_review_account.sh` (backend repo), and paste the instructions from `REVIEWER_NOTES.md`. Whether the account exists on production yet is **UNKNOWN**.
- **Content rating (IARC questionnaire):** Category: Education / Reference. Violence, sexual content, language, drugs, gambling: all **No**. User interaction: **Yes**: students and lecturers share notes, recordings and files, with a short note, in course groups, with contacts, and in bubbles (courses and files anyone with the bubble’s link can add). If asked: people can be reported and blocked, and content can be reported, all in the app. Shares users' personal information with other users: **Yes** (members see each other's name and username; anyone with a bubble’s link sees the name of whoever made it). Shares location: **No**. Digital purchases: **Yes** if Zuri Plus will be on sale. AI-generated content, if asked: **Yes**.
- **Target audience:** **18 and over only** (owner's decision, Dec 2026; 13+ may come later). Don't tick any younger group. Sign-up asks people to confirm they're 18 or over. The live terms and policy say 18+ too (checked 19 Dec 2026).
- **News app:** No.
- **Government app:** No (the code shows no link; the owner should confirm).
- **Financial features:** none. A study subscription isn't a financial service.
- **Health:** No.
- **Advertising ID:** No. After uploading, confirm in App bundle explorer → Permissions.
- **AI-generated content:** Yes. Users can report wrong or offensive output in the app. The Report link is on chat answers, lecture summaries, key points, notes, quizzes and flashcards, material summaries, concepts, quizzes, flashcards and exam questions, study sessions, and research overviews. Reports go to `POST /academic/ai-reports`. Who reads them, and how often, is **UNKNOWN**.

- **User-generated content:** Yes: course groups and contacts. What Google's policy asks for, and where it is:
  - *Accept terms before posting:* the welcome and create-account screens. *Terms that define and ban objectionable content:* **only once the `zuri-web` change above is live.**
  - *Report content:* open anything shared → **Report this post**.
  - *Report a bubble or a file in it:* the bubble → **More** → **Report this bubble**, or tap the file → **Report this file**. A link can be reported before adding it. Three different people pause a bubble until Zuri has looked. Abusive names are refused.
  - *Leave a bubble or block its owner:* the bubble → **More**.
  - *Report or block a person:* the same screen, a course's Members list, or People → tap the person. Blocking hides what they shared and stops them sending you things. A lecturer's official posts stay visible to the class.
  - *Acting on reports:* every report is emailed to support@zurilearn.com. In a course, the lecturer can also remove the post. How to review: `docs/api/GROUP_SAFETY.md` in the backend repo. **The owner must name someone to read that inbox daily.**
  - This needs the backend's `claude/group-safety` change (migration 060) on production first. Without it, reporting a person fails and blocking doesn't hide course posts.

### Purchases
The app contains one subscription, Zuri Plus. On Android it is sold only through Google Play Billing. The upgrade button stays hidden until the server is set up for both Google Play and the App Store. Whether it will be on sale at launch is **UNKNOWN**.

### Account deletion
In the app: Settings → Account → Delete account. If you pay through Google Play, the screen says to cancel the subscription first. What the person shared is deleted too. The server also deletes the Clerk sign-in record, if `CLERK_SECRET_KEY` is set on production (**UNKNOWN**). Server backups are kept for 7 days by default; the policy says up to 30 (how long any cloud copy is kept is **UNKNOWN**). Report emails already sent to support stay in that inbox until someone deletes them.

### Permissions (1.4.0 and later)
| Permission | Why |
|---|---|
| `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` | Recording lectures, playing them back |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE` | Recording a lecture with the phone locked. Needs Play's declaration: `PLAY_FOREGROUND_SERVICE.md` |
| `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED` | Reminders |
| `com.android.vending.BILLING` | Zuri Plus |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | Network |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Android 12L and older only |

`FOREGROUND_SERVICE_MEDIA_PLAYBACK` and `SYSTEM_ALERT_WINDOW` (draw over other apps) are gone from preview and production builds. Version 1.3.0 build 5 still has them, so **upload a newer build**. Google's own libraries (Firebase and others) can add a few more when the app is built: check the real list in App bundle explorer → Permissions.

Recording with live text needs Zuri open: the app keeps the screen on, and live text pauses if the student switches apps. Recording with the phone locked is a setting that is off at first (Settings → Recording). It records audio only, and the server makes the transcript afterwards. On Android phones without live text, every recording can carry on with the phone locked. Before 1.4.0 goes out, run `LOCKED_RECORDING_TEST.md` and submit `PLAY_FOREGROUND_SERVICE.md`.

## Apple: App Store Connect → App Privacy

**Do you or your third-party partners collect data from this app?** Yes.

For every type below: **Used to track you: No.** (Zuri doesn't track people across other companies' apps or sites, so you don't need the App Tracking Transparency prompt.)

| Data type | Purposes | Linked to the user? |
|---|---|---|
| Contact Info → Name | App Functionality | Yes |
| Contact Info → Email Address | App Functionality | Yes |
| Purchases → Purchase History | App Functionality | Yes (once Zuri Plus is on sale) |
| Contacts → Contacts | App Functionality | Yes (people added inside Zuri; Apple counts a "social graph". Not the phone's address book) |
| User Content → Emails or Text Messages | App Functionality | Yes (the note sent with something shared with one contact) |
| User Content → Audio Data | App Functionality | Yes (lecture recordings, uploaded and shared) |
| User Content → Photos or Videos | App Functionality | Yes |
| User Content → Other User Content | App Functionality | Yes (chats, notes, uploads, what they share with a course, the name and contents of their bubbles, reports) |
| Identifiers → User ID | App Functionality | Yes |
| Identifiers → Device ID | App Functionality | Yes (an ID the app makes for itself, and the push token) |
| Usage Data → Product Interaction | App Functionality | Yes (progress, quiz results) |
| Search History | App Functionality | Yes (paper searches, sent to OpenAlex) |
| Diagnostics → Crash Data | App Functionality | **No** (Sentry runs with `sendDefaultPii: false`) |
| Diagnostics → Other Diagnostic Data | App Functionality | No |

Not collected: location, health, card or bank details, the phone's address book, browsing history, sensitive info.

### Other Apple answers
- **Privacy Policy URL:** https://zurilearn.com/app-privacy
- **Support URL:** https://zurilearn.com/support
- **Export compliance:** already answered in `app.json` (`ITSAppUsesNonExemptEncryption: false`). The app uses only standard HTTPS.
- **Age rating questionnaire:** everything **None** / **No**. Unrestricted web access: No. **User-Generated Content: Yes. Messaging and Chat: Yes** (course groups, and sending things to a contact with a note). `store.config.json` says the same. The rating may still come out low. Apple may suggest 12+ because of the AI chat; accept whatever it calculates.
- **User-generated content (Guideline 1.2):** reporting, blocking and a published contact are covered as in the Google section. Apple also asks for "a method for filtering objectionable material from being posted". **Zuri has none**: lecturers approve who joins, and posts are removed after a report. Apple may accept that for a closed class, or ask for a filter.
- **Sign in with Apple:** offered alongside Continue with Google, as Guideline 4.8 requires. Deleting an account revokes the Apple sign-in.
- **Account deletion (Guideline 5.1.1(v)):** Settings → Account → Delete account.
