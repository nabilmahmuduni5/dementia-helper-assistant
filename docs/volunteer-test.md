# Volunteer test of the speech check

**Goal:** show how the speech check behaves for healthy people outside the training data (ADReSSo: older American English speakers), before and after the "too different" check.

One recording is only an example. A small group of volunteers gives numbers you can report.

## Who

- 5 to 10 adults **without** memory problems, for example friends or family.
- Mixed ages if you can, such as some under 30 and some over 50.
- Each person must agree, and must be told that this is **not a medical test**.

Write each person's age group and first language **on paper**, next to the code the app gives (C-0002, C-0003, ...). Never write names in the app.

## What to read to each volunteer

> This is a student thesis project. I am testing a computer program, not you. You will describe a drawing aloud for one to two minutes. The recording is deleted as soon as the program has finished; only a number is kept, under a code, without your name. The result says nothing about your health. You can stop at any time.

Ask: "Do you agree?" Go on only if they say yes.

## Steps

Use the same laptop, browser and quiet room for everyone.

1. Log in with **your own** account.
2. Press **Start a check**, choose **Speech check**, then **Someone else**, and tick that this person agreed.
3. Let the volunteer tick both boxes, then press **Start recording**. They describe the picture for 1 to 2 minutes, then press **Stop** and **Send for checking**.
4. Write the code shown on the result next to their age group and language.
5. After the last volunteer, open your account page and press **Download my checks as a table (CSV)**.
6. Get the summary:
   ```
   npm run summarise -- my-checks-2026-12-26.csv
   ```

## What the table holds

| Column | Meaning |
| --- | --- |
| `raw_estimate` | What the model computed, between 0 and 1 |
| `would_have_said_signs` | `yes` if the app **without** the "too different" check would have said "signs" |
| `too_different` | `yes` if the recording is too different, so the app showed no result |
| `result_shown` | What the person actually saw: `signs`, `noClearSigns` or `tooDifferent` |
| `t2`, `q`, `t2_limit`, `q_limit` | The two distances and their limits |

## Writing it up

Report, for example:

> Before the "too different" check, *X* of *N* healthy volunteers would have been told that signs were found. With the check, *Y* of *N* received no result, *Z* received "no clear signs" and *W* still received "signs". On ADReSSo speakers it had not heard, the check withheld a result for *P*% (from the Kaggle export).

Add these limits:

- The group is small.
- The volunteers are not patients.
- The age groups and languages were noted by hand.
- The model also heard a different picture from its training data.
