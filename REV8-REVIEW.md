# C3D Command Center — Rev8 V01

Prepared from Rev7 V04 at commit ff59f14. This update is prepared locally; it has not been published or tested on Chuck's tablet.

## Included

- Tap saved product or Vinted photographs to open a read-only viewer. Browse multiple photos, zoom, pan, and close without clearing the current entry. Touch handlers support pinch and swipe; physical tablet testing remains required.
- Find by Photo accepts a new camera photo, an existing image, or the current entry photograph. It compares every saved photograph in inventory, Vinted, or both, entirely on-device. Results are ranked visual similarities, not confirmed product identities. Colors and backgrounds affect accuracy. Selecting an item asks before replacing an unfinished entry.
- Merge Duplicate Products keeps a selected primary SKU and preserves alternate SKUs, descriptions, and all photographs. Search and barcode input resolve alternate codes to the primary active product. Existing sales records are retained unchanged. New labels requested with an alternate SKU use the primary SKU.
- Merge review requires a physical count for every recorded location and explicit acknowledgment. Default counts use the larger of the two counts; verified separate stock must be entered deliberately. The duplicate is retained as an archived record, with zero stock, rather than deleted.
- Merge history supports undo while the affected products and stock remain unchanged. Later edits or stock movements block undo. Merges and removals use one transaction and validate current records under the database write lock.
- Remove Stock / Damage / Loss takes a positive quantity, location, reason, and optional notes. Damage/loss records the saved unit cost at removal. Count correction records zero damage loss; missing costs are flagged as unknown. Product detail edits must be saved before a removal.
- Reports include removal quantities, cost loss, reasons, notes, CSV export, and merge history. Full backups include archived records and all new audit history.
- Existing supplier suggestions, thumbnail selection, photo add/remove/reorder, currency display, Vinted author/condition, and owner-to-bin mapping remain in place.
- The live single-file application preserves the exact Rev7 database name and version. The service worker caches Rev8 and the isolated test page, using the actual deployed folder path.

## Tablet validation and release

1. In the usual Command Center shortcut, export **Full backup with photos**. Preserve the original JSON.
2. Publish only `C3D_Rev8_Isolated_TEST.html` to the existing repository for the first device check. Its database is `C3DInventoryRev8IsolatedTest20261201`, separate from live data. Do not replace the live index at this stage.
3. Open that test page on the **Tablet**, import a copy of the backup, and compare product counts, location totals, Vinted entries, and photographs with live Rev7. Import does not deduct sales stock again.
4. Test enlarged photos while an unfinished entry is open; test pinch/swipe on the physical device. Try Photo Search with different photos of real products and evaluate its ranking quality.
5. On disposable test records, verify reviewed stock merges, lookup by both SKUs/descriptions, preserved sales, undo, and damage removal with cost loss.
6. Reopen the test page to verify persistence. Reopen the original home-screen shortcut and verify the live counts have not changed.
7. After device validation, export a fresh live backup if any live work occurred. Publish `index.html` and `sw.js` together. The existing home-screen shortcut and live database stay the same. `rev8.js` is embedded in `index.html` and is not a required network dependency.
8. Open the usual shortcut online, verify **REVISION 8 V01**, compare totals/photos, then reopen offline. Export a new full backup with photos.

The test page does not transfer its edited stock or merge decisions back into live inventory. The live upgrade adds the features to the existing live data.

## Automated checks completed

Chromium integration tests with synthetic data passed:

- Startup; read-only viewer and preservation of unfinished entries.
- Photo ranking across inventory and Vinted, including all item photos.
- Reviewed counts, alias/description lookup, photograph preservation, and unchanged historical sales after merging.
- Merge undo; atomic rejection after a concurrent stock change; protection of later stock movements.
- Damage costs, zero-loss count corrections, unknown costs, and insufficient-stock rejection.
- Full export and fresh-device import of archived products, photos, stock, and audits.
- Normal product editing after a merge; alternate-SKU labels using the primary code.
- Offline reload and offline photo search.
- Separate test database; live database unchanged after opening the test page.
- A 360 px layout check and visual review of the merge dialog.

These checks use synthetic data. Real backup compatibility and physical Android touch/camera behavior still need Tablet validation. No claim is made that all older reporting/catalog backlog requests are included in this revision.

## Development

`rev8.js` contains the new feature source. Run `python3 build-rev8.py` after editing it to update the embedded code and regenerate the isolated test page. Changes to the existing core are made in `index.html`; building retains them.

For browser checks, install the pinned development dependency and Playwright's Chromium, then run `npm test`. `CHROMIUM_EXECUTABLE_PATH` can select an installed browser. An optional `C3D_CHROMIUM_HELPER` points to a serverless Chromium helper module when the normal browser is unavailable.

Rollback uses the previous index and service worker from git. Keep the pre-upgrade backup: Rev7 does not understand archived duplicate records after Rev8 merges. If live merge/removal activity has occurred, stop and reconcile before reverting code or restoring data. Do not import an old backup over newer live work expecting it to overwrite existing records; the import preserves existing IDs.
