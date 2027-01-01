import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPyodide } from "pyodide";

const py = await loadPyodide();
py.runPython(await readFile(new URL("../public/python-trace.py", import.meta.url), "utf8"));
function trace(source, input = "") {
  py.globals.set("_test_source", source);
  py.globals.set("_test_input", input);
  return JSON.parse(py.runPython("trace_program(_test_source, _test_input)"));
}

const merge = trace(`def merge(left, right):
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged += left[i:] + right[j:]
    return merged

def merge_sort(arr):
    if len(arr) <= 1:
        return arr
    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])
    return merge(left, right)

print(merge_sort([5, 3, 8, 6, 7, 2]))`);
assert.equal(merge.error, null);
assert.equal(merge.steps.at(-1).output.trim(), "[2, 3, 5, 6, 7, 8]");
assert(merge.steps.some(s => s.frames.length >= 4));
assert(merge.steps.some(s => s.event === "return" && s.returned === "[2, 3, 5, 6, 7, 8]"));
const lists = trace("x = [3, 1]\nx[0], x[1] = x[1], x[0]\nprint(x)");
assert(lists.steps.some(s => s.frames.at(-1).variables.some(v => v.name === "x" && v.items?.join(",") === "3,1")));
assert(lists.steps.some(s => s.frames.at(-1).variables.some(v => v.name === "x" && v.items?.join(",") === "1,3")));
assert.equal(trace("print(int(input('Number: ')) * 2)", "7").steps.at(-1).output, "Number: 7\n14\n");
assert.match(trace("x =").error, /SyntaxError/);
assert.match(trace("1/0").error, /ZeroDivisionError/);
assert.match(trace("while True:\n    pass").error, /600 trace events/);
const dict = trace("d = {}\nd['a'] = 1\nprint(d)");
assert(dict.steps.some(s => s.frames.at(-1).variables.some(v => v.entries?.[0]?.[1] === "1")));
assert.equal(trace("print('fresh namespace')").steps.at(-1).output.trim(), "fresh namespace");
console.log("Python trace tests passed: recursion, list mutations, input, syntax/runtime errors, limits, dictionary and isolation.");
