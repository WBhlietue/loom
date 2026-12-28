// Smoke test for playground.html: loads the bundle and the inline UI script in
// a node:vm sandbox with a fake DOM, then runs every embedded example and
// checks that it completes successfully.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const html = readFileSync(path.join(root, 'playground.html'), 'utf8');
const bundle = readFileSync(path.join(root, 'dist', 'loom.bundle.js'), 'utf8');

// The inline application script is the <script> tag without a src attribute.
const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .filter((m) => !m[0].includes('src='))
  .map((m) => m[1]);
if (inlineScripts.length !== 1) throw new Error(`expected one inline script, found ${inlineScripts.length}`);

const exampleNames = [...html.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);

function makeElement(id) {
  return {
    id,
    value: '',
    textContent: '',
    className: '',
    listeners: Object.create(null),
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    dispatch(type) {
      for (const fn of this.listeners[type] || []) fn({ preventDefault() {}, key: 'Enter', ctrlKey: false, metaKey: false });
    },
  };
}

const elements = Object.create(null);
const document = {
  getElementById(id) {
    if (!elements[id]) elements[id] = makeElement(id);
    return elements[id];
  },
};

const context = {
  console,
  performance,
  document,
  setTimeout,
  clearTimeout,
};
context.globalThis = context;
context.window = context;
vm.createContext(context);

vm.runInContext(bundle, context, { filename: 'dist/loom.bundle.js' });
if (!context.Loom) throw new Error('bundle did not define globalThis.Loom');
vm.runInContext(inlineScripts[0], context, { filename: 'playground.html#inline' });

const select = document.getElementById('examples');
const runButton = document.getElementById('run');
const status = document.getElementById('status');
const outputElement = document.getElementById('output');

let failures = 0;
for (const name of exampleNames) {
  select.value = name;
  select.dispatch('change');
  runButton.dispatch('click');
  const ok = status.textContent === '运行成功';
  const out = outputElement.textContent;
  if (!ok || out.length === 0) {
    failures++;
    console.log(`  FAIL playground example '${name}': status=${JSON.stringify(status.textContent)} outputLength=${out.length}`);
    console.log(out.split('\n').slice(0, 8).join('\n'));
  } else {
    console.log(`  ok   playground example '${name}' (${out.length} chars)`);
  }
}

console.log(`\nLoom playground: ${exampleNames.length - failures}/${exampleNames.length} embedded examples ran successfully`);
if (failures) process.exitCode = 1;
