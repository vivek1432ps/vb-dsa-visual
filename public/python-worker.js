/* global importScripts, loadPyodide */
importScripts("/pyodide-runtime/pyodide.js");

let runtime;
let tracer;

// Each worker owns a single interpreter. UI cancellation terminates the worker.
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ type: "status", message: "Loading Python runtime..." });
    runtime = await loadPyodide({ indexURL: "/pyodide-runtime/" });
    const response = await fetch("/python-trace.py");
    if (!response.ok) throw new Error("Could not load Python tracing module.");
    tracer = await response.text();
    runtime.runPython(tracer);
    self.postMessage({ type: "status", message: "Tracing your Python code...", running: true });
    runtime.globals.set("_workspace_source", data.source);
    runtime.globals.set("_workspace_input", data.input);
    const result = runtime.runPython("trace_program(_workspace_source, _workspace_input)");
    self.postMessage({ type: "result", ...JSON.parse(result) });
  } catch (error) {
    self.postMessage({ type: "failure", message: String(error) });
  }
};
