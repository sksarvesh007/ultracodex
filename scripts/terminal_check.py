"""Run Codex TUI against the loopback provider in native.test.mjs."""
import fcntl
import os
import pty
import re
import select
import signal
import struct
import subprocess
import sys
import termios
import time

native = os.environ.get("UC_NATIVE_BIN")
if native:
    import pyte
    screen = pyte.Screen(160, 34)
    stream = pyte.ByteStream(screen)
    args = ["node", os.path.join(os.path.dirname(__file__), "../src/cli.mjs"), "open"]
else:
    args = ["codex", "--no-daemon", "--no-alt-screen"]

master, slave = pty.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 34, 160, 0, 0))
proc = subprocess.Popen(
    args + ["--sandbox", "read-only", sys.argv[1]],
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
        if native:
            stream.feed(data)
            rows = screen.display

            if opened is None:
                for y, row in enumerate(rows):
                    if "UltraCodex" in row and "2 Running" in row:
                        x = row.index("UltraCodex") + 3
                        time.sleep(.35)
                        opened = (x, y+1)
                        os.write(master, f"\x1b[<35;{x};{y+1}M".encode())
                        time.sleep(.2)
                        os.write(master, f"\x1b[<0;{x};{y+1}M".encode())
                        time.sleep(.1)
                        os.write(master, f"\x1b[<0;{x};{y+1}m".encode())
                        break
            elif "Live subagents" in " ".join(rows) and all(name in " ".join(rows) for name in ("worker_1", "worker_2")):
                print("UC_CLICK_OK", opened)
                break
            continue
        plain = re.sub(rb"\x1b\[[0-9;?]*[a-zA-Z]", b"", output)
        if opened is None and re.search(rb"UltraCodex\s*2\s*running\s*/subagents", plain):
            opened = len(output)
            # Wait for the running footer to settle before opening the picker.
            time.sleep(0.5)
            os.write(master, b"/subagents")
            time.sleep(0.3)
            os.write(master, b"\r")
        if opened and all(label in output[opened:] for label in (b"Subagents", b"worker_1", b"worker_2", b"esc", b"back")):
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
if native:
    print("Click coordinates", opened, "mouse capture", b"1006h" in output)
    print([r.strip()[:80] for r in screen.display if r.strip()][-6:])
else:
    sys.stdout.buffer.write(output)
