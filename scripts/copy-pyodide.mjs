// Copy only the pinned runtime assets needed for offline, browser-local Python.
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = join(root, "node_modules", "pyodide");
const target = join(root, "public", "pyodide-runtime");
await mkdir(target, { recursive: true });
for (const name of ["pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]) {
  await copyFile(join(source, name), join(target, name));
}
