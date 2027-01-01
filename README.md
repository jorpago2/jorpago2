# Dr. Jorge Parra — personal website

Static migration of `jorpago2.blogs.uv.es`, prepared for publication at
`https://www.uv.es/jorpago2/`.

## Update and build

```text
pnpm build    # create publish/jorpago2
pnpm test     # verify links, images, metadata and routes
pnpm test:uv  # test both layouts in temporary folders, without an upload
```

The UV build and its tests share the versioned [layout setting](scripts/site/uv-layout.json).
It is set to `firma`. The [Firma rehearsal](preview/README.md#ensayo-local-de-las-direcciones-de-la-uv)
can run with either layout selected. Firma uses Playwright to render the social images.
If there is no compatible browser installed, run `pnpm exec playwright install chromium`.
The weekly importer, publication commands and remote directory are the same for both layouts.

Upload the contents of `publish/jorpago2/` to the UV web directory assigned to
`/jorpago2/`. The site does not require a database, PHP or cookies.

## Deploy to the UV

Install the SFTP dependency once:

```powershell
py -m pip install --user paramiko==4.0.0
```

Then build, test, back up, publish and verify the website with:

```powershell
py scripts/deploy_uv.py
```

The command reads the `UV disco SFTP` credential from Windows Credential Manager;
the password is never stored in the repository or printed in the terminal.

GitHub Pages is an unindexed preview built with `SITE_PREVIEW=true`. Keep that
variable unset for a UV build or deployment. The GitHub workflow sets it for its own job.

Enabled languages are declared in `content/locales.json`. Shared interface text
lives in `content/i18n/<locale>.json`; page metadata and HTML fragments live in
`content/pages/<locale>/`. Publications, courses, supervised projects and curated
resources are maintained once in `content/data/` and rendered into every language.
The [Firma styles and templates](preview/README.md) live in `preview/`.
The classic layout uses `src/style.css`.
Unused WordPress media is retained in `archive/wordpress-media/` and is not published.
