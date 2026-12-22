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

The login is `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the `.env` file. Only a hash of the password is stored in the database. To change the login, edit the file and restart the server. Every old session then ends.

A login lasts one hour, or until the browser is closed. The access token lasts one minute and is renewed in the background, but never beyond that hour. After it, the email and password are needed again.

## Put it online with Vercel

1. In MongoDB Atlas, choose a **new database name** for `DATABASE_URL`, such as `.../portfolio_v2`. The old data then stays untouched. Under Network Access, allow `0.0.0.0/0`, because Vercel has no fixed address.
2. Create the Vercel project from this folder and add the variables of `.env.example` in its settings. Use new values for the password and the secrets, not the ones from your computer.
   - `CLIENT_URLS`: the address of the live website
   - `PROXY_SECRET`: a random text, the same as `API_PROXY_SECRET` on the website
   - the three Cloudinary keys, for uploading images
   - Leave out `PORT`.
3. Fill the new database once, from your computer. In PowerShell:
   ```powershell
   $env:DATABASE_URL="mongodb+srv://..."; npm run seed; Remove-Item Env:DATABASE_URL
   ```
4. Open `https://<your-api>/api/content`. It should show the content.
5. In the website's Vercel project, set `NEXT_PUBLIC_BASE_API` to `https://<your-api>/api` and `API_PROXY_SECRET`, then deploy the website.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the server and restarts it after each change |
| `npm run seed` | Adds the starting content, and skips anything that already has content |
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
| `/project`, `/blog`, `/research`, `/skill-group`, `/education`, `/experience`, `/award`, `/leadership`, `/language` | The lists. Each can add, edit, reorder, delete and restore |
| `/image` | Uploads an image, such as a skill icon |
| `/auth/login`, `/auth/refresh-token`, `/auth/logout`, `/auth/me` | The login. Five wrong tries block an address for 15 minutes |

To add a new kind of list, add an entry in `src/app/modules/content/contentTypes.ts`.
