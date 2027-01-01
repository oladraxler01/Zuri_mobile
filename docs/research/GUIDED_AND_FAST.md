# An app that tells you what to press, and feels fast

1 January 2027. Builds on the web research on finding your way (`docs/redesign/RESEARCH.md` in zuri-web).

**Goal:** by their second or third visit, a student does the main things without help.

## The answer

1. **Zuri always shows one next step, numbered.** Not five things to choose from.
2. **The green guide stays, but the student does each step.** Three steps on day one. Other features are shown the first time the student reaches them.
3. **Voice helps, if they choose it.** The words on screen stay shorter than the voice.
4. **"Show me how" takes them there.** Zuri opens the screen and lights up the button.
5. **Every tap answers at once.** The phone shows the result, then the server catches up.

## Part 1: telling people what to press

| What the research says | What Zuri does |
|---|---|
| 70 people, 4 apps: those who read a tutorial did no better (91% against 94%) and found the tasks harder. [1] | No slides to read. Each guide step is a real tap on the real button. |
| Several tips in a row overload memory and make an app look complicated. Tips work one at a time, when needed. [2] | Three steps on day one, not five. |
| Shorter tours get finished more often. Figures differ a lot: about 66% for three steps in one report, 28% in another. [3] [4] | Three steps, with "1 of 3" and "Skip". |
| Tours that people start themselves are finished about twice as often (64% against 33.5%). [5] | "Show me how" is always there, in Ask and in Settings. |
| Learners usually remember more from a voice with pictures than from text with pictures. [6] | A recorded voice, one sentence a step. |
| The same words spoken and written at once can hurt learning. Slightly different words did better. [7] | The screen shows a few words. The voice says the full sentence. |
| Many people watch with the sound off: 75% in an advertising industry survey. [8] | Ask first: "Play with sound" or "Read only". Nothing is voice-only. |
| People given a head start keep going longer. [9] | "Create your account" is already ticked when they arrive. |
| Duolingo let people try it before signing up. It says daily users rose about 20%. [10] | Later idea: let people look inside a bubble, then sign up. This already works for links. |

### The three steps

| | Press | Green guide says | Voice says | Done when |
|---|---|---|---|---|
| 1 | Upload, Record or Paste a link | Put something in | "Start with one note, or a class link. Everything in Zuri comes from that." | One note, recording or bubble is in |
| 2 | Ask | Ask about it | "Now ask anything. Zuri answers from your own note." | One question is answered |
| 3 | Practise | Test yourself | "Last one. Answer a few questions and see what to read again." | One short practice is finished |

- **Where it lives:** the dark card on Home. It shows the next step and its number, for example "Step 2 of 3: Ask about your note".
- **After step 3:** the card goes back to the next class, or the next thing to study. It always has one button.
- **Everything else** (Plan, Bubbles, Research, sharing) gets one green highlight the first time the student opens it. Never again after that.

### "Come, I will show you"

The student types or says "how do I add my timetable?" Zuri answers in one line with a **Show me** button. It opens the right screen and lights up the button to press. This uses a fixed list of about 15 tasks, so it is instant, costs nothing and cannot invent a button.

### How we stay helpful, not annoying

- One highlight at a time, and never two on the same day after day one.
- Never while typing, recording, uploading, paying or doing a quiz.
- Any tap closes it. Closing two turns them all off.
- Once the student has done the thing, its guide never shows again.

## Part 2: feeling fast

| How long the wait is | What the student sees |
|---|---|
| Up to 0.1 second | It feels instant, so every button reacts on touch. [11] |
| Up to 1 second | Nothing extra. A flash of loading looks slower. |
| 1 to 10 seconds | The shape of the page, or the answer arriving word by word. |
| Over 10 seconds | What is happening ("Reading page 4 of 20"), and they can leave. The phone tells them when it is ready. |

**Loading shapes are not magic.** In one test of 136 people they felt slower than a spinner. [12] Other small studies found the opposite. The bigger wins are:

1. **Show what the phone already has, then refresh.** A screen opened before never starts empty.
2. **Act first, send after.** Adding a course or sharing a file shows at once. If it fails, Zuri says so and puts it back.
3. **Fetch the likely next screen early.** For example, the quiz while the student reads the note.
4. **Never lose work.** Uploads wait for a connection and go by themselves.

## Part 3: Zuri today

Read from the app's code, not timed on a phone.

**Already good**
- Answers in Ask arrive word by word.
- Courses, notes, lectures and bubbles are saved on the phone.
- Uploads and recordings try again by themselves.

**To fix**

| Where | Now | Change |
|---|---|---|
| Home, new student | Says "Record your first one", which only works in a lecture | The three steps |
| First minutes | A sample-class tutorial opens by itself | Keep it in Settings. Use the three steps on the real screens. |
| A note's short version | A spinning circle with no words | "Reading your note", then the text as it arrives |
| "Why?" in practice | A spinning circle with no words | The answer as it arrives |
| Progress, and a course's topics | A spinning circle | The last figures, then refresh |
| Bubbles: add a course, rename | Waits for the server | Show it at once |
| Several screens | A "+" with no word | "Add a deadline", "Add a class" |

21 files in the app use a spinning circle. Some are only small buttons, and some are staff screens, so not all need to change.

## Order of work

1. Home: link box, Bubbles button and the three-step card, built together.
2. The green guide with voice, and "Show me how".
3. The waits in the table above.

## How we know it works

Five students who have never used Zuri do the three steps alone, then again the next day with no guide. Record first try, second try or failed. Pass: four of five need no help on the second day.

## Sources

I read 1 and 2 in full or nearly so. The rest are from search summaries, so treat their numbers as a guide. 3, 4, 5 and 8 come from companies that sell tours or adverts.

1. [NN/g, Mobile Tutorials](https://www.nngroup.com/articles/mobile-tutorials/), 2020
2. [NN/g, Instructional Overlays and Coach Marks](https://www.nngroup.com/articles/mobile-instructional-overlay/), 2014
3. [Chameleon, product tour benchmarks](https://www.chameleon.io/blog/product-tour-benchmarks-highlights)
4. [UserGuiding, our data](https://userguiding.com/our-data), 2026
5. [Chameleon, Benchmark Report 2024](https://www.chameleon.io/benchmark-report-24)
6. [Cambridge Handbook of Multimedia Learning, modality principle](https://www.cambridge.org/core/product/E5CD6E01CEA0B568CE260F66A3CD0D1F). Not every study agrees, and students with dyslexia did better with text in [one study](https://doi.org/10.1007/s11881-021-00219-z).
7. [Yue, Bjork and Bjork, 2013](https://sites.lifesci.ucla.edu/psych-bjorklab/wp-content/uploads/sites/13/2016/07/YueBjorkBjork2013_redundancy.pdf)
8. [Digiday, sponsored article](https://digiday.com/sponsored/75-percent-of-people-watch-mobile-videos-on-mute/)
9. [Nunes and Drèze, The Endowed Progress Effect](https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html), 2006
10. [First Round, interview with Duolingo's growth lead](https://review.firstround.com/the-tenets-of-a-b-testing-from-duolingos-master-growth-hacker)
11. [NN/g, response time limits](https://www.nngroup.com/videos/3-response-time-limits-interaction-design/)
12. [Viget, A Bone to Pick with Skeleton Screens](https://viget.com/articles/a-bone-to-pick-with-skeleton-screens), 2017
