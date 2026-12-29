// Smoke test for the playground pages: loads the bundle and the inline UI script
// in a node:vm sandbox with a fake DOM, then runs every embedded example and
// checks that it completes successfully. Both the Chinese and the English page
// are checked.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const bundle = readFileSync(path.join(root, 'dist', 'loom.bundle.js'), 'utf8');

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

function checkPage(file, successText) {
  const html = readFileSync(path.join(root, file), 'utf8');

  // The inline application script is the <script> tag without a src attribute.
  const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .filter((m) => !m[0].includes('src='))
    .map((m) => m[1]);
  if (inlineScripts.length !== 1) throw new Error(`${file}: expected one inline script, found ${inlineScripts.length}`);

  const exampleNames = [...html.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);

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
  vm.runInContext(inlineScripts[0], context, { filename: `${file}#inline` });

  const select = document.getElementById('examples');
  const runButton = document.getElementById('run');
  const status = document.getElementById('status');
  const outputElement = document.getElementById('output');

  let failures = 0;
  for (const name of exampleNames) {
    select.value = name;
    select.dispatch('change');
    runButton.dispatch('click');
    const ok = status.textContent === successText;
    const out = outputElement.textContent;
    if (!ok || out.length === 0) {
      failures++;
      console.log(`  FAIL playground example '${name}' in ${file}: status=${JSON.stringify(status.textContent)} outputLength=${out.length}`);
      console.log(out.split('\n').slice(0, 8).join('\n'));
    } else {
      console.log(`  ok   playground example '${name}' in ${file} (${out.length} chars)`);
    }
  }
  return { file, total: exampleNames.length, failures };
}

const targets = [
  ['playground.html', '运行成功'],
  ['playground.en.html', 'Run succeeded'],
];

let totalExamples = 0;
let totalFailures = 0;
for (const [file, successText] of targets) {
  const result = checkPage(file, successText);
  totalExamples += result.total;
  totalFailures += result.failures;
}

console.log(`\nLoom playground: ${totalExamples - totalFailures}/${totalExamples} embedded examples ran successfully`);
if (totalFailures) process.exitCode = 1;
