# Chat checklist: 30 things a chat app should do (29 Dec 2026)

Scores: 2 works well, 1 partly, 0 missing. Checked in the code, by automated tests and in a browser preview; dictation and hands-free still need a try on a real phone.

**Before: 27 of 60. Now: 59 of 60.**

| # | Check | Before | Now | Notes |
|---|---|---|---|---|
| 1 | Opens on a new chat, ready to type | 2 | 2 |  |
| 2 | New chat is one tap away | 1 | 2 | In the side panel and at the top of a chat |
| 3 | Old chats without leaving the chat | 0 | 2 | Side panel; it was a separate screen |
| 4 | Chat history has a clear name | 0 | 2 | Was "Past questions", which means exam papers to students |
| 5 | Chats grouped by date | 0 | 2 | Today, Yesterday, Last 7 days, Older |
| 6 | Search old chats | 2 | 2 | Titles and messages |
| 7 | Rename a chat | 0 | 2 |  |
| 8 | Delete a chat, with a check first | 1 | 2 | Deleted at once before |
| 9 | Save important chats | 2 | 2 |  |
| 10 | Going back returns to the same chat | 0 | 2 | Voice used to leave you in a new chat |
| 11 | Speak instead of typing, in the message box | 0 | 2 | Was a separate screen; nothing is sent until Send |
| 12 | Hands-free talking kept separate | 0 | 2 | Its own row on a new chat, and a Home shortcut |
| 13 | No repeated chats | 0 | 2 | Tapping the same "Explain" again opens the answer you have; old repeats can be cleared |
| 14 | Try again doesn't double the question | 0 | 2 |  |
| 15 | Unsent text is kept | 0 | 2 | Words and files, per chat, even after the app is closed |
| 16 | Answers appear as they're written | 2 | 2 | Course study partner answers still arrive whole |
| 17 | Stop an answer | 1 | 2 | Now also works with the course study partner |
| 18 | Clear errors with Try again | 2 | 2 |  |
| 19 | Works out you're offline, and keeps your question | 2 | 2 |  |
| 20 | Copy in one tap | 1 | 2 | Was inside the share sheet |
| 21 | Share an answer | 2 | 2 | Plain text now, without formatting marks |
| 22 | Edit a question and ask again | 0 | 2 | Tap the question. Adds a new turn; the old one stays |
| 23 | Follow-up suggestions | 1 | 2 | Written for each answer; the fixed three only when there are none |
| 24 | Ideas on an empty chat | 0 | 2 | From their latest lecture and timetable |
| 25 | Shows and changes what Zuri is using | 1 | 2 | Files and projects can be switched off now |
| 26 | Sources you can open | 2 | 2 |  |
| 27 | Maths, tables and code read well | 2 | 2 |  |
| 28 | Report a bad answer | 2 | 2 |  |
| 29 | Screen readers, large text, dark mode | 1 | 2 | The answer was read out again on every word |
| 30 | Attach a photo or file to a question | 0 | 1 | Camera, photos, PDF, Word and text, up to three. A 2 once it has been tried on a real phone |

## 41 edge cases

Each is a test in `src/__tests__/ask-edge.test.tsx`, by number. "Before" is the same test on the chat as it was: 16 broken, 19 fine, 6 about attachments, which are new. All 41 pass now.

| # | Case | Before |
|---|---|---|
| 1 | Only spaces | fine |
| 2 | Send tapped twice | **asked twice, used two AI requests** |
| 3 | A 9,000-letter paste | **cut silently** |
| 4 | Symbols, emoji and code | fine |
| 5 | A question over several lines | **broken chat name** |
| 6 | Half-typed words when a suggestion is tapped | **wiped** |
| 7 | Typing while Zuri answers | fine |
| 8 | No suggestions came back | **suggestions hidden in More** |
| 9 | Offline | fine |
| 10 | Signed out | fine |
| 11 | Try again five times | fine |
| 12 | Moving on after a failure | fine |
| 13 | An empty answer | **blank answer, no Try again** |
| 14 | Stopped before the first word | **no Try again** |
| 15 | Stop spammed half-way | fine |
| 16 | Back while Zuri is writing | **answer cut off** |
| 17 | Coming back before it is done | **half an answer, no progress** |
| 18 | Stopping after coming back | **not possible** |
| 19 | App closed mid-answer | **question lost** |
| 20 | New chat mid-answer | **answer lost** |
| 21 | Opening an old chat mid-answer | fine |
| 22 | Chat deleted mid-answer | **could not be: not in history yet** |
| 23 | Signing out mid-answer | fine |
| 24 | Opening a chat that is gone | fine |
| 25 | Unsent words after closing the app | **lost** |
| 26 | Unsent words after sending | fine |
| 27 | Unsent words in two chats | fine |
| 28 | Unsent words and the next account | fine |
| 29 | The 201st chat | **could delete a saved chat** |
| 30 | A 300-message chat | **drew everything at once** |
| 31 | Searching for symbols | fine |
| 32 | Deleting the open chat | fine |
| 33 | Photo without words | new |
| 34 | More than three files | new |
| 35 | Backing out of the camera, or not allowed | new |
| 36 | Empty or too-big file | new |
| 37 | Follow-up and Try again about a photo | new |
| 38 | File no longer on the phone | new |
| 39 | Sending while dictating | fine |
| 40 | Dictating during a lecture recording | fine |
| 41 | Dictating silence | fine |

## The back button

Tests on the real navigation: `src/__tests__/ask-back.test.tsx`.

- Each press goes back one screen. From Home, Android leaves the app. 34 presses in a row never give a blank or lost screen.
- Leaving mid-answer doesn't stop it: the question is in the history as soon as it's asked, and the answer is added when it's done. Closing the app completely does stop it; the question then has Try again.
- **Fixed:** two quick taps on Ask opened two chats, so Back seemed not to work. Two quick taps on Close closed the screen underneath too.

## Limits

- Files stay on the phone that sent them (the server doesn't keep them). Other devices show the words only.
- A follow-up sends the photo again while it is within the last two turns; after that, attach it again.

---

# Ask Zuri chat: audit and redesign (11 Dec 2026)

Ask Zuri (`src/app/ask.tsx`) is the one chat in the app: every "Ask" button, the round Zuri button and `/assistant` open it. It felt dated next to today's leading AI chat apps. This file lists what was wrong, what the best apps do, and what changed.

## What today's leading AI chat apps do

- **Answers are pages, not bubbles.** The assistant's reply runs full width in a readable column (about 720–770 px on large screens). Only the user's message is a bubble.
- **Sources are compact and tappable.** Answers cite numbered sources as small chips, and the full passages are one tap away rather than stacked under every reply.
- **The composer is the control centre.** It grows with the text, and it holds the context (model, project, files) as a pill. Send turns into **Stop** while the answer streams.
- **Streaming is calm.** A typing indicator until the first words, then text as it arrives. The thread follows new text only while you're at the bottom, and a button brings you back if you scrolled up.
- **Next steps are one tap.** Suggested follow-ups or clarifying chips appear under a reply. Research cited by NN/g found a clarifying-question widget faster and easier than typing the follow-up.
- **Every answer has actions:** copy or share, try again, feedback.
- **Empty states invite a start:** a short greeting and a few starter cards based on what you have.
- **History is first-class:** threads are kept, searchable and grouped.

## Bugs found (all fixed)

| # | Bug | What happened |
|---|---|---|
| 1 | **No way to stop an answer** | Once asked, an answer ran to the end. It used AI quota and blocked new questions. |
| 2 | **Answers kept streaming after leaving the screen** | Closing Ask mid-answer didn't cancel the request, and React state was set on a closed screen. |
| 3 | **"New chat" mid-answer put the old answer in the new chat** | The answer arrived in the empty chat without its question. |
| 4 | **A question could be lost** | If you left before the answer finished, the question wasn't kept in history. Now the turn is always saved, with whatever arrived. |
| 5 | **Could get stuck on "Zuri is thinking…"** | Finding passages ran outside the error handling, so a failure there never ended the spinner. |
| 6 | **The thread jumped to the bottom on every word** | You couldn't scroll up to read while an answer streamed. |
| 7 | **"The answer was cut off" showed raw underscores** | The note used `_…_`, which the answer renderer didn't support. |
| 8 | **Code in answers showed raw backticks** | Code blocks (```), tables, links and quotes weren't rendered. |
| 9 | **Answers couldn't be copied** | Text wasn't selectable, and there was no copy or share action. |
| 10 | **One-line input** | Long questions scrolled sideways inside the box, and there was no way to add a new line. |
| 11 | **Send did nothing, silently** | The button looked active with an empty box or while Zuri was answering. |
| 12 | **Switching course mid-chat mixed contexts** | The course study partner kept the old course's session, and the chat was saved under the first course. Changing what Zuri uses now starts a new chat (the old one stays in history). |
| 13 | **Opening a chat from history could show it empty** | On a cold start, before saved chats had loaded, the screen started blank and then saved a new chat. It now fills in when the history arrives. |
| 14 | **Errors looked like answers, with no way forward** | A failure was shown as a normal Zuri message, with no retry. Errors now sit in a red block with an icon, **Try again**, and **Sign in** when you're signed out. |
| 15 | **"Here's your day" posed as a chat message** | The empty Everything chat showed a fake Zuri bubble that vanished on the first question. It's now a "Today" card. |
| 16 | **Emoji in the "Today" summary** | This breaks the brand rule of no emoji in UI copy. They're stripped on screen. |
| 17 | **Three rows of controls before the conversation** | Top bar, then the My notes / Everything switch, then a row of course chips. All of that is now one pill in the composer, which opens a sheet. |
| 18 | **Old palette** | The screen used the legacy `UI` / `ZuriColors` constants, so it couldn't follow dark mode. It's now on design-system tokens, and lint treats hex colours there as errors. |
| 19 | **Small touch targets** | The header icons were about 41 px. They're now 48 px with hit slop. |
| 20 | **No accessibility label on the input** | The text box had no label. It's now "Your question", and the custom controls set roles and states. |

## Improvements made

- **Layout:** answers run full width under a small "Zuri" byline. Your questions are dark bubbles on the right, and the column is capped at 760 px on tablets and web.
- **Composer:**
  - grows to about six lines
  - a context pill ("All courses · Everything") opens a sheet with My notes / Everything and the course
  - the send button is disabled until there's text and turns into **Stop** while Zuri writes; what arrived is kept, marked "You stopped this answer"
  - on web, Enter sends and Shift+Enter adds a new line
- **Streaming:**
  - three pulsing dots with what Zuri is doing ("Looking through your notes", then "Writing an answer"), static under Reduce Motion
  - the thread follows new text only while you're at the bottom, and a round jump-to-latest button appears when you've scrolled up
- **Sources:** numbered source chips (course code and time or page) open the exact spot, and "Show the 3 passages Zuri used" expands the quotes.
- **Actions under every answer:** Share (the system share sheet, which also copies), Report, and Try again on failures.
- **Follow-ups:** "Explain it more simply", "Give me an example" and "Quiz me on this" appear under the latest answer. These are study moves, not generic chat.
- **Empty state:** a serif "What do you want to understand?", a line saying what Zuri knows, the Today card, and up to four starter cards built from your own courses, concepts or document.
- **Answer formatting:** code blocks, tables, quotes, links, rules, and `_italic_` alongside the existing headings, lists and bold. Text is selectable.

Files:
- `src/app/ask.tsx`
- new `src/components/chat/answer.tsx` and `typing-dots.tsx`
- `src/components/markdown-text.tsx`
- `src/services/api-client.ts` and `ai-api.ts` (the stream takes an abort signal)
- `src/context/conversations-context.tsx` (phone-only `failed` / `stopped` flags, never sent to the server)
- tests in `src/components/__tests__/markdown-text.test.tsx`

No new native modules, so this ships as an over-the-air update.

## Next steps (not in this change)

1. **Copy to clipboard in one tap.** It needs `expo-clipboard`, a native module, so it waits for the next app build. Share and text selection cover it until then.
2. **Voice questions** (hold to talk). The roadmap's Phase 7. `expo-speech-recognition` is already in the app.
3. **Attach a photo or file to a question**, for example a past-question paper. The document picker is already in the app.
4. **Edit and resend your last question**, and **regenerate an answer** in place. History is append-only today, so this needs a small change to the chat store and the server sync.
5. **History grouped by date** (Today, Yesterday, Previous 7 days) with rename. `ask-history.tsx` is still on the old palette.
6. **Follow-ups written by the AI** for each answer, instead of the three fixed study moves. This needs the server to return suggestions.
7. **Opening a chat from history stacks a new Ask screen** on the old one. Back works, but it's untidy.

## Checked

- Web, desktop and phone widths: the empty state, sending (Enter key), the error block with Try again and Sign in, Try again without duplicating the question, the scope sheet, and the Today card without emoji.
- `tsc` clean, `eslint` 0 errors, jest 314/314 (6 new for answer formatting).
- **Not yet checked:** streaming text, Stop and the source chips with a signed-in account; on a real phone, the keyboard and composer growth.
