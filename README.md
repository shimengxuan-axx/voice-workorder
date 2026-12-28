# Voice Work Order （听得懂的工单）

A voice-first AI dispatcher prototype: instead of installing an app or filling
in a form, a user simply **says** what they need — a plumbing repair, an
appointment, a factory equipment fault — and the assistant conversationally
collects the missing details, then produces a structured, dispatchable,
trackable work order.

Built for the **AWS Amplify Your Ideas** hackathon (workplace efficiency).

## Core idea: never fabricate a field

Work-order intake fails in the real world when a phone number, address, or
time is missing or wrong. So this prototype follows one hard rule:

> **Anything the user didn't say stays empty and becomes a follow-up
> question. The system never guesses a phone number, location, or time.**

The UI makes this visible: missing fields are shown as 「待确认」
(to be confirmed) on the work-order card while the assistant asks for them
in the conversation.

## What it does

- **Chinese conversational intake** — type, or speak via the browser
  Web Speech API (Chrome/Edge; graceful fallback to typing elsewhere).
- **Multi-turn follow-ups** — asks only for what's missing: issue type,
  phone, location, expected time.
- **Structured work order** — category （水管漏水 / 电力故障 / 设备报障 /
  预约服务 / 门锁问题 / 燃气问题）, urgency （高/中/普通）, location, phone,
  expected time, risk hint (e.g. "close the main valve first" for a burst
  pipe; ventilation advice for a gas smell), and a dispatch suggestion
  (plumber, electrician, maintenance engineer, front desk, locksmith…).
- **Callback confirmation script** generated from confirmed fields only.
- **Work-order list with status progression**:
  待派单 → 已派单 → 处理中 → 已完成 (to dispatch → dispatched → in progress → done).
- **Three one-click demo scenarios**: kitchen leak flooding the living room,
  workshop machine alarm/shutdown, and an appointment booking with no phone
  number (which demonstrates the follow-up flow).

## Run it

No build step, no backend, no API keys. Serve the folder statically:

```bash
cd voice-workorder-web/public
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly also works; voice input needs a secure
context — `https://` or `localhost` — in most browsers.)

## Deploy on AWS Amplify Gen 3 (free Basic plan)

Built with the AWS Amplify skill from the AWS Agent Toolkit
(`aws agent-toolkit add-skill --skill-name aws-amplify`; install log in
`docs/agent-toolkit-proof.txt`). This is a plain HTML site, so per the
skill's guidance the served files live in `public/` and `amplify.jsonc`
declares a no-op build with `output_directory: public` — only that folder
is published.

```bash
aws login                       # sign in with your AWS account
aws amplifygen3 app list        # verify credentials
aws amplifygen3 create --name voice-workorder
aws amplifygen3 deploy          # preview environment; prints the URL
```

Amplify serves the site over HTTPS, which also enables the Web Speech
API microphone input. Category tag for Builder Center:
`#workplace-efficiency`.

## Architecture

```
public/index.html   page structure
public/style.css    styling (responsive, no framework)
public/extractor.js extraction layer — pure functions, zero dependencies,
                    runs in browser and Node (UMD)
public/app.js       conversation state, rendering, voice input, status flow
test.js             Node test suite for the extraction logic
amplify.jsonc       Amplify Gen 3 config (no-op build, publishes public/)
docs/               Agent Toolkit install proof
```

`extractor.js` exposes one function:

```js
extract(text) -> {
  category, urgency, phone, expected_time, location,
  summary, risk_hint, dispatch_suggestion,
  missing_fields, follow_up_questions, complete, callback_script
}
```

The current implementation is a transparent **rule baseline** (keyword
categories, regex phone/time/location extraction, urgency word lists),
ported from an earlier Python prototype. The interface is deliberately
replaceable: an LLM call (e.g. Amazon Bedrock) returning the same schema
can be swapped in later, while the validation rule — *missing fields become
questions, never guesses* — stays exactly as-is.

## Tests

```bash
node test.js
# 10 passed, 0 failed
```

Coverage includes the three demo scenarios plus edge cases: multi-turn
completion, urgent leak without a phone number, vague requests (no category
is guessed), spaced phone numbers, gas-smell safety handling, empty input,
and verifying the callback script contains only confirmed fields.

## Honest status

This is a hackathon prototype. Extraction is rule-based, data lives only in
page memory, and there is no real telephony yet — the same intake core is
designed to be connected to a real phone number next, for people who can't
or won't use apps at all.
