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

  function extractPromptTurns() {
    var userNodes = document.querySelectorAll('[data-message-author-role="user"]');
    var out = [];
    if (userNodes.length > 0) {
      for (var i = 0; i < userNodes.length; i++) {
        var r = userNodes[i].getBoundingClientRect();
        if (!r || r.height < 8 || r.width < 20) continue;
        var raw = (userNodes[i].textContent || '').replace(/\s+/g, ' ').trim();
        var clean = raw.replace(/^(\u4f60\u8bf4\uff1a|\u4f60|You said:)\s*/i, '').trim() || '#' + (out.length + 1);
        out.push({ index: out.length + 1, el: userNodes[i], label: clean });
      }
      return out;
    }

    var turns = document.querySelectorAll('[data-turn-key]');
    for (var j = 0; j < turns.length; j++) {
      var tr = turns[j].getBoundingClientRect();
      if (!tr || tr.height < 8 || tr.width < 20) continue;
      var text = (turns[j].textContent || '').replace(/\s+/g, ' ').trim();
      var m = text.match(/(?:\u4f60\u8bf4\uff1a|You said:)\s*(.+)$/);
      var snippet = (m ? m[1] : text).replace(/\s*(?:\u4eca\u5929|\u6628\u5929|\u661f\u671f[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u65e5\u5929]|ChatGPT \u8bf4\uff1a).*$/, '').trim();
      if (snippet) {
        out.push({ index: out.length + 1, el: turns[j], label: snippet.slice(0, 60) });
      }
    }
    return out;
  }

  function createOutlineController() {
    var root = null;
    var lastSig = '';

    function remove() {
      lastSig = '';
      if (root && root.parentElement) root.parentElement.removeChild(root);
      root = null;
    }

    function sync(enabled) {
      if (!enabled) {
        remove();
        return;
      }
      var items = extractPromptTurns();
      if (items.length < 2) {
        remove();
        return;
      }

      var vh = window.innerHeight || 800;
      var activeIdx = 0;
      var bestDist = Infinity;
      for (var i = 0; i < items.length; i++) {
        var top = items[i].el.getBoundingClientRect().top;
        var dist = Math.abs(top - vh * 0.28);
        if (dist < bestDist) {
          bestDist = dist;
          activeIdx = i;
        }
      }

      var sig = activeIdx + '|' + items.map(function (it) { return it.index + ':' + it.label.slice(0, 24); }).join('|');
      if (sig === lastSig && root && root.isConnected) return;
      lastSig = sig;

      if (!root) {
        root = document.createElement('div');
        root.className = 'cb-outline';
        root.setAttribute('data-cb-root', 'outline');
      }
      if (!root.parentElement && document.body) {
        document.body.appendChild(root);
      }

      var h = CB.h;
      var ticks = h('div', { className: 'cb-outline-ticks' });
      var panel = h('div', { className: 'cb-outline-panel' });

      items.forEach(function (it, idx) {
        var isAct = idx === activeIdx;
        var jump = function () {
          try {
            it.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch {
            it.el.scrollIntoView();
          }
        };
        ticks.appendChild(h('span', {
          className: 'cb-outline-tick',
          'data-active': isAct ? 'true' : 'false',
          title: '#' + it.index + ' ' + it.label,
          onClick: jump
        }));
        panel.appendChild(h('button', {
          type: 'button',
          className: 'cb-outline-item',
          'data-active': isAct ? 'true' : 'false',
          onClick: jump
        }, [
          h('span', { className: 'cb-outline-idx', text: '#' + it.index }),
          h('span', { className: 'cb-outline-text', text: it.label })
        ]));
      });

      root.innerHTML = '';
      root.appendChild(ticks);
      root.appendChild(panel);
    }

    return { sync: sync, dispose: remove };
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
  CB.createOutlineController = createOutlineController;
  CB.syncTurnStatsFooter = syncTurnStatsFooter;
})();
