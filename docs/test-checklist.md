# Full test before showing the app

Tick each line on a laptop first, then on a phone. Use invented data only.

## Start

| # | Do | Expected |
| --- | --- | --- |
| 1 | `npm install`, then `npm test` | All tests pass |
| 2 | `npm start` | The terminal says `READY. Open http://localhost:4000` |
| 3 | Open <http://localhost:4000> | "Worried about memory?" |

## Accounts (FR-01 to FR-05)

| # | Do | Expected |
| --- | --- | --- |
| 4 | Create an account | The safety notice appears; after "I understand", your account page |
| 5 | Reload the page | You are still logged in |
| 6 | Log out, then log in with a wrong password | "The email or the password is not right" |
| 7 | "Forgot password": enter your email | The reset link is printed in the terminal (or emailed if email is set up) |
| 8 | Open the link, set a new password, then open the link again | It works once; the second time it is refused |

## MRI check (FR-06 to FR-15)

| # | Do | Expected |
| --- | --- | --- |
| 9 | Start a check → MRI check → Just try it → Next → Next → See the result | One of the two result sentences, "What to do next", "This is not a diagnosis" |
| 10 | Start an MRI check for "Me" and enter a hippocampus of 0 | Refused with a red message |
| 11 | Enter 20000 instead | A yellow warning, but you can go on |
| 12 | "Read the numbers from a report" with `frontend/public/example-report.pdf`, then `example-aseg.stats` | All five volumes, age and sex are filled in, each with the line it came from |
| 13 | On a result, press "Download the report for the doctor (PDF)" | A one-page PDF |
| 14 | Delete a check | It is gone from "Your checks" |

## Speech check (FR-16 to FR-20)

Needs `npm run speech:setup` and `ml-service/model/speech-model.json`.

| # | Do | Expected |
| --- | --- | --- |
| 15 | Start a speech check without ticking the boxes | "Please confirm that the speaker agrees" |
| 16 | Record 10 seconds | "Please describe the picture for at least 30 seconds" |
| 17 | Record 1 to 2 minutes and send it | A progress bar, then a result or "We could not give a result" |
| 18 | Upload an MP3 or M4A file | Same as 17 |

## Both checks

| # | Do | Expected |
| --- | --- | --- |
| 18a | Start a check → Both checks → Me, fill in the MRI numbers, then record | "Part 1 of 2", then "Part 2 of 2", then both results side by side |
| 18b | Start Both checks again, and press "Skip the speech check" | Only the MRI result counts, with "Do the speech check" |
| 18c | Download the PDF on the both-checks page | One page with both results |

## How it works and administration (FR-24 to FR-29)

| # | Do | Expected |
| --- | --- | --- |
| 19 | Log out, open "How the checks work" | Four studies with charts, without logging in |
| 20 | `npm run make-admin -- your@email.com` (app running), log out and in | "Administration" on your account page |
| 21 | Block a second test account, then try to log in with it | "This account is blocked" |
| 22 | Open Activity | Logins, checks and the block are listed, without any results |

## Other devices

| # | Do | Expected |
| --- | --- | --- |
| 23 | Phone on the same Wi-Fi: open `http://<laptop IP>:4000` | The app works; the speech check offers upload only |
| 24 | With the tunnel (README): open the `https://…trycloudflare.com` address on the phone | Everything works, including recording |
