'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scrollHeroScript = fs.readFileSync(
  path.join(__dirname, '..', 'frontend', 'js', 'scroll-hero.js'),
  'utf8'
);

function createHarness(reducedMotion = false) {
  const documentListeners = new Map();
  const windowListeners = new Map();
  const animationFrames = [];
  const scrollCalls = [];
  const progressCalls = [];
  const visibleClasses = new Set();
  const rootClasses = new Set();

  const hero = {
    style: {
      setProperty(name, value) {
        progressCalls.push([name, value]);
      }
    }
  };
  const after = {
    classList: {
      toggle(name, force) {
        if (force) visibleClasses.add(name);
        else visibleClasses.delete(name);
      }
    }
  };
  const document = {
    addEventListener(name, callback) {
      const callbacks = documentListeners.get(name) || [];
      callbacks.push(callback);
      documentListeners.set(name, callbacks);
    },
    documentElement: {
      classList: {
        add(name) {
          rootClasses.add(name);
        },
        remove(name) {
          rootClasses.delete(name);
        }
      }
    },
    getElementById(id) {
      return id === 'hero' ? hero : id === 'after' ? after : null;
    },
    querySelector() {
      return { offsetHeight: 64 };
    }
  };
  const window = {
    addEventListener(name, callback) {
      const callbacks = windowListeners.get(name) || [];
      callbacks.push(callback);
      windowListeners.set(name, callbacks);
    },
    matchMedia() {
      return { matches: reducedMotion };
    },
    scrollTo(options) {
      scrollCalls.push(options);
    },
    scrollY: 0
  };

  vm.runInNewContext(scrollHeroScript, {
    document,
    location: { hash: '' },
    requestAnimationFrame(callback) {
      animationFrames.push(callback);
      return animationFrames.length;
    },
    window
  });

  return {
    animationFrames,
    documentListeners,
    progressCalls,
    rootClasses,
    scrollCalls,
    visibleClasses,
    window,
    windowListeners
  };
}

test('scrollbar movement opens the hero without resetting the page position', () => {
  const harness = createHarness();
  const onReady = harness.documentListeners.get('DOMContentLoaded')[0];
  onReady();

  harness.window.scrollY = 120;
  harness.windowListeners.get('scroll')[0]();
  while (harness.animationFrames.length) {
    harness.animationFrames.shift()();
  }

  assert.deepEqual(harness.scrollCalls, []);
  assert.ok(harness.progressCalls.some(([name, value]) => name === '--p' && value === '1.0000'));
  assert.ok(harness.visibleClasses.has('is-visible'));
});

test('reduced motion does not add the js class or install event listeners', () => {
  const harness = createHarness(true);

  assert.deepEqual([...harness.rootClasses], []);
  assert.equal(harness.documentListeners.size, 0);
  assert.equal(harness.windowListeners.size, 0);
});
