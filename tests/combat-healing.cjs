'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeElement() {
  const classes = new Set();
  return {
    style: { setProperty() {}, display: '', opacity: 0 },
    className: '',
    textContent: '',
    children: [],
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
      toggle(name, on) { if (on === undefined) { if (classes.has(name)) classes.delete(name); else classes.add(name); } else if (on) classes.add(name); else classes.delete(name); }
    },
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
  };
}

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  project() { return this; }
}
class Color {
  constructor(value) { this.value = value || 0; }
  setHex(value) { this.value = value; return this; }
}
class Object3D {
  constructor() {
    this.children = [];
    this.position = new Vec3();
    this.rotation = new Vec3();
    this.scale = new Vec3(1, 1, 1);
    this.userData = {};
    this.visible = true;
  }
  add(...children) { children.forEach(child => { if (child) this.children.push(child); }); }
  updateMatrix() {}
}
class BufferGeometry {
  constructor() { this.attributes = {}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  setIndex(value) { this.index = value; }
}
class Mesh extends Object3D {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; this.isMesh = true; }
}
class Material {
  constructor(options = {}) { Object.assign(this, options); this.color = new Color(options.color); }
}
class InstancedMesh extends Mesh {
  constructor(geometry, material, count) {
    super(geometry, material);
    this.count = count;
    this.instanceMatrix = { needsUpdate: false };
    this.instanceColor = { needsUpdate: false };
  }
  setMatrixAt() {}
  setColorAt() {}
}
const THREE = {
  Vector3: Vec3,
  Color,
  Object3D,
  BufferGeometry,
  BufferAttribute: class { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false; } },
  Float32BufferAttribute: class { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false; } },
  BoxGeometry: BufferGeometry,
  Mesh,
  Points: Mesh,
  InstancedMesh,
  PointsMaterial: Material,
  MeshBasicMaterial: Material,
  CanvasTexture: class {},
  DoubleSide: 2,
  LinearFilter: 1
};

function createFixture() {
  const elements = new Map();
  const body = makeElement();
  const document = {
    hidden: false,
    body,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          width: 32,
          height: 32,
          getContext() {
            return {
              createRadialGradient() { return { addColorStop() {} }; },
              fillRect() {}
            };
          }
        };
      }
      return makeElement();
    },
    addEventListener() {}
  };
  const window = {
    innerWidth: 1280,
    innerHeight: 720,
    Game: {},
    addEventListener() {},
    removeEventListener() {}
  };
  const player = {
    pos: { x: 0, y: 0, z: 0 },
    yaw: 0,
    weapon: { damage: 10, reach: 2.2, cooldown: 0.4 },
    equip: { weapon: null },
    health: 60,
    maxHealth: 100,
    dr: 0,
    crit: 0,
    dead: false,
    rollT: 0,
    rollDir: { x: 0, z: 0 },
    iframes: 0,
    swingT: 0,
    shake: 0,
    knock() {},
    cancelAttack() { this.swingT = 0; },
    respawn() {}
  };
  const game = {
    player,
    input: { attackQ: false, dodgeQ: false, moveX: 0, moveZ: 0 },
    enemies: { list: [], hurt() {} },
    menu: { settings: { vib: false } },
    dungeon: { active: false },
    world: { SEA: 3, getHeight() { return 5; }, ow: { getHeight() { return 5; } } },
    sky: { night: 0 }
  };
  window.Game = game;
  const context = vm.createContext({
    window, document, navigator: {}, THREE,
    console, Math, Number, Float32Array, isFinite, setTimeout() { return 1; }
  });
  const root = path.resolve(__dirname, '..');
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/combat.js'), 'utf8'), context, { filename: 'js/combat.js' });
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/fx.js'), 'utf8'), context, { filename: 'js/fx.js' });
  const scene = new Object3D();
  game.fx.init(scene);
  game.combat.init({ updateMatrixWorld() {} });
  const sounds = [];
  game.audio.play = name => sounds.push(name);
  return { game, scene, sounds, elements, body };
}

function idle(game, frames) {
  for (let i = 0; i < frames; i++) game.combat.update(0.1);
}

// Healing must clamp to missing HP, reject invalid values and provide feedback.
{
  const { game, scene, sounds, body } = createFixture();
  const C = game.combat;
  game.player.health = 60;
  assert.equal(C.healPlayer(25), 25);
  assert.equal(game.player.health, 85);
  assert.deepEqual(sounds, ['heal']);
  const healNumber = body.children.find(node => node.className === 'dmg k-heal');
  assert.ok(healNumber, 'healing number is rendered in the pooled HUD layer');
  assert.equal(healNumber.children[0].textContent, '+25');

  assert.equal(C.healPlayer(50), 15, 'healing is capped at maxHealth');
  assert.equal(game.player.health, 100);
  assert.equal(C.healPlayer(10), 0, 'full health cannot be overhealed');
  assert.equal(C.healPlayer(-5), 0, 'negative healing is rejected');
  assert.equal(C.healPlayer(0), 0, 'zero healing is rejected');
  assert.equal(C.healPlayer(NaN), 0, 'NaN healing is rejected');
  assert.equal(C.healPlayer(Infinity), 0, 'infinite healing is rejected');

  game.player.health = 80;
  const beforeSilent = sounds.length;
  assert.equal(C.healPlayer(5, true), 5);
  assert.equal(sounds.length, beforeSilent, 'silent regeneration does not play the manual heal sound');

  const particlePositions = scene.children[0].geometry.attributes.position.array;
  assert.ok(particlePositions.slice(36 * 3, 46 * 3).some((value, index) => index % 3 === 1 && value > -1000),
    'healing emits pooled green particles');
}

// Out-of-combat regeneration starts only after the idle delay and repeats on its tick.
{
  const { game } = createFixture();
  game.player.health = 50;
  idle(game, 65); // 6.5 seconds
  assert.equal(game.player.health, 50, 'no regeneration before the first regen tick');
  idle(game, 12); // +1.2 seconds
  assert.ok(game.player.health > 50, 'overworld regeneration restores health after idling');
}

// Time spent in a dungeon must not count toward overworld regeneration.
{
  const { game } = createFixture();
  game.player.health = 50;
  game.dungeon.active = true;
  idle(game, 200);
  assert.equal(game.player.health, 50, 'dungeon play never triggers overworld regeneration');
  game.dungeon.active = false;
  idle(game, 65);
  assert.equal(game.player.health, 50, 'leaving a dungeon starts a fresh idle delay');
}

// An attack or incoming damage resets the idle timer.
{
  const { game } = createFixture();
  game.player.health = 50;
  idle(game, 65);
  assert.equal(game.combat.attack(), true);
  idle(game, 65);
  assert.equal(game.player.health, 50, 'starting an attack resets the regeneration delay');
}
{
  const { game } = createFixture();
  game.player.health = 50;
  idle(game, 65);
  assert.equal(game.combat.hurtPlayer(10, 0, 1), true);
  idle(game, 65);
  assert.equal(game.player.health, 40, 'taking damage resets the regeneration delay');
}

// The melee strike uses the pooled 3D slash mesh, which fades without per-swing allocation.
{
  const { game, scene } = createFixture();
  assert.equal(game.combat.attack(), true);
  game.combat.update(0.15);
  const slash = scene.children.find(child => child.userData && child.userData.noShadow);
  assert.ok(slash, 'slash mesh is created once during FX initialization');
  assert.equal(slash.visible, true, 'slash becomes visible at the strike timing');
  assert.ok(slash.material.opacity > 0);
  game.fx.update(0.2, 0, 0, 0);
  assert.equal(slash.visible, false, 'slash hides after its short animation');
}

process.stdout.write('Combat healing and melee FX checks passed\n');
