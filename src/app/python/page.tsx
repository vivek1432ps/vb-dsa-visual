"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import TopicNavigator from "@/components/TopicNavigator";
import { EXAMPLES } from "./examples";
import styles from "./page.module.css";

type Value = { name: string; type: string; display: string; items?: string[]; entries?: string[][]; length?: number };
type Frame = { function: string; line: number; variables: Value[] };
type Step = { line: number; event: string; frames: Frame[]; output: string; returned?: string; exception?: string };

const eventLabel: Record<string, string> = {
  call: "Enter function", line: "Before executing line", return: "Return from frame",
  exception: "Exception raised", error: "Execution stopped", complete: "Execution complete",
};

export default function PythonWorkspace() {
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [input, setInput] = useState("");
  const [example, setExample] = useState("0");
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(350);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Ready to run");
  const [error, setError] = useState("");
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const current = steps[index];
  const previous = steps[index - 1];
  const finished = current?.event === "complete" || current?.event === "error"; const active = current?.frames.at(-1);
  const prevActive = previous?.frames.at(-1);
  const variables = active?.variables ?? [];
  const lineCount = code.split("\n").length;

  function stopWorker() {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }

  useEffect(() => () => {
    workerRef.current?.terminate();
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  // Replay captured interpreter events independently from Python's execution.
  useEffect(() => {
    if (!playing || index >= steps.length - 1) return;
    const timer = setTimeout(() => setIndex(i => Math.min(i + 1, steps.length - 1)), speed);
    return () => clearTimeout(timer);
  }, [playing, index, steps.length, speed]);

  const isPlaying = playing && index < steps.length - 1;

  useEffect(() => {
    if (!current?.line || !editorRef.current || !gutterRef.current) return;
    const editor = editorRef.current;
    const lineTop = (current.line - 1) * 24;
    if (lineTop < editor.scrollTop || lineTop + 24 > editor.scrollTop + editor.clientHeight) {
      editor.scrollTop = Math.max(0, lineTop - 72);
      gutterRef.current.scrollTop = editor.scrollTop;
    }
  }, [current?.line]);

  function clearTrace() {
    stopWorker();
    setSteps([]);
    setIndex(0);
    setPlaying(false);
    setBusy(false);
    setStatus("Ready to run");
    setError("");
  }

  function updateCode(value: string) {
    clearTrace();
    setExample("custom");
    setCode(value);
  }

  function loadExample(value: string) {
    if (value === "custom") return;
    clearTrace();
    setExample(value);
    setCode(EXAMPLES[Number(value)].code);
    setInput("");
  }

  function run() {
    clearTrace();
    if (!code.trim()) {
      setError("Write some Python code first.");
      return;
    }
    if (code.length > 24000) {
      setError("Keep the program under 24,000 characters for this visualizer.");
      return;
    }
    setBusy(true);
    setStatus("Loading Python runtime...");
    const worker = new Worker("/python-worker.js");
    workerRef.current = worker;
    // Timeouts keep expensive or non-terminating programs off the UI thread.
    function deadline(ms: number) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        stopWorker();
        setBusy(false);
        setStatus("Stopped");
        setError("Python timed out. Try a smaller program or input.");
      }, ms);
    }
    deadline(60000);
    worker.onmessage = ({ data }) => {
      if (workerRef.current !== worker) return;
      if (data.type === "status") {
        setStatus(data.message);
        if (data.running) deadline(12000);
      } else if (data.type === "result") {
        stopWorker();
        setSteps(data.steps);
        setIndex(0);
        setBusy(false);
        setError(data.error ?? "");
        setStatus(data.error ? "Trace ready (stopped)" : "Trace ready");
      } else if (data.type === "failure") {
        stopWorker();
        setBusy(false);
        setStatus("Could not run");
        setError(data.message);
      }
    };
    worker.onerror = (event) => {
      if (workerRef.current !== worker) return;
      stopWorker();
      setBusy(false);
      setStatus("Could not run");
      setError(event.message || "Python worker could not start.");
    };
    worker.postMessage({ source: code, input });
  }

  function onEditorKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (!busy) run();
    } else if (event.key === "Tab") {
      event.preventDefault();
      const el = event.currentTarget;
      const start = el.selectionStart;
      updateCode(code.slice(0, start) + "    " + code.slice(el.selectionEnd));
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 4;
      });
    }
  }

  function goTo(step: number) {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(step, steps.length - 1)));
  }

  function togglePlayback() {
    if (!steps.length) return;
    if (isPlaying) setPlaying(false);
    else {
      if (index === steps.length - 1) setIndex(0);
      setPlaying(true);
    }
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.titleBar}>
        <div>
          <span className={styles.eyebrow}>LOGIC BUILDING · INTERACTIVE LAB</span>
          <h1><span className="gradient-text">Python</span> programming</h1>
          <p>Write real Python, inspect each line, and watch the interpreter&apos;s state change.</p>
        </div>
        <span className={styles.runtimeBadge}>● Local Python · WebAssembly</span>
      </header>

      <div className={styles.layout}>
        <section className={styles.leftColumn} aria-label="Code and output">
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Code editor</h2>
              <select aria-label="Example program" value={example} onChange={e => loadExample(e.target.value)} disabled={busy}>
                <option value="custom">Custom program</option>
                {EXAMPLES.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}
              </select>
            </div>
            <div className={styles.editorBox}>
              <div className={styles.gutter} ref={gutterRef} aria-hidden="true">
                {Array.from({ length: lineCount }, (_, i) => (
                  <div key={i} className={current?.line === i + 1 ? styles.activeLine : ""}>{i + 1}</div>
                ))}
              </div>
              <textarea
                ref={editorRef}
                aria-label="Python code"
                className={styles.editor}
                value={code}
                disabled={busy}
                onChange={e => updateCode(e.target.value)}
                onKeyDown={onEditorKey}
                onScroll={e => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop; }}
                spellCheck={false}
                wrap="off"
              />
            </div>
            <div className={styles.editorFooter}>
              <span>Python · {lineCount} lines · Ctrl + Enter</span>
              <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? "Running..." : "▶ Run code"}</button>
              {busy && <button className={styles.control} onClick={() => { clearTrace(); setStatus("Cancelled"); }}>Stop</button>}
            </div>
            <details className={styles.inputDetails}>
              <summary>Program input (optional)</summary>
              <textarea aria-label="Program input, one value per line" value={input} disabled={busy} placeholder="One value per line for input()" onChange={e => { clearTrace(); setInput(e.target.value); }} />
            </details>
          </div>
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Output console</h2>
              <span className={styles.muted}>At selected step</span>
            </div>
            <pre className={styles.console} aria-live="polite">{current?.output || (current ? "No output yet." : "Run Python to see output here.")}</pre>
            {error && <div className={styles.error} role="alert">{error}</div>}
          </div>
          <p className={styles.note}>Runs in your browser using Python WebAssembly. Standard library supported; external packages are not bundled. Use only trusted code. Long runs are capped.</p>
        </section>

        <section className={styles.panel + " " + styles.visualPanel} aria-label="Step-by-step execution animation">
          <div className={styles.panelHeader}>
            <div><h2>Execution animation</h2><p className={styles.muted}>Actual Python state, one event at a time</p></div>
            <span className={styles.status} role="status">{status}</span>
          </div>
          <div className={styles.controls}>
            <button aria-label="First step" className={styles.control} disabled={index === 0 || !steps.length} onClick={() => goTo(0)}>⏮</button>
            <button className={styles.control} disabled={index === 0 || !steps.length} onClick={() => goTo(index - 1)}>← Prev</button>
            <button className={styles.play} disabled={!steps.length} onClick={togglePlayback}>{isPlaying ? "Ⅱ Pause" : "▶ Play"}</button>
            <button className={styles.control} disabled={index >= steps.length - 1} onClick={() => goTo(index + 1)}>Next →</button>
            <button aria-label="Last step" className={styles.control} disabled={!steps.length || index === steps.length - 1} onClick={() => goTo(steps.length - 1)}>⏭</button>
            <label className={styles.speed}>Speed
              <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                <option value={800}>Slow</option><option value={350}>Normal</option><option value={100}>Fast</option>
              </select>
            </label>
          </div>
          <div className={styles.timeline}>
            <input aria-label="Execution step" type="range" min={0} max={Math.max(0, steps.length - 1)} value={index} disabled={!steps.length} onChange={e => goTo(Number(e.target.value))} />
            <span>{steps.length ? index + 1 : 0} / {steps.length} steps</span>
          </div>
          {!current ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>⌘</span>
              <h3>{busy ? "Preparing execution trace..." : "Ready to visualize"}</h3>
              <p>{busy ? "The interpreter runs in a separate worker." : "Choose an example or write your own code, then run it to explore variables, lists and the call stack."}</p>
            </div>
          ) : (
            <div className={styles.trace}>
              <div className={styles.eventCard} key={index}>
                <span className={styles.eventBadge}>{current.event === "call" && current.line === 0 ? "Start program" : eventLabel[current.event] ?? current.event}</span>
                {current.line > 0 && <span className={styles.lineLabel}>Line {current.line}</span>}
                <code>{code.split("\n")[current.line - 1] || (finished ? "Program finished" : "Point of entry")}</code>
                {current.returned !== undefined && <p className={styles.returned}>Returned: {current.returned}</p>}
                {current.exception && <p className={styles.error}>{current.exception}</p>}
              </div>

              <div className={styles.sectionHeading}><h3>Variable memory</h3><span>{active?.function === "<module>" ? "Global scope" : active?.function ?? "No active frame"}</span></div>
              {variables.length ? (
                <div className={styles.variables}>
                  {variables.map(value => {
                    const oldValue = prevActive?.function === active?.function ? prevActive?.variables.find(v => v.name === value.name) : undefined;
                    return <VariableCard key={value.name} value={value} oldValue={oldValue} />;
                  })}
                </div>
              ) : <p className={styles.placeholder}>No user variables in this frame yet.</p>}
              <div className={styles.sectionHeading}><h3>{finished ? "Final frame snapshot" : "Call stack"}</h3><span>{current.frames.length} frame{current.frames.length !== 1 ? "s" : ""}</span></div>
              <div className={styles.stack}>
                {[...current.frames].reverse().map((frame, i) => (
                  <div key={current.frames.length - i} className={styles.frame + (i === 0 ? " " + styles.topFrame : "")}>
                    <div><strong>{frame.function === "<module>" ? "Global / main" : frame.function + "()"}</strong><span>Line {frame.line} · {finished ? "last recorded" : i === 0 ? "active" : "waiting"}</span></div>
                    <small>{frame.variables.map(v => v.name + " = " + v.display).join(" · ") || "No local variables"}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      <TopicNavigator currentSlug="python" />
    </div>
  );
}

function VariableCard({ value, oldValue }: { value: Value; oldValue?: Value }) {
  const changed = !oldValue || oldValue.display !== value.display || JSON.stringify(oldValue.items) !== JSON.stringify(value.items) || JSON.stringify(oldValue.entries) !== JSON.stringify(value.entries);
  return (
    <div className={styles.variable + (changed ? " " + styles.changed : "") + (value.items || value.entries ? " " + styles.wide : "")}>
      <div className={styles.variableHeader}><strong>{value.name}</strong><span>{value.type}{value.length !== undefined ? " · " + value.length : ""}</span></div>
      {value.items ? (
        <div className={styles.array}>
          {value.items.map((item, i) => <div key={i} className={styles.cell + (oldValue?.items?.[i] !== item ? " " + styles.cellChanged : "")}><span>{value.type === "set" || value.type === "frozenset" ? "item" : i}</span><code>{item}</code></div>)}
          {!value.items.length && <code>[]</code>}
          {value.length !== undefined && value.length > value.items.length && <span>+ {value.length - value.items.length} more</span>}
        </div>
      ) : value.entries ? (
        <div className={styles.array}>
          {value.entries.map(([key, item]) => <div key={key} className={styles.cell + (oldValue?.entries?.find(pair => pair[0] === key)?.[1] !== item ? " " + styles.cellChanged : "")}><span>{key}</span><code>{item}</code></div>)}
          {!value.entries.length && <code>{"{}"}</code>}
          {value.length !== undefined && value.length > value.entries.length && <span>+ {value.length - value.entries.length} more</span>}
        </div>
      ) : <code className={styles.scalar}>{value.display}</code>}
    </div>
  );
}
