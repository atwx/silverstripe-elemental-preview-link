<?php

namespace Atwx\ElementalPreviewLink\Summary;

use SilverStripe\Assets\Image;
use SilverStripe\ORM\FieldType\DBField;

/**
 * Helpers for meaningful block summaries in the Elemental block list.
 *
 * Elemental's summary shows a plain text (`content`) and optionally a thumbnail
 * (`fileURL`, `fileTitle`) from the block schema. Use in provideBlockSchema():
 *
 *     protected function provideBlockSchema()
 *     {
 *         return BlockSummary::apply(
 *             parent::provideBlockSchema(),
 *             BlockSummary::titles($this->Tiles()->column('Title'), 'Kacheln'),
 *             $this->Tiles()->first()?->Image()
 *         );
 *     }
 */
class BlockSummary
{
    /**
     * Thumbnail height in pixels (shown at 36px, doubled for high-density screens).
     */
    public const THUMBNAIL_HEIGHT = 72;

    public const MAX_LENGTH = 160;

    /**
     * Sets text and thumbnail in a block schema. Empty values keep the schema as it is.
     */
    public static function apply(array $schema, ?string $text, ?Image $image = null): array
    {
        $text = self::text($text);
        if ($text !== '') {
            $schema['content'] = $text;
        }

        $url = self::thumbnailURL($image);
        if ($url) {
            $schema['fileURL'] = $url;
            $schema['fileTitle'] = $image->Title;
        }

        return $schema;
    }

    /**
     * Plain, shortened text from plain text or HTML.
     */
    public static function text(?string $value, int $maxLength = self::MAX_LENGTH): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        $plain = DBField::create_field('HTMLFragment', $value)->Plain();
        $plain = trim((string) preg_replace('/\s+/u', ' ', $plain));

        if (mb_strlen($plain) <= $maxLength) {
            return $plain;
        }
        return rtrim(mb_substr($plain, 0, $maxLength - 1)) . '…';
    }

    /**
     * "3 Kacheln: Anna · Bernd · Clara" from a list of titles; empty titles are skipped.
     *
     * @param iterable<string|null> $titles
     */
    public static function titles(iterable $titles, string $pluralLabel = '', int $maxLength = self::MAX_LENGTH): string
    {
        $all = [];
        foreach ($titles as $title) {
            $all[] = trim((string) $title);
        }
        $named = array_values(array_filter($all, fn (string $title) => $title !== ''));

        $prefix = $pluralLabel !== '' ? count($all) . ' ' . $pluralLabel : '';
        if (!$named) {
            return $prefix;
        }
        return self::text(($prefix !== '' ? $prefix . ': ' : '') . implode(' · ', $named), $maxLength);
    }

    /**
     * First existing image of a list of records, e.g. the tiles of a block. Records
     * without the relation (other subclasses) are skipped.
     *
     * @param iterable<\SilverStripe\ORM\DataObject> $records
     */
    public static function firstImage(iterable $records, string $relation = 'Image'): ?Image
    {
        foreach ($records as $record) {
            if (!$record->hasMethod($relation)) {
                continue;
            }
            $image = $record->$relation();
            if ($image instanceof Image && $image->exists()) {
                return $image;
            }
        }
        return null;
    }

    public static function thumbnailURL(?Image $image): ?string
    {
        if (!$image || !$image->exists() || !$image->getIsImage()) {
            return null;
        }
        $thumbnail = $image->ScaleHeight(self::THUMBNAIL_HEIGHT);
        return $thumbnail ? $thumbnail->getURL() : null;
    }
}
