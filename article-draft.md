# The Work Order That Listens: Turning Spoken Requests into Dispatchable Jobs

## The problem nobody puts in a dashboard

Every property management office, small workshop, and neighborhood service
desk runs on the same invisible workflow: someone calls, describes a problem
in everyday language, and a busy human scribbles down what they can. A pipe
is leaking. A machine on the workshop floor has stopped. Someone wants to
book a maintenance visit tomorrow afternoon. The information that matters —
what exactly is wrong, where, how urgent it is, when to come, and how to call
back — arrives as a messy spoken sentence, and it leaves as handwriting.

That gap is where work gets lost. The callback number is missing a digit.
Nobody wrote down which building. A flooding kitchen and a routine booking
sit in the same notebook with the same priority. Meanwhile, the people who
most need these services — elderly residents, frontline workers, small shop
owners — are often the least comfortable installing apps and filling in
forms. Telling them to "just submit a ticket online" quietly excludes them.

My hackathon project, **「听得懂的工单」 (The Work Order That Listens)**,
starts from a simple idea: let people just say what they need, and let
software do the structuring. It is a voice-first AI dispatcher prototype,
built for the workplace-efficiency category of Amplify Your Ideas and hosted
as a static web app on AWS Amplify.

## What I built

The demo is a single-page web app with a Chinese conversational interface.
You can type, or tap the microphone and speak (using the browser's Web
Speech API where supported, with a graceful fallback to typing). Three
one-click scenarios show the intended flows: a kitchen leak already flooding
the living room, a workshop machine that has alarmed and shut down, and an
appointment booking where the user forgot to leave a phone number.

As you talk, a work-order card fills in live: category (plumbing, electrical,
equipment fault, appointment, lock problem, gas issue), urgency level,
location, phone number, expected time, a risk hint, and a dispatch
suggestion — plumber, electrician, maintenance engineer, front desk, and so
on. When the order is complete, it joins a list where its status can move
from "to dispatch" through "dispatched" and "in progress" to "done", and the
app generates a callback confirmation script the dispatcher could read back
to the caller.

## The one rule that matters: never fabricate a field

The most important design decision is also the simplest. In work-order
intake, a hallucinated phone number or an invented address is not a minor
error — it means a technician goes to the wrong place, or nobody can call
the resident back while water spreads across the floor. So the system
follows a hard rule: **anything the user did not say stays empty, is shown
on the card as "to be confirmed", and becomes a follow-up question.**

Try the appointment scenario: "I'd like to book maintenance for tomorrow
afternoon." The assistant does not invent a phone number to complete the
form. It asks for one, then asks for the location, and only generates the
order once the essentials are actually known. A vague request ("Hi, I need
some help with something") doesn't get force-classified either — the
assistant asks what the problem is. Making the missing information visible,
instead of papering over it, is what turns a chatbot demo into something a
dispatcher could trust.

Urgency and safety are handled the same transparent way. Words indicating
flooding, smoke, a stopped production line, or a gas smell raise the urgency
and attach a concrete risk hint — close the main valve, ventilate and leave
the room — before anyone is dispatched.

## How it's built, and what's honest about it

The app is deliberately small: static HTML, CSS, and JavaScript with no
build step, no backend, and no API keys, which makes it a natural fit for
Amplify's free-tier hosting. The extraction layer is a single pure function
that takes the conversation text and returns a structured work-order object
plus the list of missing fields and their follow-up questions. Today that
function is a transparent rule baseline — keyword categories, pattern-based
phone/time/location extraction, urgency word lists — ported from an earlier
Python prototype and covered by a Node test suite (10 tests, including the
three demo scenarios and edge cases like spaced phone numbers, empty input,
and verifying that the callback script contains only confirmed fields).

I want to be honest about the limits: rule-based extraction will miss
phrasings a language model would catch, data lives only in the browser's
local storage, and
there is no real phone line yet. But the architecture is the point. The
extraction function is an interface: an LLM call — for example Amazon
Bedrock — can return the same schema later, while the validation layer that
refuses to guess stays exactly as it is. That separation, model for
understanding and rules for trust, is how I believe these systems should be
built.

## Why it matters

Workplace efficiency is often framed as dashboards and automation for people
who already live in software. This project aims at the other end: the
receptionist juggling calls, the dispatcher reading handwriting, the
resident who will never download an app. If a spoken sentence can reliably
become a structured, prioritized, trackable job — with the system asking
instead of guessing — then the phone call stops being the weakest link in
the workflow and becomes the most inclusive front door to it. The next step
is connecting this same intake core to a real phone number, so the people
who need it most don't even need a browser.

## My "aha" moment

The turning point came from a failing test, not a feature. An early version
filled every field on the card, and the demo looked impressive — until I
noticed it had cheerfully completed an appointment booking with a phone
number the user never gave. The card looked *more* finished and was worth
*less*. That flipped my design: the missing fields are the product. Showing
"to be confirmed" and asking one clear follow-up question is what makes the
output trustworthy enough to dispatch a real person from. In AI intake
systems, visible uncertainty beats confident completion.

## A tip that helped

Keep the extraction layer a pure function with a fixed schema, and test it
like one. Because `extract(conversation)` returns the structured order plus
the list of missing fields, I could write a small Node test suite — the
three demo scenarios plus edge cases like spaced phone numbers, empty
input, and a check that the callback script contains only confirmed
fields — and run it on every change. When the extraction core later moves
to a model call, the same tests become the contract the model has to pass.
The AWS Amplify free-tier static hosting model also helped: with no build
step and no backend, the whole app is a handful of files, so deployment
stays boring and the demo URL just works.

## What I learned, and what I would do differently

I learned that the hard part of voice intake is not transcription, it is
trust: deciding what the system may assume (urgency from the word
"flooding") and what it must never assume (a phone number). Next time I
would start with the follow-up question design before the happy path, and
I would add an English interface toggle earlier so judges and users outside
the Chinese-speaking context can evaluate the flow directly. I would also
connect the intake core to a real telephony channel sooner, because the
people this is for are on phone calls, not browsers.

## Built with the AWS Agent Toolkit Amplify skill

Following the hackathon requirement, I installed the AWS Amplify skill
from the AWS Agent Toolkit with the official command
`aws agent-toolkit add-skill --skill-name aws-amplify` (aws-amplify v3;
the install log is committed in the repo at
`docs/agent-toolkit-proof.txt`). To be transparent about timing: the
skill was installed on December 28, 2026, after the first working
version of the app, so it was not part of the initial build. I then read
the installed skill and applied it to harden the project for the new
Amplify (Gen 3): the skill distinguishes Gen 3 (`amplify.jsonc`,
`aws amplifygen3`) from Gen 2 (`amplify.yml`) and says a plain HTML site
should publish only a `public/` folder with a no-op build. My project
still carried a Gen 2-style `amplify.yml` and served files from the repo
root, which would have deployed the wrong thing — or nothing. Following
the skill, I moved the served files into `public/`, replaced
`amplify.yml` with an `amplify.jsonc` declaring
`output_directory: public`, added `.amplify/` and `.secrets/` to
`.gitignore`, and re-ran the test suite (still 10/10). Deployment is
then `aws amplifygen3 create --name voice-workorder` followed by
`aws amplifygen3 deploy`, which prints the live preview URL.

## What it costs to run

The current build is a static site with no backend, no database, and no
paid API calls: extraction runs in the browser and work orders persist in
browser local storage, with JSON export for handoff. Hosted on the AWS
Amplify free tier, the running cost of this demo is effectively **$0 per
month** at prototype traffic levels. The first real cost would arrive with
a production telephony number and a hosted model call per conversation;
even then, the per-order cost is bounded by one short extraction call,
which keeps the unit economics predictable for a service desk.
