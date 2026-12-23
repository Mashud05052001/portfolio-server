# Portfolio API

The backend of my portfolio website. It stores all the content and lets only me change it, through the dashboard at `/add-info` on the website.

**Built with** Node.js, Express.js, TypeScript, MongoDB (Mongoose), Zod and Cloudinary.

## Run it on your computer

You need Node.js 20.19 or newer and a MongoDB database.

```bash
npm install
cp .env.example .env     # then fill it in
npm run seed             # adds the starting content to an empty database
npm run dev              # http://localhost:5000
```

Start the website as well and open http://localhost:3000/add-info.

The login is `ADMIN_EMAIL` and a password whose hash is in `ADMIN_PASSWORD_HASH`. The password itself is saved nowhere. To change it, use "Forgot password?" on the login page. The new hash is then kept in the database. Without access to the email account, change it in the settings instead, which always wins:

1. Run `npm run hash-password`, type the new password and copy the hash.
2. Put it in the `.env` file and restart the server. On Vercel, change `ADMIN_PASSWORD_HASH` in the settings and redeploy.

Every old session then ends.

A login has two steps: the email and password, then a code from an email to `ADMIN_EMAIL`. The code works for one minute. So the login needs `CONTACT_EMAIL_USER` and `CONTACT_EMAIL_APP_PASSWORD`. On your own computer you can leave them empty, and the emails appear in the terminal.

A login lasts one hour, or until the browser is closed. The access token lasts one minute and is renewed in the background, but never beyond that hour. After it, both steps are needed again.

## Put it online with Vercel

1. In MongoDB Atlas, choose a **new database name** for `DATABASE_URL`, such as `.../portfolio_v2`. The old data then stays untouched. Under Network Access, allow `0.0.0.0/0`, because Vercel has no fixed address.
2. Create the Vercel project from this folder and add the variables of `.env.example` in its settings. Use new values for the password and the secrets, not the ones from your computer.
   - `CLIENT_URLS`: the address of the live website
   - `PROXY_SECRET`: a random text, the same as `API_PROXY_SECRET` on the website
   - `CONTACT_EMAIL_USER` and `CONTACT_EMAIL_APP_PASSWORD`: the Gmail account that sends the emails. Without them nobody can log in
   - `CRON_SECRET`: another random text. Vercel uses it to start the daily backup
   - the three Cloudinary keys, for images and backups
   - Leave out `PORT`.
3. Fill the new database once, from your computer. In PowerShell:
   ```powershell
   $env:DATABASE_URL="mongodb+srv://..."; npm run seed; Remove-Item Env:DATABASE_URL
   ```
4. Open `https://<your-api>/api/content`. It should show the content.
5. In the website's Vercel project, set `NEXT_PUBLIC_BASE_API` to `https://<your-api>/api` and `API_PROXY_SECRET`, then deploy the website.

## Limits and protection

| What | Limit |
| --- | --- |
| Contact messages | 2 per hour from one device, 5 per hour from one address, 40 per day in total |
| Login | 5 tries in 15 minutes from one address, 30 per hour in total. Browsers that logged in before are left out of the total, so nobody can lock the admin out |
| Login code | 3 tries within one minute, only in the browser that asked for it |
| Links for a new password | 3 per hour for one address, 20 per day in total |
| All requests | 200 per minute from one address |

Every request that changes something, or reads messages or backups, must carry a token with the email of the admin. Anything else is refused, and the dashboard logs out.

## Backups

Once a day (about 2 am in Bangladesh) all content and the resume are saved as a private file in Cloudinary. The newest 30 are kept. The dashboard lists them under **Backups**, where they can also be made and restored by hand. Contact messages are not in them.

The same daily run deletes uploaded images that no content has used for more than a month.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the server and restarts it after each change |
| `npm run seed` | Adds the starting content, and skips anything that already has content |
| `npm run hash-password` | Makes the hash of a new admin password |
| `npm test` | Runs the tests in their own database, `portfolio_api_test` |
| `npm run typecheck` and `npm run lint` | Check the code |
| `npm run build` and `npm start` | For a normal server instead of Vercel |

## Addresses

Everything starts with `/api`. Reading is public, changing needs a login.

| Address | What it is |
| --- | --- |
| `GET /content` | Everything the website shows, in one request |
| `/profile`, `/profile/photo`, `/profile/resume` | Name, texts, contact details, photo and resume |
| `/section` | Order, titles and visibility of the homepage sections |
| `/project`, `/blog`, `/research`, `/skill-group`, `/education`, `/experience`, `/award`, `/leadership`, `/language` | The lists. Each can add, edit, reorder, delete, restore and delete forever |
| `/contact` | Takes contact messages from the website, and lists them for the admin |
| `/backup`, `/backup/restore` | The backups |
| `/image` | Uploads an image, such as a skill icon |
| `/auth/login`, `/auth/login/confirm`, `/auth/refresh-token`, `/auth/logout`, `/auth/me` | The login. Five wrong tries block an address for 15 minutes |
| `/auth/forgot-password`, `/auth/reset-password` | A new password by email |

To add a new kind of list, add an entry in `src/app/modules/content/contentTypes.ts`.
