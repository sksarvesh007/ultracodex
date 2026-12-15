"""Run a stock Codex TUI against the loopback provider in native.test.mjs."""
import fcntl
import os
import pty
import select
import signal
import struct
import subprocess
import sys
import termios
import time

master, slave = pty.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 34, 160, 0, 0))
proc = subprocess.Popen(
    ["codex", "--no-alt-screen", "--sandbox", "read-only", sys.argv[1]],
    stdin=slave, stdout=slave, stderr=slave, start_new_session=True,
    env={**os.environ, "TERM": "xterm-256color", "LANG": "en_US.UTF-8"},
)
os.close(slave)
output = bytearray()
opened = None
try:
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if not select.select([master], [], [], 0.3)[0]:
            continue
        try:
            data = os.read(master, 32768)
        except OSError:
            break
        if not data:
            break
        output.extend(data)
        if b"\x1b[6n" in data:
            os.write(master, b"\x1b[1;1R")
        if opened is None and all(x in output for x in (b"/subagents", b"completed", b"integrated")):
            opened = len(output)
            os.write(master, b"/subagents")
            time.sleep(0.3)
            os.write(master, b"\r")
        if opened and all(label in output[opened:] for label in (b"Subagents", b"worker_1", b"worker_2", b"esc back")):
            break
finally:
    if proc.poll() is None:
        os.killpg(proc.pid, signal.SIGTERM)
    try:
        proc.wait(2)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        proc.wait()
    os.close(master)
sys.stdout.buffer.write(output)
