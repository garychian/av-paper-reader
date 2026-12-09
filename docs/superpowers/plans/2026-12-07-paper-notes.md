# Paper notes implementation plan
Goal: integrate approved block editor under full text with durable text and images.
- [x] Add validation and local storage API; test persistence, isolation and conflict detection.
- [x] Adapt approved editor to API and embed after FullTextReader; verify no demo content or browser-only storage remains.
- [x] Test real UI save/reopen and image loading, lint/type/build, package and replace Mac app.

Verified: 32 tests passed; TypeScript and ESLint passed; production build and Mac package succeeded. Electron saved text plus uploaded image, reopened with image intact, and confirmed iframe under full text with stable 392px height. Test data used isolated /tmp/paper-notes-e2e only.
