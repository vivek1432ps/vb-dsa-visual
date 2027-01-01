"""Bounded snapshots of real Python execution, using the interpreter's trace hook."""
import builtins
import contextlib
import io
import json
import reprlib
import sys
import traceback

_FILENAME = "<workspace>"
_MAX_STEPS = 600
_MAX_OUTPUT = 8000
_MAX_VARIABLES = 30
_MAX_FRAMES = 16
_MAX_ITEMS = 40
_repr = reprlib.Repr()
_repr.maxstring = 160
_repr.maxother = 160
_repr.maxlist = 12
_repr.maxdict = 10

class TraceLimit(BaseException):
    pass

class LimitedOutput(io.StringIO):
    def write(self, text):
        remaining = max(0, _MAX_OUTPUT - self.tell())
        super().write(text[:remaining])
        return len(text)

def _display(value):
    try:
        return _repr.repr(value)
    except BaseException:
        return "<value unavailable>"

def _value(name, value):
    result = {"name": name, "type": type(value).__name__, "display": _display(value)}
    # Values are copied to strings immediately, never references to mutable Python objects.
    if type(value) in (list, tuple):
        result["items"] = [_display(item) for item in value[:_MAX_ITEMS]]
        result["length"] = len(value)
    elif type(value) is dict:
        result["entries"] = [[_display(key), _display(item)] for key, item in list(value.items())[:_MAX_ITEMS]]
        result["length"] = len(value)
    elif type(value) in (set, frozenset):
        result["items"] = sorted(_display(item) for item in list(value)[:_MAX_ITEMS])
        result["length"] = len(value)
    return result

def trace_program(source, input_text=""):
    steps = []
    output = LimitedOutput()
    queued_input = iter(input_text.splitlines())
    error = None

    def read_input(prompt=""):
        output.write(str(prompt))
        try:
            answer = next(queued_input)
        except StopIteration:
            raise EOFError("No more input. Add one input value per line in the input box.") from None
        output.write(answer + "\n")
        return answer

    def snapshot(frame, event, arg):
        # A line event occurs BEFORE that line executes. Function return events
        # expose the value before the frame disappears from the call stack.
        if frame.f_code.co_filename != _FILENAME:
            return None
        if len(steps) >= _MAX_STEPS:
            raise TraceLimit("Stopped after 600 trace events. Try a smaller input.")
        frames = []
        cursor = frame
        while cursor is not None and len(frames) < _MAX_FRAMES:
            if cursor.f_code.co_filename == _FILENAME:
                visible = ((key, val) for key, val in cursor.f_locals.items() if not key.startswith("__"))
                values = []
                for key, val in visible:
                    if len(values) >= _MAX_VARIABLES:
                        break
                    values.append(_value(key, val))
                frames.append({"function": cursor.f_code.co_name, "line": cursor.f_lineno, "variables": values})
            cursor = cursor.f_back
        step = {
            "line": frame.f_lineno,
            "event": event,
            "frames": list(reversed(frames)),
            "output": output.getvalue(),
        }
        if event == "return" and frame.f_code.co_name != "<module>":
            step["returned"] = _display(arg)
        elif event == "exception":
            step["exception"] = f"{arg[0].__name__}: {arg[1]}"
        steps.append(step)
        return snapshot

    local_builtins = dict(vars(builtins))
    local_builtins["input"] = read_input
    namespace = {"__name__": "__main__", "__builtins__": local_builtins}
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
        try:
            compiled = compile(source, _FILENAME, "exec")
            sys.settrace(snapshot)
            exec(compiled, namespace, namespace)
        except TraceLimit as exc:
            error = str(exc)
        except BaseException as exc:
            error = "".join(traceback.format_exception_only(type(exc), exc)).strip()
        finally:
            sys.settrace(None)
    # Preserve final output and an explicit stopped/error state, including syntax errors.
    final = {"line": steps[-1]["line"] if steps else 0,
             "event": "error" if error else "complete",
             "frames": steps[-1]["frames"] if steps else [],
             "output": output.getvalue()}
    if error:
        final["exception"] = error
    steps.append(final)
    return json.dumps({"steps": steps, "error": error})
