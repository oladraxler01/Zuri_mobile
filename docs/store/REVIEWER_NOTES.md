# Notes for app reviewers

Paste the block below into:
- **Play Console:** App content → App access → Instructions.
- **App Store Connect:** the version → App Review Information → Notes.

Create the account first, on the VM, from the backend repo's `infra/` folder:

```bash
bash scripts/create_review_account.sh
```

Not known from the code: whether this account already exists on production, and who has its password. Check before you submit.

The script prints the email and password. Put them in the sign-in fields of both forms, and don't use that account yourself in a way that deletes it before review ends.

Reviewers will look for a way to report and block people, and an empty account has no one in it. So set up a second account and give them something to open:

1. On the VM: `bash scripts/create_review_account.sh review-friend@zurilearn.com`
2. Sign in to the app as that second account. People → add `review@zurilearn.com`.
3. Sign in as `review@zurilearn.com` and accept the request.
4. As the second account, add a real PDF of yours, then share it with the reviewer account.
5. As the reviewer account, check it's under You → Shared with you, and that **Report this post** and **Report or block** show. Don't block the second account.

---

```
Zuri is a study app for university students aged 18 and over. Sign in with the account above
(no verification code is needed for it).

The account starts empty, like a new student's. To see the main features:

1. Timetable: finish the short setup after signing in (or tap "Set up your
   timetable" on the Home screen), tap "Paste text instead" and paste:

   CSC 201 Data Structures, Monday, 08:00-10:00, LT1
   CSC 201 Data Structures, Wednesday, 10:00-11:00, LT1
   MTH 202 Linear Algebra, Tuesday, 12:00-14:00, Hall B
   GST 211 Communication Skills, Thursday, 09:00-11:00, Hall C

   Tap "Find my classes", check what it found, then tap "Save classes".
   ("Choose photo or file" works with a photo or screenshot of a timetable too.)

2. Lecture recording: open a class and tap Record. Speak for 30 seconds or so,
   then stop. Zuri transcribes it and makes notes. The microphone is only used
   while recording, which always starts with a tap on Record in the open app.
   To record with the phone locked, turn on Settings > Recording > "Record with
   the phone locked", record, then lock the phone. Android shows a "Recording
   audio" notification with a Stop button; iPhone shows the orange dot.

3. Ask: tap Ask and ask a question about the course. Each AI answer has a
   "Report" link for wrong or offensive answers. The same link is on AI
   summaries, notes, quizzes and flashcards.

4. Materials: upload a PDF or text file to get a summary, a quiz and flashcards.

5. Sharing between users: students can share notes, recordings and files with
   their course (a closed group: the lecturer or school lets people in) or with a contact
   who accepted them. There is no public feed, and people can only be found by
   their exact username or email. To see it: You > Shared with you, then open
   the item another test account has sent.
   - Report content: "Report this post" on that screen.
   - Report or block the person: "Report or block ..." on that screen, or
     You > People and tap the person. A course's Members list has it too.
   Reports go to our support team, who remove content and close accounts that
   break our terms (https://zurilearn.com/terms). A course's lecturer can also
   remove posts.

6. Account deletion: Settings > Account > Delete account (asks for the
   password, then deletes the account and its data from the server).

7. Privacy policy and terms: Settings > Privacy & data.

Notifications are optional and only remind students about their classes and
study sessions. There are no ads and no tracking.

Purchases: the app has one optional subscription, Zuri Plus (more AI use each
month), under Profile > Your plan. It is sold only through the store's own
billing (Google Play or the App Store). If no upgrade button shows there, the
subscription is not on sale yet. Everything above works without it.

Support: support@zurilearn.com
```
