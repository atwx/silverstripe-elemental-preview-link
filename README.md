# Silverstripe Elemental Preview Link

Links the standard **CMS preview pane** with the **Elemental block list**, so editors
can see which block they are editing:

- **Preview → list:** hovering a block in the preview outlines it and shows a
  badge with the block type's icon (as in the block list) that unfolds to "Type: Title" on hover. Clicking the badge scrolls the block list to that block and
  highlights it, without opening it. If the block list is not shown (e.g. while a
  block's own edit form is open), the page's edit form is loaded first; the list and
  the reloaded preview are then scrolled to the block.
- **List → preview:** hovering a block in the CMS list outlines it in the preview
  (without scrolling). Clicking the type icon left of a block's title scrolls the
  preview to the block.
- **Block being edited:** while a block's own edit form is open, the preview
  centers that block, outlines it and dims the rest of the page.
- **Scaled desktop preview:** in the preview size "Auto" (the default), the page is
  rendered at desktop width (1280px) and scaled down to the width of the preview
  pane, instead of showing the mobile layout of a narrow pane. The sizes Desktop,
  Tablet and Mobile are unchanged. A project can set another width with
  `window.ElementalPreviewLinkDesktopWidth` in a CMS script.

It also ships a small helper for **meaningful block summaries** (text plus thumbnail)
in the block list, instead of "3 Kacheln" or "No preview available".

No build step, no template changes; the JS uses only what the CMS already loads (jQuery/entwine).

## Requirements

- Silverstripe CMS 6
- dnadesign/silverstripe-elemental ^6

## Installation

```bash
composer require atwx/silverstripe-elemental-preview-link
```

Then flush. Nothing else is needed for the preview link.

## How it works

- `ElementControllerPreviewExtension` hooks into `ElementController::forTemplate()`.
  Only when the page is rendered in the CMS preview (`?CMSPreview=1`) for a user with
  CMS access, it records every rendered block (anchor, ID, label, edit link of its page) in
  `window.ElementalPreviewLink` and loads `client/dist/preview.js` + `preview.css`.
- Blocks are found in the preview by their **anchor**, i.e. the `id="$Anchor"` of
  Elemental's `ElementHolder` template. If your project overrides `ElementHolder.ss`,
  keep `id="$Anchor"` on the wrapper.
- `preview.js` runs inside the preview iframe and talks to the surrounding CMS window
  (same origin). In the block list each block has the DOM ID `element-{ID}`.
- `client/dist/cms.js` + `cms.css` (loaded in the CMS) scale the preview iframe
  (entwine + ResizeObserver on `.preview-device-inner`), link the type icons in the
  block list (MutationObserver, as the list is rendered by React) and scroll the list
  to a block (`window.ElementalPreviewLinkCms.reveal()`, called by `preview.js`).
- Labels are English and German, following the CMS user's locale.

Public visitors never get the script or the block data.

## Block summaries

Elemental shows `content` (plain text) and `fileURL`/`fileTitle` (thumbnail) of the
block schema in the block list. `BlockSummary` fills them:

```php
use Atwx\ElementalPreviewLink\Summary\BlockSummary;

protected function provideBlockSchema()
{
    return BlockSummary::apply(
        parent::provideBlockSchema(),
        // "3 Kacheln: Anna · Bernd · Clara"
        BlockSummary::titles($this->Tiles()->column('Title'), 'Kacheln') ?: 'Keine Kacheln',
        // first image of the tiles, as thumbnail
        BlockSummary::firstImage($this->Tiles())
    );
}
```

- `BlockSummary::apply($schema, ?string $text, ?Image $image)` sets text and thumbnail;
  empty values leave the schema unchanged.
- `BlockSummary::text($htmlOrText, $maxLength = 160)` plain, whitespace-collapsed,
  shortened text.
- `BlockSummary::titles($titles, $pluralLabel)` "n Label: A · B · C", skipping empty titles.
- `BlockSummary::firstImage($records, $relation = 'Image')` first existing image of a list.

## License

BSD-3-Clause
