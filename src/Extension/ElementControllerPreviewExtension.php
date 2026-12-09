<?php

namespace Atwx\ElementalPreviewLink\Extension;

use DNADesign\Elemental\Controllers\ElementController;
use DNADesign\Elemental\Models\BaseElement;
use SilverStripe\Control\Controller;
use SilverStripe\Core\Extension;
use SilverStripe\Security\Permission;
use SilverStripe\View\Requirements;

/**
 * While a page is rendered inside the CMS preview pane (?CMSPreview=1), records every
 * rendered block (anchor, ID, label, CMS edit link of its page) and loads the preview script that
 * links the preview with the Elemental block list in the surrounding CMS.
 *
 * Blocks are found in the preview by their anchor, i.e. the `id="$Anchor"` of
 * Elemental's ElementHolder template, so no template has to be changed.
 *
 * @extends Extension<ElementController>
 */
class ElementControllerPreviewExtension extends Extension
{
    /**
     * Blocks rendered in this request, keyed by anchor.
     *
     * @var array<string, array{id: int, label: string, pageEditLink: ?string}>
     */
    protected static array $renderedBlocks = [];

    protected static ?bool $active = null;

    /**
     * Hook in ElementController::forTemplate(), called once per rendered block.
     */
    protected function updateForTemplateTemplate(string &$template): void
    {
        if (!self::isActive()) {
            return;
        }

        $element = $this->getOwner()->getElement();
        if (!$element instanceof BaseElement || !$element->ID) {
            return;
        }

        self::$renderedBlocks[$element->getAnchor()] = [
            'id' => (int) $element->ID,
            'label' => self::labelFor($element),
            'icon' => (string) $element->config()->get('icon'),
            'pageEditLink' => self::pageEditLinkFor($element),
        ];

        // Requirements are written into the page after the template is rendered, so
        // replacing the script by its unique ID leaves the complete list in the page.
        Requirements::customScript(
            'window.ElementalPreviewLink = ' . json_encode(
                ['blocks' => self::$renderedBlocks],
                JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
            ) . ';',
            'elemental-preview-link-blocks'
        );
        Requirements::javascript('atwx/silverstripe-elemental-preview-link:client/dist/preview.js', ['defer' => true]);
        Requirements::css('atwx/silverstripe-elemental-preview-link:client/dist/preview.css');
    }

    /**
     * Only inside the CMS preview pane, and only for CMS users.
     */
    private static function isActive(): bool
    {
        if (self::$active === null) {
            $request = Controller::curr()?->getRequest();
            self::$active = $request
                && $request->getVar('CMSPreview')
                && Permission::check('CMS_ACCESS_CMSMain');
        }
        return self::$active;
    }

    /**
     * CMS edit link of the page that holds the block, to get back to its block list.
     */
    private static function pageEditLinkFor(BaseElement $element): ?string
    {
        $page = $element->getPage();
        if (!$page || !$page->hasMethod('CMSEditLink')) {
            return null;
        }
        return $page->CMSEditLink() ?: null;
    }

    private static function labelFor(BaseElement $element): string
    {
        $type = (string) $element->getType();
        $title = trim((string) $element->Title);
        return $title !== '' ? $type . ': ' . $title : $type;
    }
}
