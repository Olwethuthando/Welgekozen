# Welgekozen Country Lodge – website

Public website, online reservations, guest accounts and an admin panel.

## Put it on GitHub Pages

1. Create a new repository on GitHub, for example `welgekozen`.
2. Upload **everything in this folder** (keep the folders `css`, `js`, `img`, `media` and `fonts`).
3. Go to **Settings → Pages**. Under "Build and deployment", choose **Deploy from a branch**, then branch **main** and folder **/ (root)**. Click **Save**.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/welgekozen/`.

## Pages

| Page | What it's for |
|---|---|
| `index.html` | Home: hero with availability check, room cards, days out, facilities |
| `rooms.html` | All three room types with photo galleries, prices and house rules |
| `day-visits.html` | Day visits and picnics, with prices and how reservations work |
| `events.html` | Glass Hall (with the venue video) and the events room |
| `dining.html` | Breakfast and the lounge bar |
| `gallery.html` | Photo gallery with filters |
| `contact.html` | Google map, driving directions (Google Maps, Waze, Apple Maps), contact details and a message form |
| `book.html` | All bookings: day visit, picnic, stay, events room, Glass Hall, enquiry. Links like `book.html?type=stay&room=exec` open the right form |
| `policies.html` | House rules, bookings and cancellations, privacy (POPIA), accessibility |
| `account.html` | Guest login, my bookings, change password, look up a booking |
| `admin.html` | Staff panel (linked as "Staff login" in the footer) |

## Map pin

The map searches for the address in `js/config.js` (`mapQuery`). If the pin doesn't land exactly on the lodge, open Google Maps, right-click the lodge entrance, copy the coordinates (for example `-27.0071, 30.7988`) and paste them into `mapQuery`.

## First admin login

- Username: `admin`
- Starter password: `Welgekozen2026`

You must choose a new password on first login (at least 10 characters).

## Rules built in

- Day visits: maximum **20 people per day**, R120 per adult and R80 per child. Picnics and small events: maximum **25 per day**, priced per person.
- The Glass Hall takes one event per day. The events room takes one booking per day each for indoor and outdoor.
- Rooms: availability is checked night by night against the number of rooms of each type.
- Pending and approved bookings both hold space. Declined and cancelled bookings free it up again.
- Payment always happens on site. The website only takes reservations.
- Events room and hall bookings show the status "Awaiting call" until the admin confirms them.
- Admin can turn on "confirm day visits instantly" under Prices & settings.
- **Prices, capacities, number of rooms and the enquiry email** can all be changed under Admin → Prices & settings.

## Security

- Passwords are hashed with PBKDF2-SHA256 (150,000 rounds, random salt). Nobody can read them.
- Guest accounts lock after 3 wrong passwords, and the admin unlocks them under Guest accounts.
- Admin login locks for 15 minutes after 3 wrong passwords.
- Admin sessions end after 30 minutes without activity.
- All input is checked and cleaned, and nothing typed by visitors is ever inserted as HTML.
- A Content Security Policy blocks outside scripts. Hidden spam traps and a submit timer guard the forms.
- Fonts are self-hosted, so the site loads nothing from Google.

## Emails

Enquiries and new booking requests are emailed through **FormSubmit** (formsubmit.co) to the enquiry email set in admin (now `info@welgekozencountrylodge.co.za`).
**The very first message triggers an activation email from FormSubmit to that address. Click "Activate" once.** After that, every enquiry arrives.
To change the address, update it in Admin → Prices & settings and activate the new address the same way.

## Important: this is the preview version

GitHub Pages can only host static files, with no server or database. In this preview, **bookings are saved in the browser of whoever makes them**.
That's fine for showing the lodge how everything works, but a booking made on a guest's phone **won't appear** in the admin panel on the office computer.

For live hosting, `js/store.js` is the only file that changes. Its functions get pointed at a small server API (PHP + MySQL runs on most South African hosts), with the same password hashing, lockouts and validation enforced on the server. The pages and design stay exactly as they are.

## Editing contact details

Open `js/config.js` to change the phone number, email, address, check-in/out times and day-visit hours.

## Replacing photos or the video

Put new photos in `img/` using the same file names, or edit the lists at the top of `js/site.js`.
The hall video is `media/venue-tour.mp4`, with the TikTok watermark and caption removed.
