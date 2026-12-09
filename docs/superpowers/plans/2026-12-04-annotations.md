# PDF Annotations Implementation Plan
Goal: durable PDF text highlights, underlines and editable notes.
Architecture: PDF.js text selection + normalized overlay rectangles; atomic local JSON records scoped by document fingerprint.
- [x] Test coordinate normalization and annotation validation; implement shared schema.
- [x] Add same-origin, bounded local annotation CRUD API with atomic writes.
- [x] Add text layer, selection actions, overlays and editable list to PDF reader.
- [x] Run type/lint/tests, production build and real Electron verification; replace Mac app.

Validation: 30 tests passed; TypeScript and targeted ESLint passed; production Mac build passed. Isolated Electron test selected text, saved a highlight (HTTP 200), confirmed zoom anchoring, and reopened a fresh window with matching text/overlay bounds.
