# ETA

Website and management system of the Exploratory Training Academy: public site, admissions,
classes, assignments, quizzes, attendance, grades, certificates, fees and messages.

Students, guardians, teachers and office staff each sign in to their own pages. The public,
student and guardian pages are in English, Bangla and Arabic; teacher and office pages are in
English.

Live site: <https://eta-web-omega.vercel.app>

## Contents

- [Screenshots](#screenshots)
  - [Home page](#home-page)
  - [Inside the app](#inside-the-app)
  - [On a phone, in three languages](#on-a-phone-in-three-languages)
- [Layout](#layout)
- [Run it locally](#run-it-locally)
- [Check a change](#check-a-change)
- [Deploy](#deploy)
- [License](#license)

## Screenshots

### Home page

| Light | Dark |
| :---: | :---: |
| ![Home page, light theme](./docs/screenshots/home-light.png) | ![Home page, dark theme](./docs/screenshots/home-dark.png) |

### Inside the app

Names, classes and amounts in these pictures are sample data.

**Student**

| Light | Dark |
| :---: | :---: |
| ![Student page, light theme](./docs/screenshots/student-light.png) | ![Student page, dark theme](./docs/screenshots/student-dark.png) |

**Guardian**

| Light | Dark |
| :---: | :---: |
| ![Guardian page, light theme](./docs/screenshots/guardian-light.png) | ![Guardian page, dark theme](./docs/screenshots/guardian-dark.png) |

**Teacher**

| Light | Dark |
| :---: | :---: |
| ![Teacher page, light theme](./docs/screenshots/teacher-light.png) | ![Teacher page, dark theme](./docs/screenshots/teacher-dark.png) |

**Office**

| Light | Dark |
| :---: | :---: |
| ![Office page, light theme](./docs/screenshots/office-light.png) | ![Office page, dark theme](./docs/screenshots/office-dark.png) |

**Fees and payments**

| Light | Dark |
| :---: | :---: |
| ![Fees and payments page, light theme](./docs/screenshots/fees-light.png) | ![Fees and payments page, dark theme](./docs/screenshots/fees-dark.png) |

**Calendar**

| Light | Dark |
| :---: | :---: |
| ![Calendar page, light theme](./docs/screenshots/calendar-light.png) | ![Calendar page, dark theme](./docs/screenshots/calendar-dark.png) |

### On a phone, in three languages

| English | বাংলা | العربية |
| :---: | :---: | :---: |
| ![Home page on a phone in English](./docs/screenshots/phone-en.png) | ![Home page on a phone in Bangla](./docs/screenshots/phone-bn.png) | ![Home page on a phone in Arabic](./docs/screenshots/phone-ar.png) |

## Layout

| Folder                | What it holds                                                          |
| :-------------------- | :--------------------------------------------------------------------- |
| `apps/web`            | Website: Next.js 16, React 19, Tailwind CSS 4                          |
| `apps/api`            | API: Express 4, Mongoose 9, Firebase Admin                             |
| `packages/types`      | Types shared by both                                                   |
| `packages/validation` | Zod schemas for every request                                          |
| `packages/config`     | Roles and permissions ([`rbac.ts`](./packages/config/src/rbac.ts)), grading scales |
| `packages/utils`      | Small helpers                                                          |
| `docs`                | Product requirements                                                   |

## Run it locally

You need Node.js 22 or newer, pnpm 9, a MongoDB replica set (an Atlas cluster is one) and a
Firebase project with email/password and Google sign-in turned on.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Fill in both files before `pnpm dev`; every setting is explained inside them. For local work set
`NODE_ENV=development` and `FRONTEND_URL=http://localhost:3000` for the API, and
`NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1` for the website.

The website opens at <http://localhost:3000>. The API answers at
<http://localhost:5000/api/v1/health>.

To create the first super admin, put your address in `SUPER_ADMIN_BOOTSTRAP_EMAIL`, sign in with
it, verify the email, then clear the setting. Everyone else starts as a visitor and gets a role
from the office under People, or by being enrolled.

## Check a change

```bash
pnpm lint
pnpm type-check
pnpm test
pnpm build
pnpm --filter @eta/web test:e2e
```

`pnpm test` includes integration tests that download and run a temporary MongoDB. The browser
tests start the website themselves and need Google Chrome.

## Deploy

The website runs on Vercel, which deploys every push to `main` through its GitHub connection. It
does not wait for the CI checks, so merge a pull request only when they pass. Set the values of
`apps/web/.env.example` in the Vercel project, for the Production environment too: the production
build stops if a required one is missing.

The API runs on Vercel as a second project with `apps/api` as its root directory. Vercel starts it
from [`index.js`](./apps/api/index.js), which loads the bundled build. Give it the values of
`apps/api/.env.example`, with `AI_PROVIDER` set to `openai` or `disabled`.

- On Vercel nothing publishes scheduled announcements, closes quizzes or marks late invoices by
  itself. Set `CRON_SECRET` and have a scheduler send `POST /api/v1/cron/run` every minute with
  `Authorization: Bearer <CRON_SECRET>`.
- The API is also a normal Node.js server that does those jobs itself. To host it elsewhere, run
  one copy of the image built from the repository root:
  `docker build -f apps/api/Dockerfile -t eta-api .`
- Add the website's domain to `FRONTEND_URL` and to the authorized domains in Firebase.
- Early versions filled the database with invented website content. To list it, and then remove
  it, run:

```bash
pnpm --filter @eta/api content:clean
pnpm --filter @eta/api content:clean --apply
```

## License

Copyright © 2026 Exploratory Training Academy. All rights reserved.
