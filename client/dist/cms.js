/**
 * Runs in the CMS.
 *
 * 1. Scaled desktop preview: in the preview size "Auto" (the default) the preview
 *    pane is usually much narrower than a desktop screen, so the site would show its
 *    mobile layout. Instead, render the iframe at desktop width and scale it down to
 *    fit the pane. The width is DEFAULT_WIDTH unless a project sets
 *    window.ElementalPreviewLinkDesktopWidth.
 *
 * 2. Block list -> preview: clicking the type icon left of a block's title scrolls
 *    the preview to that block (see preview.js, window.ElementalPreviewLinkPreview).
 *
 * 3. Preview -> block list: window.ElementalPreviewLinkCms.reveal() scrolls the
 *    block list to a block and highlights it. Called by preview.js. If the block
 *    list is not shown (e.g. while a block's own edit form is open), the page's
 *    edit form is loaded first.
 */
(function ($) {
  'use strict';

  if (!$ || !$.fn.entwine) {
    return;
  }

  var DEFAULT_WIDTH = 1280;
  var WAIT_FOR_BLOCK_MS = 15000;

  var strings = {
    en: {
      showInPreview: 'Show in preview',
      showInList: 'Show this block in the block list'
    },
    de: {
      showInPreview: 'In der Vorschau zeigen',
      showInList: 'Diesen Block in der Blockliste zeigen'
    }
  };

  function t(key) {
    var locale = '';
    try {
      locale = (window.ss && window.ss.i18n && window.ss.i18n.getLocale()) || '';
    } catch (e) { /* not available */ }
    locale = (locale || document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    return (strings[locale] || strings.en)[key] || strings.en[key];
  }

  // --- 1. Scaled desktop preview ---------------------------------------------

  function desktopWidth() {
    var configured = parseInt(window.ElementalPreviewLinkDesktopWidth, 10);
    return configured > 0 ? configured : DEFAULT_WIDTH;
  }

  function fit(inner) {
    var iframe = inner.querySelector('iframe');
    if (!iframe) {
      return;
    }
    var paneWidth = inner.clientWidth;
    var paneHeight = inner.clientHeight;
    var width = desktopWidth();
    if (!paneWidth || !paneHeight || paneWidth >= width) {
      reset(inner);
      return;
    }
    var scale = paneWidth / width;
    inner.classList.add('eplink-scaled');
    iframe.style.width = width + 'px';
    iframe.style.height = (paneHeight / scale) + 'px';
    iframe.style.transform = 'scale(' + scale + ')';
  }

  function reset(inner) {
    inner.classList.remove('eplink-scaled');
    var iframe = inner.querySelector('iframe');
    if (iframe) {
      iframe.style.width = '';
      iframe.style.height = '';
      iframe.style.transform = '';
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    $.entwine('eplink', function ($) {
      // "Auto" is the default; until a size is chosen, .cms-preview has no size class at all.
      $('.cms-preview:not(.desktop):not(.tablet):not(.mobile) .preview-device-inner').entwine({
        onmatch: function () {
          var inner = this[0];
          var observer = new ResizeObserver(function () {
            fit(inner);
          });
          observer.observe(inner);
          this.data('eplinkObserver', observer);
          fit(inner);
          this._super();
        },
        onunmatch: function () {
          var observer = this.data('eplinkObserver');
          if (observer) {
            observer.disconnect();
          }
          reset(this[0]);
          this._super();
        }
      });
    });
  }

  // --- Helpers ----------------------------------------------------------------

  function previewIsShown() {
    var container = document.querySelector('.cms-container');
    return !!container && !container.classList.contains('cms-container--content-mode');
  }

  function setMode(mode) {
    try {
      $('.cms-preview').entwine('ss.preview').changeMode(mode);
    } catch (e) { /* preview not available */ }
  }

  function previewApi() {
    var iframe = document.querySelector('.cms-preview iframe');
    try {
      return iframe && iframe.contentWindow && iframe.contentWindow.ElementalPreviewLinkPreview;
    } catch (e) {
      return null;
    }
  }

  // --- 2. Block list -> preview -------------------------------------------------

  function showInPreview(id) {
    if (!previewIsShown()) {
      setMode('split');
    }
    var api = previewApi();
    if (api) {
      api.reveal(id);
      return;
    }
    // The preview is (re)loading: try again once it is there.
    var iframe = document.querySelector('.cms-preview iframe');
    if (iframe) {
      iframe.addEventListener('load', function onLoad() {
        iframe.removeEventListener('load', onLoad);
        var loaded = previewApi();
        if (loaded) {
          loaded.reveal(id);
        }
      });
    }
  }

  // The block's type icon (left of its title) shows the block in the preview.
  function linkIcon(item) {
    var icon = item.querySelector('.element-editor-header__icon-container');
    if (!icon || icon.classList.contains('eplink-jump')) {
      return;
    }
    var id = item.id.replace(/^element-/, '');
    icon.classList.add('eplink-jump');
    icon.setAttribute('role', 'button');
    icon.setAttribute('tabindex', '0');
    icon.title = t('showInPreview');
    icon.setAttribute('aria-label', t('showInPreview'));
    // Native listeners on the icon itself: they run before React's handler on the
    // block (which would expand the block or open its edit form).
    icon.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      showInPreview(id);
    });
    icon.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        showInPreview(id);
      }
    });
    icon.addEventListener('keyup', function (event) {
      event.stopPropagation();
    });
  }

  function linkIcons() {
    if (!document.querySelector('.cms-preview')) {
      return;
    }
    var items = document.querySelectorAll('.element-editor__element[id^="element-"]');
    for (var i = 0; i < items.length; i++) {
      linkIcon(items[i]);
    }
  }

  // The block list is rendered by React, also after every save: keep linking icons.
  var scheduled = false;
  new MutationObserver(function () {
    if (scheduled) {
      return;
    }
    scheduled = true;
    window.requestAnimationFrame(function () {
      scheduled = false;
      linkIcons();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  // --- 3. Preview -> block list -------------------------------------------------

  function isHidden(node) {
    return node.offsetParent === null && window.getComputedStyle(node).position !== 'fixed';
  }

  function flash(node) {
    node.classList.remove('eplink-flash');
    void node.offsetWidth; // restart the animation
    node.classList.add('eplink-flash');
    window.setTimeout(function () {
      node.classList.remove('eplink-flash');
    }, 2000);
  }

  function showInList(node) {
    if (isHidden(node)) {
      // Only the preview is visible: show the edit form next to it.
      setMode('split');
      // The block list may sit on another tab.
      var pane = node.closest('.tab-pane');
      if (pane && pane.id && isHidden(node)) {
        var tabLink = document.querySelector('a[href="#' + pane.id + '"]');
        if (tabLink) {
          tabLink.click();
        }
      }
    }
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flash(node);
  }

  function revealInPreviewWhenLoaded(id) {
    var iframe = document.querySelector('.cms-preview iframe');
    if (!iframe) {
      return;
    }
    var reveal = function () {
      var api = previewApi();
      if (api) {
        api.reveal(id);
      }
    };
    // Silverstripe marks the iframe with "loading" until the new page is there.
    if (iframe.classList.contains('loading')) {
      iframe.addEventListener('load', function onLoad() {
        iframe.removeEventListener('load', onLoad);
        window.setTimeout(reveal, 200);
      });
    } else {
      reveal();
    }
  }

  var waiting = null;

  function waitForBlock(id) {
    if (waiting) {
      window.clearInterval(waiting);
    }
    var started = Date.now();
    waiting = window.setInterval(function () {
      var node = document.getElementById('element-' + id);
      if (node || Date.now() - started > WAIT_FOR_BLOCK_MS) {
        window.clearInterval(waiting);
        waiting = null;
        if (node) {
          // Give the freshly loaded form a moment to lay out.
          window.setTimeout(function () {
            showInList(node);
          }, 300);
          // The preview reloads with the page and starts at the top: keep the
          // block that was clicked in view there, too.
          revealInPreviewWhenLoaded(id);
        }
      }
    }, 150);
  }

  // Image of a block type icon (CSS class), as the CMS styles it. The preview can't
  // load the CMS icon styles, so it shows the resolved image instead.
  var iconImages = {};
  function iconImage(iconClass) {
    if (!iconClass || !/^[\w-]+( [\w-]+)*$/.test(iconClass)) {
      return null;
    }
    if (!(iconClass in iconImages)) {
      var probe = document.createElement('span');
      probe.className = iconClass;
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:absolute;left:-9999px;top:0;';
      document.body.appendChild(probe);
      var image = window.getComputedStyle(probe).backgroundImage;
      if (!image || image === 'none') {
        image = window.getComputedStyle(probe, '::before').backgroundImage;
      }
      document.body.removeChild(probe);
      iconImages[iconClass] = image && image !== 'none' ? image : null;
    }
    return iconImages[iconClass];
  }

  window.ElementalPreviewLinkCms = {
    t: t,
    iconImage: iconImage,

    /**
     * Scrolls the block list to the block and highlights it, without opening it.
     */
    reveal: function (id, pageEditLink) {
      var node = document.getElementById('element-' + id);
      if (node) {
        showInList(node);
        return;
      }
      if (!pageEditLink) {
        return;
      }
      // Another form is open (e.g. a block's own edit form): back to the page first.
      $('.cms-container').entwine('.ss').loadPanel(pageEditLink);
      waitForBlock(id);
    }
  };
}(window.jQuery));
