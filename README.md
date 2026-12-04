# CA Project Reviews

Project review site for the Department of Computer Applications, VFSTR. It's built the same way as the Activity Calendar: Vercel serverless functions, a Neon Postgres database, and a single `public/index.html`.

- **Students and visitors** open the link and see everything without signing in: the review schedule, each team's review status, and the Google Drive link for each project once it's complete.
- **Coordinators** click **Sign in to edit** and enter the login ID, the password and their name. The name is recorded against every change. Coordinators add everything; students add nothing.

## What's on the site

| Tab | What it shows |
|---|---|
| **Reviews** | Review 1–4 with dates, focus, a countdown, and how many teams have been reviewed. Click a review to see every team. Coordinators set status (Reviewed / Absent / Re-review needed) straight from the list. |
| **Calendar** | The full semester week grid from the academic calendar: reviews, FAs, exams, holidays and events. Coordinators can change dates, remove an entry, restore it, or add a new one. |
| **Projects** | Every team: number, title, domain, guide, students, a square per review, and the project files link. You can search by name or reg. no. and filter by guide or domain. |
| **Report** | A printable summary with review status and project links for every team. Use **Print / Save as PDF**. |

The coordinator-only parts are review remarks and project notes. They're never sent to the browser unless the user is signed in.

## Deploy (same steps as the Activity Calendar)

1. Push this folder to a new GitHub repo named `ca-project-reviews`.
2. In Vercel, use **Add New → Project** and import the repo. Leave Framework as "Other". Add two environment variables: `EDIT_USER` (the login ID) and `EDIT_CODE` (the password). Type the real values into Vercel only — never into this repo. Then click **Create Project**. Expect an error banner on first open, because there's no database yet.
3. Go to account-level **Storage → Create Database → Neon** (free plan, Mumbai or Singapore). Click **Connect Project** and choose `ca-project-reviews`. In the prefix box type **`DATABASE`** so the variable comes out as `DATABASE_URL`.
4. Check **Settings → Environment Variables**. You should see `DATABASE_URL`, `EDIT_USER` and `EDIT_CODE`.
5. Go to **Deployments**, open the newest one, choose **⋯ → Redeploy**, and open the site.

The tables are created automatically on the first request.

## Changing the login

Go to **Settings → Environment Variables**, edit `EDIT_USER` or `EDIT_CODE`, then redeploy. Nothing in the code changes.

## Adding the teams

Sign in, open **Projects**, and click **Import from Excel**. Copy the rows from Excel and paste them in. The columns are:

```
Team no | Project title | Domain | Guide | Reg no | Student name
```

Put one student per row and repeat the team number on each row. Rows with the same team number become one project. **Download blank template** gives you a ready-made sheet. To add a single team, use **Add project**.

When a project is complete, open it, click **Edit project**, paste the Google Drive folder link into *Project files*, and save. Set the folder to *Anyone with the link can view*.

## Adding another semester or batch

The schedules live in the `TERMS` array near the top of the script in `public/index.html`. Each entry gets its own tab. Send the next academic calendar workbook to have it converted, then push. Projects and reviews that are already in the database aren't touched.

## Looking at the data directly (Neon SQL editor)

```sql
SELECT * FROM projects ORDER BY term, team_no;
SELECT * FROM review_status ORDER BY updated_at DESC;
SELECT * FROM event_edits ORDER BY updated_at DESC;
```

## Files

```
public/index.html   the whole site
api/_db.js          database connection + table setup
api/records.js      GET  /api/records?term=...
api/login.js        POST /api/login  (checks EDIT_CODE)
api/save.js         POST /api/save   (projects, review status, calendar changes)
```
