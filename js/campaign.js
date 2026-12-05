(function () {
  'use strict';
  var G = window.Game = window.Game || {};
  var C = G.campaign = { goal: 3 };
  var state = { kills: 0, bosses: 0, playTime: 0, victoryShown: false };
  var objective, overlay, stats, timer = 0, saveTimer = 0, victoryPending = false;
  function el(tag, text) {
    var node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }
  function fmtTime(value) {
    var seconds = Math.max(0, Math.floor(value || 0));
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor((seconds % 3600) / 60);
    var rest = seconds % 60;
    return (hours ? hours + 'h ' : '') + minutes + 'm ' + String(rest).padStart(2, '0') + 's';
  }
  function style(node, css) { node.style.cssText = css; return node; }
  function createUI() {
    var rules = el('style');
    rules.textContent =
      '#beside-objective{position:fixed;z-index:6;top:calc(env(safe-area-inset-top,0px) + 58px);left:50%;transform:translateX(-50%);max-width:min(92vw,430px);padding:8px 12px;background:#1b2425;border:1px solid #a9c5b7;color:#eff7ef;font:600 12px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none;text-shadow:none;box-shadow:0 2px 8px #0005}' +
      '#beside-victory{position:fixed;inset:0;z-index:100;display:none;align-items:center;justify-content:center;padding:20px;background:#081014d9;box-sizing:border-box;font-family:system-ui,sans-serif;color:#f4f2e8;text-shadow:none}' +
      '#beside-victory.open{display:flex}' +
      '#beside-victory .panel{width:min(100%,430px);padding:24px;background:#202b2c;border:1px solid #b5c9ae;box-shadow:0 16px 48px #0008;box-sizing:border-box}' +
      '#beside-victory h2{margin:0 0 8px;font-size:26px;color:#f1d99a}' +
      '#beside-victory p{margin:0 0 18px;color:#cbd7cf;font-size:14px;line-height:1.5}' +
      '#beside-victory .rows{display:grid;gap:9px;margin:0 0 22px}' +
      '#beside-victory .row{display:flex;justify-content:space-between;gap:16px;padding-bottom:7px;border-bottom:1px solid #ffffff22;font-size:14px}' +
      '#beside-victory .row b{color:#f4e6bd;text-align:right}' +
      '#beside-victory .actions{display:flex;gap:10px;flex-wrap:wrap}' +
      '#beside-victory button{position:static;min-height:44px;padding:0 16px;background:#334b49;border:1px solid #819b8a;box-shadow:none;border-radius:3px;color:#fff;font:600 14px system-ui,sans-serif;text-shadow:none;cursor:pointer}' +
      '#beside-victory button.primary{background:#e0c88a;color:#1d2625;border-color:#e0c88a}';
    document.head.appendChild(rules);
    objective = style(el('div'), 'display:none');
    objective.id = 'beside-objective';
    document.body.appendChild(objective);
    overlay = el('div');
    overlay.id = 'beside-victory';
    var panel = el('section');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'beside-victory-title');
    panel.appendChild(el('h2', 'Chiến thắng!'));
    panel.lastChild.id = 'beside-victory-title';
    panel.appendChild(el('p', 'Bạn đã chinh phục ba hầm ngục của thung lũng Beside. Hành trình khám phá vẫn có thể tiếp tục.'));
    stats = el('div');
    stats.className = 'rows';
    panel.appendChild(stats);
    var actions = el('div');
    actions.className = 'actions';
    var close = el('button', 'Tiếp tục khám phá');
    close.className = 'primary';
    close.onclick = function () {
      overlay.classList.remove('open');
      G.paused = !!(G.inventory && G.inventory.open) || !!(G.menu && G.menu.open) || !!(G.ui && G.ui.titleOpen);
    };
    var restart = el('button', 'Chơi mới');
    restart.onclick = function () {
      if (!window.confirm('Chơi mới sẽ xóa tiến trình hiện tại. Tiếp tục?')) return;
      G.save.newGame();
    };
    actions.appendChild(close);
    actions.appendChild(restart);
    panel.appendChild(actions);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
  }
  function showVictory() {
    if (state.victoryShown || !overlay) return;
    state.victoryShown = true;
    if (stats) {
      while (stats.firstChild) stats.removeChild(stats.firstChild);
      var rows = [
        ['Hầm ngục chinh phục', (G.dungeon.clearedCount ? G.dungeon.clearedCount() : C.goal) + '/' + C.goal],
        ['Trùm đã đánh bại', state.bosses],
        ['Quái vật đã hạ', state.kills],
        ['Thời gian phiêu lưu', fmtTime(state.playTime)],
        ['Trạng thái', 'Có thể tiếp tục khám phá']
      ];
      rows.forEach(function (row) {
        var line = el('div'); line.className = 'row';
        line.appendChild(el('span', row[0]));
        line.appendChild(el('b', row[1]));
        stats.appendChild(line);
      });
    }
    overlay.classList.add('open');
    G.paused = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    if (G.save && G.save.request) G.save.request();
  }
  function checkVictory() {
    if (state.victoryShown || victoryPending || !G.dungeon || !G.dungeon.clearedCount) return;
    if (G.dungeon.clearedCount() < C.goal) return;
    victoryPending = true;
    window.setTimeout(function () {
      victoryPending = false;
      if (!state.victoryShown) showVictory();
    }, 1200);
  }
  function updateObjective() {
    if (!objective || !G.dungeon || G.dungeon.active) {
      if (objective) objective.style.display = 'none';
      return;
    }
    var gates = G.dungeon.gateItems ? G.dungeon.gateItems() : [];
    var p = G.player.pos, best = null, bestD = Infinity;
    for (var i = 0; i < gates.length; i++) {
      var gate = gates[i], dx = gate.x - p.x, dz = gate.z - p.z;
      var distance = Math.sqrt(dx * dx + dz * dz);
      if (distance < bestD) { bestD = distance; best = gate; }
    }
    var cleared = G.dungeon.clearedCount ? G.dungeon.clearedCount() : 0;
    if (!best) objective.textContent = 'Khám phá thung lũng · Chinh phục ' + cleared + '/' + C.goal + ' hầm ngục';
    else {
      var dirs = ['Đ', 'ĐN', 'N', 'TN', 'T', 'TB', 'B', 'ĐB'];
      var direction = dirs[((Math.round(Math.atan2(best.z - p.z, best.x - p.x) / (Math.PI / 4)) % 8) + 8) % 8];
      objective.textContent = 'Hầm ngục gần nhất · ' + Math.max(1, Math.round(bestD)) + 'm ' + direction + ' · ' + cleared + '/' + C.goal;
    }
    objective.style.display = 'block';
  }
  if (G.save && G.save.register) {
    G.save.register('campaign', function () {
      return { kills: state.kills, bosses: state.bosses, playTime: Math.round(state.playTime), victoryShown: !!state.victoryShown };
    }, function (data) {
      if (!data || typeof data !== 'object') return;
      state.kills = Math.max(0, data.kills | 0);
      state.bosses = Math.max(0, data.bosses | 0);
      state.playTime = Math.max(0, Number(data.playTime) || 0);
      state.victoryShown = !!data.victoryShown;
    });
  }
  if (G.events && G.events.on) {
    G.events.on('enemyDied', function (data) { if (data && data.type !== 'boss') state.kills++; });
    G.events.on('bossDied', function () { state.bosses++; });
    G.events.on('dungeonCleared', checkVictory);
  }
  C.state = state;
  C.update = function (dt) {
    if (!G.paused && G.player && !G.player.dead) {
      state.playTime += Math.max(0, Math.min(Number(dt) || 0, 0.1));
      saveTimer += dt;
      if (saveTimer >= 15) { saveTimer = 0; if (G.save && G.save.request) G.save.request(); }
    }
    timer += Math.max(0, Number(dt) || 0);
    if (timer >= 0.6) { timer = 0; updateObjective(); }
    checkVictory();
  };
  createUI();
})();