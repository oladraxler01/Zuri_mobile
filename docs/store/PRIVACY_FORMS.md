# Privacy forms: what to answer

Checked against the app, the server code and the live pages on 16 Dec 2026. **UNKNOWN** means the code can't prove it: ask the owner, don't guess. If you add a feature that collects something new, update this file, the policy and both forms.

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
| Personal info → User IDs | Required | App functionality, Account management | Zuri ID, and the Google / Apple / Clerk account ID if they sign in that way. |
| Personal info → Other info | Required | App functionality, Personalisation | School, department and level. |
| Financial info → Purchase history | Optional | App functionality, Account management | Declare it once Zuri Plus is on sale. The server keeps Google Play purchase records. Card details never reach Zuri. |
| Audio → Voice or sound recordings | Optional | App functionality | Only when the user taps record. |
| Photos and videos → Photos | Optional | App functionality | Timetable photos. Do **not** mark "processed ephemerally": they go to an AI company and how long it keeps them is UNKNOWN. |
| Files and docs → Files and docs | Optional | App functionality | Uploaded PDF and text files. |
| App activity → App interactions | Required | App functionality, Personalisation | Quiz results, progress and streaks for the study plan. |
| App activity → In-app search history | Optional | App functionality | Paper searches are sent to OpenAlex. |
| App activity → Other user-generated content | Optional | App functionality, Personalisation | Questions and AI chats, notes, reports, research projects. |
| App info and performance → Crash logs | Required | Analytics | Sentry, with no personal info sent. There is no off switch. |
| App info and performance → Diagnostics | Required | Analytics | App version, errors, and performance traces from 10% of sessions. |
| Device or other IDs | Required | App functionality | An ID the app makes for itself, sent with every change it saves. Also the push token, if the user allows notifications. |

Not collected: location, contacts, calendar, SMS, call logs, card or bank details, health, web history, installed apps, advertising ID, date of birth (sign-up only asks people to confirm they're 18 or over; nothing about age is stored).

**Data shared:** probably none. Sending data to a company that only processes it for us (hosting, AI, sign-in, crash reports) isn't "sharing" under Google's definition. Two open points before you answer:
- **Live transcription** hands lecture audio to the phone's own speech recognition (Google on most Android phones), which may use the cloud. The microphone screen doesn't say so. Either add a notice there or declare voice recordings as shared.
- **AI companies:** whether the OpenRouter account has training and data logging turned off is **UNKNOWN**.

**The live policy (https://zurilearn.com/app-privacy, dated 26 Nov 2026) must match this form before you submit.** It doesn't mention yet: Clerk, the phone's speech recognition, AI model makers other than Google, the app-made device ID, the IP address and device name in the signed-in devices list, purchase records, OpenAlex, or backups. The terms also say Zuri is "free to use for now"; change that before selling Zuri Plus.

### Other App content items
- **Privacy policy:** https://zurilearn.com/app-privacy (not `/privacy`, which covers only the waitlist). The app links to it from the welcome, create-account and sign-in screens, Settings → Privacy & data, and Zuri Plus.
- **Ads:** No, the app does not contain ads.
- **App access:** All or some functionality is restricted. Add the reviewer email and password from `infra/scripts/create_review_account.sh` (backend repo), and paste the instructions from `REVIEWER_NOTES.md`. Whether the account exists on production yet is **UNKNOWN**.
- **Content rating (IARC questionnaire):** Category: Education / Reference. Violence, sexual content, language, drugs, gambling: all **No**. User interaction: **No** while "Ask classmates" is off (`src/constants/features.ts`); change it to Yes before turning that on. Shares location: **No**. Digital purchases: **Yes** if Zuri Plus will be on sale. AI-generated content, if asked: **Yes**.
- **Target audience:** **18 and over only** (owner's decision, Dec 2026; 13+ may come later). Don't tick any younger group. Sign-up asks people to confirm they're 18 or over. The live terms and policy still let under-18s use Zuri with a parent's permission: change them to 18+ before submitting.
- **News app:** No.
- **Government app:** No (the code shows no link; the owner should confirm).
- **Financial features:** none. A study subscription isn't a financial service.
- **Health:** No.
- **Advertising ID:** No. After uploading, confirm in App bundle explorer → Permissions.
- **AI-generated content:** Yes. Users can report wrong or offensive output in the app. The Report link is on chat answers, lecture summaries, key points, notes, quizzes and flashcards, material summaries, concepts, quizzes, flashcards and exam questions, study sessions, and research overviews. Reports go to `POST /academic/ai-reports`. Who reads them, and how often, is **UNKNOWN**.

### Purchases
The app contains one subscription, Zuri Plus. On Android it is sold only through Google Play Billing. The upgrade button stays hidden until the server is set up for both Google Play and the App Store. Whether it will be on sale at launch is **UNKNOWN**.

### Account deletion
In the app: Settings → Account → Delete account. If you pay through Google Play, the screen says to cancel the subscription first. Two things aren't covered by "everything is gone within 24 hours": server backups are kept for 7 days by default (how long any cloud copy is kept is **UNKNOWN**), and the server doesn't delete the Clerk sign-in record. Fix these or say so in the policy.

### Permissions (builds made after 16 Dec 2026)
| Permission | Why |
|---|---|
| `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` | Recording lectures, playing them back |
| `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED` | Reminders |
| `com.android.vending.BILLING` | Zuri Plus |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | Network |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Android 12L and older only |

`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and `SYSTEM_ALERT_WINDOW` (draw over other apps) are gone from preview and production builds. Version 1.3.0 build 5 still has them, so **upload a newer build**. Google's own libraries (Firebase and others) can add a few more when the app is built: check the real list in App bundle explorer → Permissions.

Recording is foreground-only: the app keeps the screen on, and live transcription pauses if the student switches apps. Before adding screen-off recording, the server must be able to turn an audio file into notes; then set `enableBackgroundRecording` back on, and complete Play's foreground-service declaration with a video.

## Apple: App Store Connect → App Privacy

**Do you or your third-party partners collect data from this app?** Yes.

For every type below: **Used to track you: No.** (Zuri doesn't track people across other companies' apps or sites, so you don't need the App Tracking Transparency prompt.)

| Data type | Purposes | Linked to the user? |
|---|---|---|
| Contact Info → Name | App Functionality | Yes |
| Contact Info → Email Address | App Functionality | Yes |
| Purchases → Purchase History | App Functionality | Yes (once Zuri Plus is on sale) |
| User Content → Audio Data | App Functionality | Yes |
| User Content → Photos or Videos | App Functionality | Yes |
| User Content → Other User Content | App Functionality | Yes (chats, notes, uploads, reports) |
| Identifiers → User ID | App Functionality | Yes |
| Identifiers → Device ID | App Functionality | Yes (an ID the app makes for itself, and the push token) |
| Usage Data → Product Interaction | App Functionality | Yes (progress, quiz results) |
| Search History | App Functionality | Yes (paper searches, sent to OpenAlex) |
| Diagnostics → Crash Data | App Functionality | **No** (Sentry runs with `sendDefaultPii: false`) |
| Diagnostics → Other Diagnostic Data | App Functionality | No |

Not collected: location, health, card or bank details, contacts, browsing history, sensitive info.

### Other Apple answers
- **Privacy Policy URL:** https://zurilearn.com/app-privacy
- **Support URL:** https://zurilearn.com/support
- **Export compliance:** already answered in `app.json` (`ITSAppUsesNonExemptEncryption: false`). The app uses only standard HTTPS.
- **Age rating questionnaire:** everything **None** / **No**. Unrestricted web access: No. User-generated content shared with others: No. Expect 4+. Apple may suggest 12+ because of the AI chat; accept whatever it calculates.
- **Sign in with Apple:** offered alongside Continue with Google, as Guideline 4.8 requires. Deleting an account revokes the Apple sign-in.
- **Account deletion (Guideline 5.1.1(v)):** Settings → Account → Delete account.
