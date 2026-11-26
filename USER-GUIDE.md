# User guide

Everything you need to run your portfolio, no coding required.

## 1. Open the website

1. Unzip `mahfuz-portfolio.zip` somewhere you'll keep it, e.g. `Documents/mahfuz-portfolio`.
2. Open the folder and double-click **index.html**. If it opens in Safari, right-click it → **Open With → Google Chrome** (or Microsoft Edge).

You'll see your portfolio with six projects labelled **Sample**. Those are placeholders; you'll replace them with your own work.

## 2. Open the dashboard and log in

1. In the same folder, open **admin.html** with Chrome (right-click → Open With → Google Chrome).
2. **First time:** choose a password (at least 8 characters) and type it twice. Save it in your password manager.
3. **Next times:** type the password and click **Log in**. You stay logged in until you close the browser.
4. **Log out:** bottom of the left menu.
5. **Forgot the password?** Click **Forgot your password?**, type `RESET`, and choose a new one. Your website content is kept.

> The login keeps casual visitors out on this computer, but it isn't real security. See README.md → "Security of the login".

## 3. Add a new project (your newest edit)

1. **Projects → Add new project**.
2. Under **Video & thumbnail**, next to *Project video*, click **Upload** and choose your MP4 (MOV and WebM also work).
   - The duration and shape (vertical/horizontal) fill in automatically.
   - A frame from the video becomes the thumbnail automatically.
3. Want a custom thumbnail? Next to *Thumbnail*, click **Upload** and pick an image.
4. Type the **Project title**, choose a **Category**, and add a short **Description**.
5. Optional: *The goal*, *What I did* (one point per line), *Result* (only real numbers).
6. Optional: switch on **Featured project** (shown large at the top) or **Show in the hero** (plays in the first screen).
7. Click **Save & publish**. Open the website (or refresh it) and your project is there.

Not ready yet? Click **Save draft** instead. Drafts don't appear on the website.

## 4. Edit, reorder, unpublish or delete projects

**Projects** lists everything in the same order as the website.

- **↑ ↓** moves a project up or down.
- **Edit** changes anything.
- **Publish / Unpublish** shows or hides it on the website.
- **Duplicate** makes a draft copy.
- **Delete** removes it (the video stays in your Media library).
- **Remove sample projects** deletes the placeholders once you've added your own.
- **Categories** (right side): add, rename, reorder or delete the filter buttons above your work.

To see drafts on the website before publishing, use **Preview with drafts** in the left menu.

## 5. Images and videos: Media library

**Media library** holds every file you've uploaded.

- **Upload files**, or drag files onto the page.
- Click a file to:
  - rename it
  - add a description (helps Google and screen readers)
  - **Replace** it (the new file appears everywhere the old one was used)
  - **Delete** it. You're warned first if it's still used somewhere.

## 6. Profile photo, headline, About me, buttons

**Page text** has a tab for each part of the website:

| Tab | What you change |
|---|---|
| Hero | Headline, introduction, button text and links |
| Showreel | Showreel video, poster, title |
| Selected work | Section title, filter label, text under the grid |
| Services (heading) | Section title and the "Every edit includes" label |
| About me | **Profile photo**, statement, introduction, philosophy, skills, software |
| Process (heading) | Section title, the line under the steps, button |
| Testimonials (heading) | Section title |
| Contact | Title, invitation text, project types in the form, button texts |
| Navigation | Menu links and the gold button |
| Footer | Large name and tagline |

Click **Save changes** after editing a tab.

**Tips:**
- Put `*asterisks*` around a word to make it gold, e.g. `I edit videos that keep people *watching.*`
- Text in `[square brackets]` shows as an underlined reminder, e.g. `[turnaround time]`. Replace these with real details.
- Button links can be a section (`#contact`, `#work`) or a full link (`https://calendly.com/you`).

## 7. Services, Process and Testimonials

Each has its own page in the left menu. **Add**, **Edit**, **↑ ↓** to reorder, **Hide/Show**, **Delete**.

- **Services:** choose *Main service* (large row) or *Included in every edit* (short list).
- **Testimonials:** real client words only. The section appears on the website once one is visible.

## 8. Show, hide and reorder sections

**Sections**: switch sections on or off and move them with ↑ ↓. Hidden sections keep their content, so you can switch them back on any time.

## 9. Contact details, social links, logo, SEO

**Settings**:
- website name, logo and favicon
- SEO title and description
- contact email (the contact form uses it)
- booking link (Calendly or Cal.com)
- WhatsApp
- Instagram, LinkedIn and YouTube
- copyright text and time zone

## 10. Back up your work (do this regularly)

Your dashboard data lives **only in this browser on this computer**. Clearing browser data deletes it.

- **Backup & publish → Download backup** saves one ZIP with everything (projects, drafts, text, all uploaded files). Keep it on Google Drive or an external drive.
- **Restore from backup** puts a backup back, for example on a new computer or in another browser.
- **Overview → Ask browser to keep data permanently** makes accidental deletion less likely.

## 11. Put your changes online for visitors

Visitors on other devices see only what you **export for publishing**.

1. **Backup & publish → Export for publishing**. A ZIP downloads.
2. Unzip it **into your `mahfuz-portfolio` folder**. When asked, choose **Replace** (it updates `data/site-data.js` and adds `assets/uploads/`).
3. Go to **app.netlify.com/drop** and drag the whole `mahfuz-portfolio` folder onto the page. Netlify gives you a live link; you can connect your own domain later.
4. Every time you change something, repeat steps 1–3. On Netlify, use **Deploys → drag the folder again** on the same site to keep the same address.

Tip: before uploading, you may remove `admin.html`, `login.html` and `js/admin.js` from the upload copy. You manage the site from your computer anyway.

## Troubleshooting

| Problem | Fix |
|---|---|
| The website looks empty or old after editing | Refresh the page. Make sure you opened it in the same browser as the dashboard. |
| A video won't play | Export it as MP4 (H.264). Some MOV files don't play in every browser. |
| "The browser ran out of storage space" | Delete unused videos in the Media library, or free disk space. |
| My changes aren't on the live site | Export for publishing and upload again (section 11). |
| I see "You're seeing this browser's copy" | That's normal on your own computer: it reminds you that visitors see the exported version. |
| Using Safari or Firefox for the dashboard | Open the site from a web address (e.g. your Netlify link) instead of a local file, or use Chrome/Edge locally. |
