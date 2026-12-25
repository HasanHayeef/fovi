# fovi — LinkedIn for creators

Videographers, photographers and drone pilots show their work, list packages and manage
a booking calendar. Audience members browse, like, comment, message and book them.

- **backend/** — Django + Django REST Framework (login keys, SQLite)
- **frontend/** — React (Vite) + React Router + Axios

## Run it

Terminal 1 — backend (http://127.0.0.1:8000):

    cd backend
    source venv/bin/activate          # first time: python3 -m venv venv && pip install -r requirements.txt
    python manage.py migrate
    python manage.py seed             # optional demo data
    python manage.py runserver

Terminal 2 — frontend (http://localhost:5173):

    cd frontend
    npm install                       # first time only
    npm run dev

Demo logins after `seed` (password `demo1234`): `viewer` (audience), `aarav` (videographer),
`sara` (photographer), `rohan` (drone pilot, defaults to unavailable).

Password reset emails aren't really sent on your own computer: the link is printed in Terminal 1.

Admin panel: `python manage.py createsuperuser`, then http://127.0.0.1:8000/admin/

## Features

| Creators | Audience |
| --- | --- |
| Sign up choosing Videographer / Photographer / Drone pilot | Sign up as audience (or browse logged out) |
| Default calendar: available all days or unavailable all days | See each creator's calendar |
| Flip single dates available/unavailable in **My studio** | Book an available date with a package |
| Short posts (up to 280 characters) with one photo | Like and comment on posts (cannot post) |
| Packages with price, hours, deliverables | Search by name/city, filter by category & free date |
| Accept / decline booking requests | Cancel own bookings |
| Message clients | Message creators |

Everyone can add a profile photo. Photos can be JPG, PNG or WebP up to 15 MB; they are shrunk on upload and
hidden data such as GPS location is removed. Tests: `python manage.py test`.

`python manage.py sample_photos` (also run by `seed`) gives the demo creators sample photos from Wikimedia Commons.
The wedding, gear and profile photos are CC0; the others are CC BY-SA 4.0 and credited in the posts.

Accepted bookings show as **booked** on the calendar and block other bookings that day.

## API overview (`/api/`)

`auth/register/`, `auth/login/`, `auth/logout/`, `auth/me/`, `auth/password/`, `auth/email/`,
`auth/forgot-password/`, `auth/reset-password/` · `creators/` (`?category=&search=&available_on=`),
`creators/<id>/calendar/?month=YYYY-MM`, `creators/me/` · `availability/`, `availability/default/` ·
`packages/` · `posts/` (`?offset=`, `<id>/like/`, `<id>/comment/`) · `bookings/` (`<id>/status/`) ·
`messages/?with=<user_id>`, `messages/conversations/` · `users/<id>/`


## Going live

`runserver` is for your own computer only. For a real site:

1. `cd frontend && VITE_API_ROOT= npm run build`
2. `cd backend && pip install -r requirements.txt && python manage.py migrate && python manage.py collectstatic`
3. Run `gunicorn fovi_backend.wsgi` in `backend/` with the settings below, behind nginx (`deploy/nginx.conf`) or your
   host's own front server. Never open gunicorn to the internet directly: slow connections can freeze it.
4. Don't run `seed` there: its demo password is written above.

| Setting | Meaning |
| --- | --- |
| `FOVI_HOSTS` | Your domain, e.g. `fovi.in` |
| `FOVI_ORIGINS` | Where the pages are, e.g. `https://fovi.in` |
| `FOVI_PROXIES` | How many front servers sit before gunicorn. Usually `1`. Needed for HTTPS and for telling visitors apart |
| `FOVI_EMAIL_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_FROM` | Your email service (SMTP), for password resets, e.g. `FOVI_EMAIL_HOST=smtp.example.com`. Port defaults to 587. `FOVI_EMAIL_SECURITY=ssl` for port 465 |
| `FOVI_WORKERS` | Server processes. Defaults to one per processor core; more cores means faster logins in a rush |
| `FOVI_SECRET_KEY` | Optional. Otherwise one is made in `backend/.secret_key`. Keep it private |

## Security

- Passwords: at least 8 characters, no common ones. 10 wrong tries on an account lock it for that address for 15 minutes,
  on the admin page too.
- A reset link goes only to the email saved on the account, works once and lasts an hour. Changing the email or password
  needs the current password. A new password logs out every other device.
- Logins last 30 days, end on log out, and are stored as fingerprints only.
- Everything people send has a size limit and a speed limit (`core/limits.py`).
- Photos are re-saved from scratch, so nothing hidden in the file survives.
- One accepted booking per creator per day, enforced by the database. The agreed package price is kept with the booking.
- People can message creators, and anyone who booked or messaged them. Other accounts can't be looked up.

Back up with `sqlite3 backend/db.sqlite3 ".backup my-copy.sqlite3"` (copying the file alone can miss recent changes),
plus the `backend/media` folder.
