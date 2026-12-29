# Reviewed seed illustration photo provenance

The JSON dictionary is intentionally empty until an authorized seed catalog
photo has actually been uploaded and verified against its audited source. Deploy
and verify the exact provenance entry **before** attaching the photo to its listing.
Each lowercase key must equal the actual immutable catalog **media UUID**, not
an item ID. A later replacement photo uses a different media UUID and is not
labeled automatically.

Every entry must contain:
- creator (exact credit), optional creatorUrl, optional original photo title;
- sourceUrl (the exact original photo's stable HTTPS source page);
- license (exact applicable license name), licenseUrl (official HTTPS license);
- modifications (document whether and how the licensed photo was resized or re-encoded);
- imageSha256 (lowercase SHA-256 of the exact reviewed uploaded bytes).

Use only real licensed photographs with independently verified provenance.
Do not fabricate/reconstruct identifying details, crop or alter content without
authorization, write text/watermarks onto the photo, or imply the photo depicts
the exact inventory/used condition. The rendered overlay and attribution are
UI text only. Add a row after matching the post-upload media ID and verified
image SHA to the audited source; verify the visible disclosure before attachment; never set a category or name-based fallback.
Unit tests use synthetic ID/metadata in memory and do not modify this manifest.
