import { emitKeypressEvents } from "node:readline";

export function admissionGate() {
  let resume;
  let barrier;
  return {
    get paused() {
      return Boolean(barrier);
    },
    toggle() {
      if (barrier) {
        resume();
        barrier = undefined;
      } else
        barrier = new Promise((resolve) => {
          resume = resolve;
        });
    },
    async wait(signal) {
      if (!barrier || signal.aborted) return;
      let release;
      const stopped = new Promise((resolve) => {
        release = resolve;
      });
      signal.addEventListener("abort", release, { once: true });
      try {
        await Promise.race([barrier, stopped]);
      } finally {
        signal.removeEventListener("abort", release);
      }
    },
  };
}

const clean = (text) =>
  String(text ?? "").replace(
    /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu,
    " ",
  );

export function monitor(
  tasks,
  cancel,
  input = process.stdin,
  output = process.stderr,
) {
  if (!input.isTTY || !output.isTTY)
    throw new Error("--watch requires a terminal");
  const controls = new Map(
    tasks.map(({ name }) => [name, new AbortController()]),
  );
  const gate = admissionGate();
  const jobs = new Map();
  let selected = 0,
    detail = false,
    closed = false,
    scheduled = false;
  const raw = input.isRaw;
  function render() {
    scheduled = false;
    if (closed) return;
    const cols = Math.max(1, output.columns - 2);
    const rows = Math.max(1, output.rows - 1);
    const list = [...jobs.values()];
    const current = list[selected];
    const counts = new Map();
    for (const job of list)
      counts.set(job.status, (counts.get(job.status) ?? 0) + 1);
    const lines = [
      [
        "UltraCodex",
        gate.paused ? "queue paused" : "",
        ...[...counts].map(([s, n]) => n + " " + s),
      ]
        .filter(Boolean)
        .join(" · "),
      "↑↓ select  Enter details  p pause/resume queue  Ctrl+X stop selected  Ctrl+C cancel all",
      "",
    ];
    const height = Math.max(1, rows - lines.length - (detail ? 6 : 0));
    const start = Math.max(0, selected - height + 1);
    for (const job of list.slice(start, start + height)) {
      const seconds = Math.max(
        0,
        Math.floor(((job.finished ?? Date.now()) - job.created) / 1000),
      );
      lines.push(
        [
          job === current ? "›" : " ",
          job.name,
          job.status,
          seconds + "s",
          job.error ?? job.progress ?? job.role,
        ].join("  "),
      );
    }
    if (detail && current)
      lines.push(
        "",
        current.role + " · " + (current.thread ?? "no thread"),
        current.task,
        current.progress,
        current.error ?? current.output,
        current.issues?.map((x) => x.issue).join(", "),
      );
    output.write(
      "\x1b[H\x1b[2J" +
        lines
          .slice(0, rows)
          .map((line) => clean(line).slice(0, cols))
          .join("\r\n"),
    );
  }
  function schedule() {
    if (!scheduled && !closed) {
      scheduled = true;
      setImmediate(render);
    }
  }
  function press(_, key) {
    if (key.ctrl && key.name === "c") cancel.abort();
    else if (key.ctrl && key.name === "x")
      controls.get([...jobs.keys()][selected])?.abort();
    else if (key.name === "p" && !key.ctrl) gate.toggle();
    else if (key.name === "up") selected = Math.max(0, selected - 1);
    else if (key.name === "down")
      selected = Math.max(0, Math.min(jobs.size - 1, selected + 1));
    else if (key.name === "return") detail = !detail;
    else if (key.name === "escape") detail = false;
    schedule();
  }
  emitKeypressEvents(input);
  input.setRawMode(true);
  input.on("keypress", press);
  output.on("resize", schedule);
  output.write("\x1b[?1049h\x1b[?25l");
  return {
    gate,
    taskSignals: new Map([...controls].map(([name, c]) => [name, c.signal])),
    emit(job) {
      jobs.set(job.name, job);
      schedule();
    },
    close() {
      if (closed) return;
      closed = true;
      output.off("resize", schedule);
      input.off("keypress", press);
      input.setRawMode(raw);
      input.pause();
      output.write("\x1b[?25h\x1b[?1049l");
    },
  };
}
