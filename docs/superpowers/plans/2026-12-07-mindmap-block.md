# Mindmap block plan
- [x] Extend note schema with validated mindmap tree data; test valid, cyclic, orphan and duplicate nodes plus API persistence.
- [x] Convert approved demo into embedded mindmap editor; integrate slash menu, drag order, unified autosave and save indicators.
- [x] Verify real editor creation/edit/reorder/save/reopen with isolated data, run tests/lint/build, update Mac app.

Validation: 33 tests pass; typecheck, targeted lint and production build pass. Electron integration created text, image and mindmap, edited child node, reordered blocks, saved and reopened; all three persisted in the correct order. Isolated /tmp data only.
