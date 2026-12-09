/**
 * Runs in the CMS. In the preview size "Auto" (the default), the preview pane is
 * usually much narrower than a desktop screen, so the site shows its mobile layout.
 * Instead, render the preview iframe at desktop width and scale it down to fit the
 * pane, like a thumbnail of the real page.
 *
 * The desktop width is DEFAULT_WIDTH unless a project sets
 * window.ElementalPreviewLinkDesktopWidth. The other preview sizes (desktop, tablet,
 * mobile) are left as they are.
 */
(function ($) {
  'use strict';

  if (!$ || !$.fn.entwine || typeof ResizeObserver === 'undefined') {
    return;
  }

  var DEFAULT_WIDTH = 1280;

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
}(window.jQuery));
