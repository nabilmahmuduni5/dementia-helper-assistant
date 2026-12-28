# Dementia Helper Assistant

Helps people look for signs of dementia and decide when to see a doctor. It never gives a diagnosis.

| Stage | What works | Requirements |
| --- | --- | --- |
| 1 | Accounts: register, log in on several devices, safety notice, new password by email, delete account | FR-01 to FR-05 |
| 2 | MRI check: who the check is for, a three-step form, the result in plain words, history, CSV file | FR-06 to FR-15 |
| 3 | Speech check: describe a picture aloud or upload a recording, checks of the sound, progress, result | FR-16 to FR-20 |
| 4 | Results: the same wording everywhere, how often the model was wrong, model version, one-page PDF for the doctor | FR-21 to FR-23, FR-30 to FR-32 |
| 5 | "How the checks work" with the four thesis studies, a page per model, and administration: users, model versions, activity log | FR-24 to FR-29 |
| 8 | Both checks: MRI and speech for the same person, side by side, with a cautious either-positive rule (not late fusion) | FR-22 |

All requirements of the SRS are built.

All wording about results is in `shared/src/results.ts`. The result screen and the PDF (`backend/src/services/report.ts`) both use it. An automatic test reads every screen's text and fails if a sentence says "you have" or "you do not have" together with dementia (FR-32).

## Start on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer. The speech check also needs Python (see "Speech check").

1. Install MongoDB Community Server (see below). It is optional, but then you can see your data.
2. In this folder, run:

```
npm install
npm run dev
```

3. **Wait until the terminal says `READY`**, then open <http://localhost:5173>.
4. To stop, press `Ctrl + C`.

On your phone: use the same Wi-Fi and open the "Network" address that the terminal shows.

## Use it on other devices

`npm start` builds the screens and runs everything on **one address, port 4000**. Development (`npm run dev`, port 5173) is only for changing the code.

### A phone on the same Wi-Fi (quickest)

1. Run `npm start`.
2. Find your laptop's address: in a terminal, run `ipconfig` and read "IPv4 Address", such as 192.168.0.105.
3. On the phone, open `http://192.168.0.105:4000`. If Windows asks about the firewall, allow Node.js on private networks.

Browsers allow the microphone only on `https` addresses, so here the speech check offers **upload** only.

### Any device, anywhere, with https (for testing and showing)

A free Cloudflare tunnel gives your laptop a temporary `https` address. The microphone works too, and no account is needed.

1. Install it once: `winget install --id Cloudflare.cloudflared`
2. In `.env`, set `TRUST_PROXY=1`.
3. Terminal 1: `npm start`
4. Terminal 2: `cloudflared tunnel --url http://localhost:4000`
5. It prints an address such as `https://plain-words-like-this.trycloudflare.com`. Open it on any phone or laptop.

Things to know:

- The address works only while your laptop and both terminals are running.
- You get a new address each time you start the tunnel.
- For password-reset emails, put the address in `APP_URL` in `.env` and restart `npm start`.
- Anyone with the address can open the app. Share it only with people who test it.

### Online all the time, on every device

The app goes online in two parts, both free:

- **Render** runs the website and the database connection (`render.yaml`), with **MongoDB Atlas** as the database (see "MongoDB Atlas" below).
- **A private Hugging Face Space** runs the speech check (2 CPUs and 16 GB of memory on the free plan). Render's free plan is too small for WavLM.

Settle the OASIS-3 and ADReSSo data permissions with your supervisor before the app is online for other people. The speech model is made from ADReSSo data: put it only in a **private** Space, and only with the data owner's permission.

#### Speech check online (Hugging Face Space)

1. On your computer, with `speech-model.json` in `ml-service/model/`, run `npm run speech:space`. It makes the folder `speech-space/` (never commit it).
2. On huggingface.co: **New Space**, choose **Docker** and **Blank**, hardware **CPU basic (free)**, and **Private**.
3. In the Space: **Files**, **Add file**, **Upload files**, and drag in everything inside `speech-space/`, the `model` folder too. Press **Commit**.
4. In the Space's **Settings**, **Variables and secrets**, add the secret `SPEECH_SERVICE_KEY` with a long random text (for example from `npm run speech:key`, or any 40+ letters and digits).
5. Wait until the Space says **Running** (the first build takes about 10 minutes).
6. In your Hugging Face account: **Settings**, **Access Tokens**, make a token with **Read** rights.
7. In Render, under **Environment**, set:
   - `SPEECH_SERVICE_URL`: the Space's address, `https://<your-name>-<space-name>.hf.space` (under the Space's "⋮" menu, **Embed this Space**, "Direct URL")
   - `SPEECH_SERVICE_KEY`: the same text as in step 4
   - `SPEECH_SERVICE_TOKEN`: the token from step 6

A free Space goes to sleep after 2 days without use. The first speech check after that says "not ready yet" for a few minutes while it wakes up.

### Full test

`docs/test-checklist.md` lists every step to try, with what should happen.

## The database

The app finds a database by itself, in this order:

1. `MONGODB_URI` in `.env`, if you filled it in (for example MongoDB Atlas).
2. MongoDB installed on this computer, at `mongodb://127.0.0.1:27017`. The terminal says "Found MongoDB on this computer".
3. Otherwise a test database that is downloaded the first time and kept in `.localdb`.

### MongoDB on Windows (recommended)

1. Download **MongoDB Community Server** (MSI) from <https://www.mongodb.com/try/download/community>.
2. Install it with "Complete", keep "Install MongoD as a Service" ticked, and keep "Install MongoDB Compass" ticked.
3. Run `npm run dev` again.
4. To see the data, open **MongoDB Compass**, connect to `mongodb://localhost:27017`, and open the database `dementia_assistant`.

| Collection | Holds |
| --- | --- |
| `users` | Accounts. Passwords only as hashes |
| `sessions`, `passwordresets` | Logged-in devices and reset links, as hashes |
| `cases` | One row per checked person: a code such as C-0001, never a name |
| `auditlogs` | The activity log, without any content of checks |
| `modelchoices` | Which model version an admin chose |
| `checks` | MRI: the numbers entered. Speech: the length of the recording, never the sound. Also the result and the model version |

### MongoDB Atlas (online)

1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) with a database user.
2. Under Network Access, add your current IP address.
3. Press Connect, choose Drivers, and copy the connection string.
4. Paste it after `MONGODB_URI=` in `.env`, with your password in it, and run `npm run dev` again.

## Speech check (stage 3)

The speech check needs Python and the speech model from your thesis notebook. Without them the rest of the app works, and the speech check says that it is not ready.

1. **Install Python 3.12** from <https://www.python.org/downloads/>. On Windows, tick **"Add python.exe to PATH"** in the first window.
2. **Install the speech service.** Stop the app (`Ctrl + C`) and run once:
   ```
   npm run speech:setup
   ```
   This downloads about 1 GB (PyTorch and other packages) into `ml-service/.venv`.
3. **Speech model.** Make `speech-model.json` in your Kaggle notebook:
   - Open `Phase1/02_Speech.ipynb` on Kaggle, with the ADReSSo data added as input.
   - Add a new cell at the end and paste all of `ml-service/export_speech_model.py` into it.
   - Run all cells. The last cell prints the model's numbers, the limits of the "too different" check, and how many unseen ADReSSo speakers it would stop (about 1 to 2%). It saves `speech-model.json`.
   - Download `speech-model.json` from the Output panel and put it into `ml-service/model/`.
4. **Start** with `npm run dev`. The first time, the `[speech]` lines say that WavLM (about 380 MB) is downloading. Wait for `Speech check ready.`

`npm run test:speech` runs the tests of the speech service.

How it works:

- The browser turns the recording into a 16 kHz WAV and checks it: 30 seconds to 5 minutes long, not silent, with enough speech.
- The backend passes it on in memory to the Python service in `ml-service`. The service checks it again, then runs the thesis model: WavLM-base-plus on pieces of 20 seconds, then the logistic regression.
- The recording is never written to disk or to MongoDB. It is dropped as soon as the result is ready. MongoDB keeps only the length of the recording and the result.
- **"Too different" check:** before giving a result, the service measures how far the recording is from the ADReSSo training recordings (two distances on the WavLM numbers, `ml-service/ood.py`). The limits are not guessed: the Kaggle cell measures the same distances for ADReSSo speakers that were left out, and takes the 99th percentile. A recording beyond a limit gets **no result**, with an explanation.
- Otherwise, an estimate of 50 in 100 or more gives "We found some signs that are worth showing to a doctor".
- The microphone records without the browser's noise filter, so the sound is closer to the training recordings.

**Older model file?** A `speech-model.json` made before this version has no "too different" check, and the app refuses it with a message. Run the new `export_speech_model.py` on Kaggle and replace the file.

**Volunteer test:** `docs/volunteer-test.md` explains how to test the speech check with 5 to 10 healthy volunteers. On your account page, **Download my checks as a table (CSV)** gives every check, including what the app would have said without the "too different" check. Then `npm run summarise -- my-checks.csv` prints the numbers for your thesis.

Limits:

- `speech-model.json` is made from ADReSSo data, so `.gitignore` keeps it out of GitHub. Never commit it, or any audio, transcript or embedding, until the data owner allows it.
- The thesis recordings described a different picture, the "Cookie Theft" picture. The app shows its own picture, so results may be less reliable. If you have a licensed copy of the original picture, save it as `frontend/public/speech-picture.png`. The app then shows it instead.
- Browsers allow the microphone only on `localhost` or on `https` addresses. On a phone that opens the app over Wi-Fi, use **Upload a recording** instead.

## Both checks (stage 8)

Under **Start a check**, the choice **Both checks** runs the MRI check, then the speech check, for the same person. The result page shows the two results side by side, each with its own sentence, accuracy and model version. One combined PDF holds both.

This is **not late fusion**: the two estimates are never added up or averaged. The thesis tested late fusion only within each kind of data, and no data set had both an MRI and a speech recording of the same people, so a combination was never tested. Instead a simple, cautious rule gives the next step (`shared/src/both.ts`):

- If **either** check found signs: "At least one check found signs worth showing to a doctor".
- If **neither** did: "Neither check found clear signs. See a doctor if you are worried".
- If the checks disagree, the page says so.
- If the speech check gave no result, failed or was skipped, only the MRI check counts, and the page offers to record again.

## How the checks work (stage 5)

`/how-it-works` explains the four thesis studies in plain words with simple charts, and needs no login. The numbers are in `frontend/src/data/studies.ts`, copied from the thesis tables. Each study has the same "Result" badge, so the studies that did not work are as easy to see as the ones that did. `/models/mri` and `/models/speech` show each model's training data, test results and limits.

## Administration (stage 5)

1. Create an account in the app as usual.
2. While `npm run dev` is running, open a second terminal in the same folder and run:
   ```
   npm run make-admin -- your@email.com
   ```
3. Log out and in again. "Administration" appears on your account page.

There you can:

- **Users:** see all accounts, and block or unblock them. A blocked person is refused at once on every device and is told that the account is blocked. Admins cannot see anyone's checks or results.
- **Models:** choose which version of each model new checks use. To add an MRI version, put its JSON file into `backend/src/model/mri/`. To add a speech version, put its file into `ml-service/model/`. Then start the app again.
- **Activity:** logins, failed logins, checks, deletions and admin actions, newest first. It never shows what was entered or found in a check. MongoDB deletes lines after one year.

`npm run make-admin -- your@email.com --remove` makes an account normal again.

## How the MRI check works

The model is the logistic regression from the thesis (`backend/src/model/mri/mri-lr-1.0.0.json`). The backend calculates it in `backend/src/services/mri.ts`, so no Python is needed. An automatic test checks that it gives the same probability as scikit-learn, to 4 decimals, on 20 test people.

The result is one of two sentences:

- an estimate of 20 in 100 or more: "We found some signs that are worth showing to a doctor"
- below that: "We found no clear signs"

In the thesis tests this cut-off found signs in about 83% of people with Alzheimer's disease, and wrongly found signs in about 17% of people without it.

To try it without a report, choose **Just try it** after "Start a check".

**Read the numbers from a report:** on the first MRI step, this button reads the volumes from a file, so they need not be typed (`shared/src/report.ts`).

- It reads a FreeSurfer `aseg.stats` file, a volume-report PDF with text in it (such as volBrain, NeuroQuant or icobrain), a `.txt` file, or a CSV file.
- Volumes in cm³ or litres are converted to mm³.
- Left and right hippocampus are added up. Age and sex are read when the report has them.
- The file is read in the browser and never uploaded.
- Every number is shown with the line it came from, so the user can compare it with the report. Anything not found stays empty for typing.

It cannot read written reports without numbers ("mild atrophy"), scanned or photographed reports, or the scan images themselves. To try it, use `frontend/public/example-report.pdf`, `example-aseg.stats` or `example-brain-volumes.csv`. All three hold invented numbers.

## Folders

| Folder | Holds |
| --- | --- |
| `frontend` | The screens (React) |
| `backend` | The API, the MRI model and the tests (Express) |
| `database` | The MongoDB collections (Mongoose) |
| `shared` | The input rules for the MRI form, used by frontend and backend |
| `ml-service` | The speech check service (Python) and the Kaggle export cell |

## Real emails

Without settings, the reset link is printed in the terminal. To send real emails from Gmail, turn on 2-step verification in your Google account, create an app password, and fill in `EMAIL_USER` and `EMAIL_PASSWORD` in `.env`.

## Checks

`npm test` runs the automatic tests. `npm run typecheck` finds mistakes in the code.

Never commit `.env`. It holds your passwords.
