(function () {
  var baseTitle = '';
  var lastAppliedTitle = '';

  function syncTaskbarBadge(unreadCount, enabled) {
    var cur = document.title || '';
    var stripped = cur.replace(/^\(\d+\)\s+/, '');
    if (!baseTitle || cur !== lastAppliedTitle) {
      baseTitle = stripped || 'ChatGPT';
    }
    var next = enabled && unreadCount > 0 ? '(' + unreadCount + ') ' + baseTitle : baseTitle;
    if (document.title !== next) {
      lastAppliedTitle = next;
      document.title = next;
    } else {
      lastAppliedTitle = next;
    }
  }

  function applyFontStyles(settings, enabled) {
    var styleId = 'codex-beauty-font-style';
    var el = document.getElementById(styleId);
    if (!enabled) {
      if (el && el.parentElement) el.parentElement.removeChild(el);
      return;
    }
    var rules = [];
    var uiFont = (settings.uiFontFamily || '').replace(/[;{}<>]/g, '').trim();
    var codeFont = (settings.codeFontFamily || '').replace(/[;{}<>]/g, '').trim();
    var weight = settings.uiFontWeight;

    if (uiFont) {
      rules.push(
        'body, .ProseMirror, [data-turn-key], [data-sidebar-navigation-root], .cb-modal, .cb-popover { font-family: ' +
          uiFont +
          ', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important; }'
      );
    }
    if (codeFont) {
      rules.push(
        'code, pre, kbd, .cb-textarea { font-family: ' +
          codeFont +
          ', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important; }'
      );
    }
    if (weight === '400' || weight === '500') {
      rules.push('[data-turn-key] p, [data-turn-key] li, .ProseMirror { font-weight: ' + weight + ' !important; }');
    }

    if (rules.length === 0) {
      if (el && el.parentElement) el.parentElement.removeChild(el);
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = styleId;
      (document.head || document.documentElement).appendChild(el);
    }
    var text = rules.join('\n');
    if (el.textContent !== text) el.textContent = text;
  }

  var lastTurnStatsSig = '';
  function syncTurnStatsFooter(snapshot, settings, enabled) {
    var existing = document.querySelector('[data-cb-root="turn-stats"]');
    if (!enabled || !snapshot || !snapshot.latestTurnStats) {
      if (existing && existing.parentElement) existing.parentElement.removeChild(existing);
      lastTurnStatsSig = '';
      return;
    }

    var turns = document.querySelectorAll('[data-turn-key]');
    var lastTurn = null;
    for (var i = turns.length - 1; i >= 0; i--) {
      var r = turns[i].getBoundingClientRect();
      if (r && r.width > 80 && r.height > 20) {
        lastTurn = turns[i];
        break;
      }
    }
    if (!lastTurn) {
      if (existing && existing.parentElement) existing.parentElement.removeChild(existing);
      lastTurnStatsSig = '';
      return;
    }

    var st = snapshot.latestTurnStats;
    var lang = settings.language || 'en';
    var unit = settings.numberUnit || 'intl';
    var currency = settings.currency || 'USD';
    var parts = [];
    if (st.totalTokens > 0) parts.push(CB.fmtTokens(st.totalTokens, unit) + ' tok');
    if (st.cacheHitPercent != null) parts.push(CB.uiText(lang, '缓存 ', 'Cache ') + st.cacheHitPercent + '%');
    if (st.tps != null) parts.push(st.tps + ' tok/s');
    if (st.costUsd > 0) parts.push(CB.fmtMoney(st.costUsd, currency));
    if (st.durationMs > 0) parts.push(CB.fmtDuration(st.durationMs));
    if (parts.length === 0) {
      if (existing && existing.parentElement) existing.parentElement.removeChild(existing);
      lastTurnStatsSig = '';
      return;
    }

    var text = parts.join(' · ');
    if (existing && existing.parentElement === lastTurn && lastTurnStatsSig === text) return;
    lastTurnStatsSig = text;

    if (!existing) {
      existing = document.createElement('div');
      existing.className = 'cb-turn-stats';
      existing.setAttribute('data-cb-root', 'turn-stats');
    }
    existing.textContent = text;
    if (existing.parentElement !== lastTurn) {
      lastTurn.appendChild(existing);
    }
  }

  CB.syncTaskbarBadge = syncTaskbarBadge;
  CB.applyFontStyles = applyFontStyles;
  CB.syncTurnStatsFooter = syncTurnStatsFooter;
})();
