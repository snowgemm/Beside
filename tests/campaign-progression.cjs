'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const listeners = {};
const timers = [];
const saved = {};
const created = [];
let saveRequests = 0;
function element(tag) {
  const classes = new Set();
  return {
    tagName: tag, id: '', className: '', textContent: '', style: {}, children: [],
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    appendChild(child) { this.children.push(child); this.lastChild = child; child.parentNode = this; return child; },
    setAttribute() {},
    get firstChild() { return this.children[0] || null; }
  };
}
const document = {
  head: element('head'),
  body: element('body'),
  exitPointerLock() {},
  createElement(tag) { const node = element(tag); created.push(node); return node; }
};
const window = {
  setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; },
  confirm() { return true; },
  Game: {
    paused: false,
    player: { dead: false, pos: { x: 0, y: 0, z: 0 } },
    save: {
      register(name, serialize, deserialize) { saved[name] = { serialize, deserialize }; },
      request() { saveRequests++; },
      newGame() {}
    },
    dungeon: {
      active: false, count: 0,
      clearedCount() { return this.count; },
      gateItems() { return [{ x: 30, z: 0 }]; }
    },
    events: {
      on(name, fn) { (listeners[name] ||= []).push(fn); },
      emit(name, data) { (listeners[name] || []).forEach(fn => fn(data)); }
    },
    ui: { titleOpen: false }
  }
};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '..', 'js', 'campaign.js'), 'utf8'), { window, document, Math, Number, String, Infinity });

const campaign = window.Game.campaign;
assert(campaign, 'campaign module is exposed');
assert(saved.campaign, 'campaign progress is registered with the save system');
window.Game.events.emit('enemyDied', { type: 'skeleton' });
window.Game.events.emit('enemyDied', { type: 'boss' });
window.Game.events.emit('bossDied', {});
assert.strictEqual(campaign.state.kills, 1, 'boss lifecycle is excluded from regular kills');
assert.strictEqual(campaign.state.bosses, 1, 'boss lifecycle uses its dedicated counter');
for (let frame = 0; frame < 12; frame++) campaign.update(0.1);
const objective = document.body.children.find(node => node.id === 'beside-objective');
assert(objective && objective.textContent.includes('30m'), 'nearest dungeon objective appears');
window.Game.dungeon.count = 3;
window.Game.events.emit('dungeonCleared', { count: 3 });
const victory = timers.find(timer => timer.delay === 1200);
assert(victory, 'campaign goal schedules a victory modal');
victory.fn();
const overlay = document.body.children.find(node => node.id === 'beside-victory');
assert(overlay.classList.contains('open'), 'victory modal opens after the goal is reached');
assert.strictEqual(campaign.state.victoryShown, true, 'victory state is persisted after presentation');
const snapshot = saved.campaign.serialize();
assert.strictEqual(snapshot.kills, 1);
assert.strictEqual(snapshot.bosses, 1);
assert(snapshot.playTime > 0);
assert(saveRequests > 0, 'victory display requests a save');
console.log('Campaign progression checks passed');
