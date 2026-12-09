/**
 * Runs inside the CMS preview iframe. Links the rendered blocks with the Elemental
 * block list of the surrounding CMS:
 *  - hovering a block in the preview outlines it and shows an "edit" badge,
 *    clicking the badge scrolls to the block in the list and opens it;
 *  - hovering a block in the CMS list outlines it in the preview.
 *
 * Block data (anchor -> id, label, edit link) is written by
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

  var blocksByAnchor = data.blocks;
  var anchorById = {};
  Object.keys(blocksByAnchor).forEach(function (anchor) {
    anchorById[blocksByAnchor[anchor].id] = anchor;
  });

  // --- Overlay ---------------------------------------------------------------

  var outline = document.createElement('div');
  outline.className = 'eplink-outline';
  outline.hidden = true;

  var badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'eplink-badge';
  badge.hidden = true;

  document.body.appendChild(outline);
  document.body.appendChild(badge);

  var current = null; // { node, block }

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

  function place() {
    if (!current) {
      return;
    }
    var scale = previewScale();
    var rect = current.node.getBoundingClientRect();
    var top = rect.top + window.scrollY;
    var left = rect.left + window.scrollX;
    outline.style.top = top + 'px';
    outline.style.left = left + 'px';
    outline.style.width = rect.width + 'px';
    outline.style.height = rect.height + 'px';
    outline.style.borderWidth = 2 / scale + 'px';
    // Keep the badge visible while the block's top edge is scrolled out of view.
    badge.style.top = Math.max(top, window.scrollY) + 8 / scale + 'px';
    badge.style.left = left + 8 / scale + 'px';
    badge.style.transform = scale < 1 ? 'scale(' + 1 / scale + ')' : '';
    badge.style.maxWidth = (rect.width * scale - 16) + 'px';
  }

  function show(node, withBadge) {
    var block = blocksByAnchor[node.id];
    current = { node: node, block: block };
    outline.hidden = false;
    badge.hidden = !withBadge;
    badge.textContent = '✎ ' + block.label;
    badge.title = 'Diesen Block im Editor öffnen';
    place();
  }

  function hide() {
    current = null;
    outline.hidden = true;
    badge.hidden = true;
  }

  document.addEventListener('mouseover', function (event) {
    if (event.target === badge) {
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

  badge.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (current) {
      openInEditor(current.block);
    }
  });

  // --- Preview -> CMS -------------------------------------------------------

  function isHidden(node) {
    return node.offsetParent === null && cmsWindow.getComputedStyle(node).position !== 'fixed';
  }

  /**
   * Shows the CMS edit form next to the preview if only the preview is visible,
   * and activates the tab that contains the block list.
   */
  function revealInCms(node) {
    var $ = cmsWindow.jQuery;
    if (isHidden(node) && $) {
      try {
        $('.cms-preview').entwine('ss.preview').changeMode('split');
      } catch (e) { /* not available */ }
    }
    var pane = node.closest('.tab-pane');
    if (pane && pane.id && isHidden(node)) {
      var tabLink = cmsDocument.querySelector('a[href="#' + pane.id + '"]');
      if (tabLink) {
        tabLink.click();
      }
    }
  }

  function openInEditor(block) {
    var node = cmsDocument.getElementById('element-' + block.id);
    if (!node) {
      // The block list is not shown (e.g. another record is being edited): open the block.
      if (block.editLink) {
        navigateCms(block.editLink);
      }
      return;
    }

    revealInCms(node);
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flash(node);

    var expandable = node.classList.contains('element-editor__element--expandable');
    var expanded = !!node.querySelector('.font-icon-up-open-big');
    if (expandable && expanded) {
      return;
    }
    // Let the user see which block it is before it opens (or the form is loaded).
    window.setTimeout(function () {
      node.click();
    }, expandable ? 300 : 700);
  }

  function flash(node) {
    node.classList.remove('eplink-flash');
    void node.offsetWidth; // restart the animation
    node.classList.add('eplink-flash');
    window.setTimeout(function () {
      node.classList.remove('eplink-flash');
    }, 2000);
  }

  function navigateCms(link) {
    var $ = cmsWindow.jQuery;
    try {
      $('.cms-container').entwine('.ss').loadPanel(link);
    } catch (e) {
      cmsWindow.location.href = link;
    }
  }

  // --- CMS -> Preview -------------------------------------------------------

  function isInView(node) {
    var rect = node.getBoundingClientRect();
    return rect.bottom > 40 && rect.top < window.innerHeight - 40;
  }

  function onCmsOver(event) {
    var item = event.target.closest && event.target.closest('.element-editor__element');
    if (!item) {
      return;
    }
    var id = item.id.replace(/^element-/, '');
    var anchor = anchorById[id];
    var node = anchor && document.getElementById(anchor);
    if (!node) {
      return;
    }
    show(node, false);
    if (!isInView(node)) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
