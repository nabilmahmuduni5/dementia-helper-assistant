# Dementia Helper Assistant

Helps people look for signs of dementia and decide when to see a doctor. It never gives a diagnosis.

Stage 1, ready: accounts. Planned: speech check, MRI check.

| What works | Requirement |
| --- | --- |
| Create an account with name, email and a password of at least 10 characters | FR-01 |
| Log in and out on several devices at the same time | FR-02 |
| Safety notice at first login, with the date it was accepted | FR-03 |
| New password by email | FR-04 |
| Delete the account with all its cases | FR-05 |

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer. In this folder:

```
npm install
npm run dev
```

Open <http://localhost:5173>. To stop, press `Ctrl + C`.

On your phone: use the same Wi-Fi and open the "Network" address from the terminal.

The first start downloads a small test database, which can take a few minutes. Accounts are kept in the folder `.localdb`.

## Folders

| Folder | Holds |
| --- | --- |
| `frontend` | The screens (React) |
| `backend` | Login, passwords, emails (Express) |
| `database` | The MongoDB collections |

## Real emails

Without settings, the reset link is printed in the terminal. To send real emails from Gmail, turn on 2-step verification in your Google account, create an app password, and fill in `EMAIL_USER` and `EMAIL_PASSWORD` in `.env`.

## Online database

Paste a MongoDB Atlas connection string after `MONGODB_URI=` in `.env`.

## Checks

`npm test` runs the automatic tests. `npm run typecheck` finds mistakes in the code.

Never commit `.env`. It holds your passwords.
