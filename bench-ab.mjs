import { readFileSync } from "node:fs";
import { compileSource, VM } from "./src/index.js";
const file = process.argv[2] || "benchmarks/props.loom";
const chunk = compileSource(readFileSync(file, "utf8"), { basePath: file });
let best = Infinity;
for (let i = 0; i < 7; i++) {
  const vm = new VM({ stdout: () => {} });
  const t = performance.now();
  vm.interpret(chunk);
  best = Math.min(best, performance.now() - t);
}
console.log(file, best.toFixed(1));
