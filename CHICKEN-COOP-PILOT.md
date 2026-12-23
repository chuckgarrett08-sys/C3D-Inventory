# Chicken Coop fixture pilot (work in progress)

This branch is isolated from main. Do not merge until browser and tablet testing passes.

- New Chicken Coop templates: three booth angles; 23 numbered shelves, three tins, two wall displays.
- Guided four-step visits, manual/compatible QR camera scanner, exact product code scanning.
- Opening audit records a dated physical count snapshot and comparison only; no automatic ledger writes.
- Nearby NWS observations are chosen within 90 minutes of the visit's recorded arrival, separately from NOAA daily archive.
- Existing visits are not migrated. Existing custom templates remain unchanged.
- Native BarcodeDetector support varies by browser; typed or keyboard scanner codes are an alternative.
- Whole-shelf multi-object detection, inline new-product capture, and reviewed atomic stock adjustments remain future work.

Verification: JavaScript syntax and model checks passed; browser UI test could not run because local Chromium binary was missing. Tablet camera, weather service connectivity, and storage workflow still require real-device tests.
