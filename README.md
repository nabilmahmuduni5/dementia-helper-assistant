# Dementia Helper Assistant

Helps people look for signs of dementia and decide when to see a doctor. It never gives a diagnosis.

| Stage | What works | Requirements |
| --- | --- | --- |
| 1 | Accounts: register, log in on several devices, safety notice, new password by email, delete account | FR-01 to FR-05 |
| 2 | MRI check: who the check is for, a three-step form, the result in plain words, history, CSV file | FR-06 to FR-15 |

Planned: speech check, PDF report, "How it works" page.

## Start on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

1. Install MongoDB Community Server (see below). It is optional, but then you can see your data.
2. In this folder, run:

```
npm install
npm run dev
```

3. **Wait until the terminal says `READY`**, then open <http://localhost:5173>.
4. To stop, press `Ctrl + C`.

On your phone: use the same Wi-Fi and open the "Network" address that the terminal shows.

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
| `checks` | The numbers entered, the result and the model version |

### MongoDB Atlas (online)

1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) with a database user.
2. Under Network Access, add your current IP address.
3. Press Connect, choose Drivers, and copy the connection string.
4. Paste it after `MONGODB_URI=` in `.env`, with your password in it, and run `npm run dev` again.

## How the MRI check works

The model is the logistic regression from the thesis (`backend/src/model/mri-model.json`). The backend calculates it in `backend/src/services/mri.ts`, so no Python is needed. An automatic test checks that it gives the same probability as scikit-learn, to 4 decimals, on 20 test people.

The result is one of two sentences:

- an estimate of 20 in 100 or more: "We found some signs that are worth showing to a doctor"
- below that: "We found no clear signs"

In the thesis tests this cut-off found signs in about 83% of people with Alzheimer's disease, and wrongly found signs in about 17% of people without it.

To try it without a report, choose **Just try it** after "Start a check". `frontend/public/example-brain-volumes.csv` shows the CSV pattern.

## Folders

| Folder | Holds |
| --- | --- |
| `frontend` | The screens (React) |
| `backend` | The API, the MRI model and the tests (Express) |
| `database` | The MongoDB collections (Mongoose) |
| `shared` | The input rules for the MRI form, used by frontend and backend |

## Real emails

Without settings, the reset link is printed in the terminal. To send real emails from Gmail, turn on 2-step verification in your Google account, create an app password, and fill in `EMAIL_USER` and `EMAIL_PASSWORD` in `.env`.

## Checks

`npm test` runs the automatic tests. `npm run typecheck` finds mistakes in the code.

Never commit `.env`. It holds your passwords.
