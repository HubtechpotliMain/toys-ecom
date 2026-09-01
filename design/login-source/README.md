# Login artwork — source plates

The originals the brand supplied for the sign-in screens (~1.24 MB each).

They live here rather than in `apps/*/public/` because anything under `public/`
is served and shipped with every deploy, and these are build inputs, not
runtime assets — they were also duplicated byte-for-byte across both apps.

What actually ships is the optimised pair generated from them, committed at
`apps/web/public/login/` and `apps/admin/public/login/`:

| output              | from              | size   |
| ------------------- | ----------------- | ------ |
| `login-desktop.avif`| login-desktop.png | ~28 KB |
| `login-desktop.webp`| login-desktop.png | ~39 KB |
| `login-mobile.avif` | login-mobile.png  | ~25 KB |
| `login-mobile.webp` | login-mobile.png  | ~36 KB |

To regenerate after replacing a plate (sharp ships with Next):

```bash
node scripts/build-login-art.mjs
```
