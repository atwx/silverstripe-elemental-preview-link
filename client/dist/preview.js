/**
 * Runs inside the CMS preview iframe. Links the rendered blocks with the Elemental
 * block list of the surrounding CMS:
 *  - hovering a block in the preview outlines it and shows a badge; clicking the
 *    badge scrolls the block list to that block (window.ElementalPreviewLinkCms,
 *    see cms.js);
 *  - hovering a block in the CMS list outlines it in the preview (no scrolling);
 *  - window.ElementalPreviewLinkPreview.reveal(id) scrolls the preview to a block,
 *    used by the block type icons in the block list;
 *  - while a block's own edit form is open in the CMS, that block stays highlighted.
 *
 * Block data (anchor -> id, label, page edit link) is written by
 * ElementControllerPreviewExtension into window.ElementalPreviewLink.
 * No build step: plain ES2017.
 */
(function () {
  'use strict';

  var data = window.ElementalPreviewLink;
  if (!data || !data.blocks || window.parent === window) {
    return;
  }

  var cmsWindow;
  var cmsDocument;
  try {
    cmsWindow = window.parent;
    cmsDocument = cmsWindow.document; // throws if the parent is on another origin
  } catch (e) {
    return;
  }

  function cms() {
    return cmsWindow.ElementalPreviewLinkCms || null;
  }

  function t(key, fallback) {
    var api = cms();
    return api ? api.t(key) : fallback;
  }

  var blocksByAnchor = data.blocks;
  var anchorById = {};
  Object.keys(blocksByAnchor).forEach(function (anchor) {
    anchorById[blocksByAnchor[anchor].id] = anchor;
  });

  function nodeForId(id) {
    var anchor = anchorById[id];
    return anchor ? document.getElementById(anchor) : null;
  }

  // --- Overlay ---------------------------------------------------------------

  var outline = document.createElement('div');
  outline.className = 'eplink-outline';
  outline.hidden = true;

  var badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'eplink-badge';
  badge.hidden = true;

  // Block whose edit form is open in the CMS: stays highlighted.
  var activeOutline = document.createElement('div');
  activeOutline.className = 'eplink-active';
  activeOutline.hidden = true;

  document.body.appendChild(activeOutline);
  document.body.appendChild(outline);
  var badgeIcon = document.createElement('span');
  badgeIcon.className = 'eplink-badge__icon';
  badgeIcon.textContent = '☰';
  var badgeLabel = document.createElement('span');
  badgeLabel.className = 'eplink-badge__label';
  badge.appendChild(badgeIcon);
  badge.appendChild(badgeLabel);
  document.body.appendChild(badge);

  var current = null; // { node, block }
  var hideTimer = null;

  function blockNodeFor(target) {
    for (var node = target; node && node !== document.body; node = node.parentElement) {
      if (node.id && Object.prototype.hasOwnProperty.call(blocksByAnchor, node.id)) {
        return node;
      }
    }
    return null;
  }

  /**
   * Scale of this preview in the CMS (< 1 when the CMS shows a scaled-down desktop
   * preview), used to keep the badge and outline readable.
   */
  function previewScale() {
    var frame = window.frameElement;
    if (!frame || !window.innerWidth) {
      return 1;
    }
    var scale = frame.getBoundingClientRect().width / window.innerWidth;
    return scale > 0 && scale < 1 ? scale : 1;
  }

  var activeNode = null;

  /**
   * Positions a frame around the node, with the border outside the block so it
   * doesn't cover its content. Horizontally it is kept inside the page, as many
   * blocks span the full width.
   */
  function frame(box, node, border) {
    var rect = node.getBoundingClientRect();
    var pageWidth = document.documentElement.clientWidth;
    var left = Math.max(rect.left - border, 0);
    var right = Math.min(rect.right + border, pageWidth);
    box.style.top = rect.top + window.scrollY - border + 'px';
    box.style.left = left + window.scrollX + 'px';
    box.style.width = Math.max(right - left, 0) + 'px';
    box.style.height = rect.height + 2 * border + 'px';
    box.style.borderWidth = border + 'px';
    return rect;
  }

  function placeBox(box, node, scale) {
    frame(box, node, 3 / scale);
  }

  function placeActive() {
    if (activeNode) {
      placeBox(activeOutline, activeNode, previewScale());
    }
  }

  function place() {
    placeActive();
    if (!current) {
      return;
    }
    var scale = previewScale();
    var rect = frame(outline, current.node, 2 / scale);
    var top = rect.top + window.scrollY;
    var left = Math.max(rect.left, 0) + window.scrollX;
    // Keep the badge visible while the block's top edge is scrolled out of view.
    badge.style.top = Math.max(top, window.scrollY) + 8 / scale + 'px';
    badge.style.left = left + 8 / scale + 'px';
    badge.style.transform = scale < 1 ? 'scale(' + 1 / scale + ')' : '';
    badge.style.maxWidth = (rect.width * scale - 16) + 'px';
  }

  function show(node, withBadge) {
    window.clearTimeout(hideTimer);
    var block = blocksByAnchor[node.id];
    current = { node: node, block: block };
    outline.hidden = false;
    badge.hidden = !withBadge;
    // Only the icon is shown; the label unfolds when hovering the badge.
    badgeLabel.textContent = block.label;
    // The block type's icon, as in the block list (a generic one for font icons).
    var api = cms();
    var image = api && api.iconImage ? api.iconImage(block.icon) : null;
    badgeIcon.style.backgroundImage = image || '';
    badgeIcon.textContent = image ? '' : '☰';
    badgeIcon.classList.toggle('eplink-badge__icon--image', !!image);
    badge.setAttribute('aria-label', block.label);
    badge.title = t('showInList', 'Show this block in the block list');
    place();
  }

  function hide() {
    window.clearTimeout(hideTimer);
    current = null;
    outline.hidden = true;
    badge.hidden = true;
  }

  document.addEventListener('mouseover', function (event) {
    if (badge.contains(event.target)) {
      return;
    }
    var node = blockNodeFor(event.target);
    if (node) {
      if (!current || current.node !== node || badge.hidden) {
        show(node, true);
      }
    } else {
      hide();
    }
  });
  document.documentElement.addEventListener('mouseleave', hide);
  window.addEventListener('scroll', place, { passive: true });
  window.addEventListener('resize', place);

  // Preview -> block list: only scroll there, don't open the block.
  badge.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    var api = cms();
    if (current && api) {
      api.reveal(current.block.id, current.block.pageEditLink);
    }
  });

  // --- Block being edited -----------------------------------------------------

  /**
   * ID of the block whose edit form is open in the CMS, from the CMS URL, e.g.
   * admin/pages/edit/EditForm/27/field/ElementalArea/item/95/edit.
   */
  function editedBlockId() {
    var match = /\/field\/ElementalArea\/item\/(\d+)(\/|$)/.exec(cmsWindow.location.pathname);
    return match ? match[1] : null;
  }

  function markEditedBlock() {
    var id = editedBlockId();
    activeNode = id ? nodeForId(id) : null;
    // Elemental's preview URL ends in #e{ID}: the browser keeps the block at the top
    // edge while the page is still loading. Drop the fragment, we center it instead.
    if (activeNode && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    activeOutline.hidden = !activeNode;
    if (activeNode) {
      placeActive();
      activeNode.scrollIntoView({ block: 'center' });
    }
  }

  markEditedBlock();
  // Images and fonts change the layout after load, and the browser jumps to the
  // #anchor of the preview URL afterwards: center the block once more.
  window.addEventListener('load', function () {
    window.setTimeout(markEditedBlock, 300);
  });
  // The CMS may set the same preview URL with its #anchor again later.
  window.addEventListener('hashchange', function () {
    window.setTimeout(markEditedBlock, 50);
  });

  // --- Block list -> preview ---------------------------------------------------

  window.ElementalPreviewLinkPreview = {
    /**
     * Scrolls the preview to the block and outlines it for a moment.
     */
    reveal: function (id) {
      var node = nodeForId(id);
      if (!node) {
        return;
      }
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      show(node, false);
      hideTimer = window.setTimeout(hide, 2500);
    }
  };

  // Hovering a block in the list outlines it in the preview, without scrolling.
  function onCmsOver(event) {
    var item = event.target.closest && event.target.closest('.element-editor__element');
    if (!item) {
      return;
    }
    var node = nodeForId(item.id.replace(/^element-/, ''));
    if (node) {
      show(node, false);
    }
  }

  function onCmsOut(event) {
    var from = event.target.closest && event.target.closest('.element-editor__element');
    var to = event.relatedTarget && event.relatedTarget.closest
      ? event.relatedTarget.closest('.element-editor__element')
      : null;
    if (from && from !== to && badge.hidden) {
      hide();
    }
  }

  cmsDocument.addEventListener('mouseover', onCmsOver);
  cmsDocument.addEventListener('mouseout', onCmsOut);

  // The preview reloads after every save: drop the listeners of this document.
  window.addEventListener('pagehide', function () {
    cmsDocument.removeEventListener('mouseover', onCmsOver);
    cmsDocument.removeEventListener('mouseout', onCmsOut);
  });
}());
