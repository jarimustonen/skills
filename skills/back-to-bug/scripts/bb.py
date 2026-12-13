"""Save or decode on one recording Mac; return metadata or one image, never video."""
import argparse
import json
import math
import re
import tempfile
from collections import Counter
from pathlib import Path
import shlex
import socket
import subprocess as sp
import sys

def recording_macs():
    config = Path.home() / '.config/back-to-bug/hosts'
    if not config.exists():
        if sys.platform == 'darwin':
            return ['local'], 'local'
        sys.exit(f'Provide a local MP4 or configure recording Macs in {config}. See setup.md.')
    entries = config.read_text().split()
    defaults = [n[1:] for n in entries if n.startswith('*')]
    if len(defaults) > 1:
        sys.exit(f'Mark at most one default recording Mac in {config}.')
    names = [n[1:] if n.startswith('*') else n for n in entries]
    if not names or not all(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*', n) for n in names):
        sys.exit(f'Expected one SSH host alias per line in {config}.')
    default = defaults[0] if defaults else names[0] if len(names) == 1 else None
    return names, default


def hosts():
    return recording_macs()[0]


def control(command, host):
    app = '/Applications/Back to Bug.app/Contents/MacOS/BackToBug'
    try:
        result = sp.run([app, command, '--json'], stdout=sp.PIPE, text=True, timeout=40)
    except (OSError, sp.TimeoutExpired) as error:
        sys.exit(f'{error}. Check list and setup.md.')
    if result.returncode:
        print(result.stdout, file=sys.stderr)
        sys.exit(result.returncode)
    try:
        report = json.loads(result.stdout)
    except ValueError:
        sys.exit('No CLI report. Check list and setup.md.')
    if report.get('command') != command or report.get('status') != 'ok':
        sys.exit('Unexpected CLI report. Check list and setup.md.')
    if command == 'save':
        path = Path(report.get('path') or '')
        if not path.is_file() or path.suffix != '.mp4' or not path.stat().st_size:
            sys.exit('Could not verify exported MP4. Check list before retrying.')
        print(f'{host}:{path.stem.split()[-1]}', path)
    else:
        print(result.stdout.strip())


def run(host, args):
    if host == 'local' or host == socket.gethostname().split('.')[0]:
        cmd = ['python3', '-', *args]
    else:
        cmd = ['ssh', '-T', '-oBatchMode=yes', '-oConnectTimeout=5', host,
               shlex.join(['python3', '-', *args])]
    return sp.run(cmd, input=Path(__file__).read_bytes()).returncode


def dimensions(path):
    dims = sp.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                            '-show_entries', 'stream=width,height', '-of', 'csv=s=x:p=0', str(path)])
    return tuple(map(int, dims.split(b'x')))


# Work at thumbnail resolution, but keep every decoded frame, including brief flashes.
COLS, ROWS = 160, 90


def regions(before, current):
    """Group nearby changes without joining a distant cursor to a notification."""
    cells = {}
    for i, (a, b) in enumerate(zip(before, current)):
        if abs(a - b) >= 30:
            cells.setdefault((i % COLS // 4, i // COLS // 3), []).append(i)
    if len(cells) > 400:  # widespread motion, e.g. scrolling
        return
    while cells:
        cell, pixels = cells.popitem()
        stack = [cell]
        while stack:
            x, y = stack.pop()
            for u in range(x - 1, x + 2):
                for v in range(y - 1, y + 2):
                    group = cells.pop((u, v), None)
                    if group:
                        pixels.extend(group)
                        stack.append((u, v))
        if len(pixels) < 12:
            continue
        xs = [i % COLS for i in pixels]
        box = min(xs), min(pixels) // COLS, max(xs) + 1, max(pixels) // COLS + 1
        if box[2] - box[0] >= 7 and area(box) < COLS * ROWS / 3:
            yield box, pixels


def area(box):
    return (box[2] - box[0]) * (box[3] - box[1])


def overlaps(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    return w > 0 and h > 0 and 2 * w * h >= min(area(a), area(b))


def scan(stream):
    previous = stream.read(COLS * ROWS)
    active, completed = [], []
    index = 0
    while True:
        frame = stream.read(COLS * ROWS)
        if not frame:
            break
        index += 1
        if len(frame) != COLS * ROWS:
            sys.exit('Incomplete video frame; inspect a sheet instead.')
        if frame == previous:
            continue
        for box, pixels in regions(previous, frame):
            event = next((e for e in reversed(active) if overlaps(e['box'], box)), None)
            if event is None:
                sample = pixels[::max(1, len(pixels) // 64)]
                active.append(dict(box=box, start=index, last=index, count=1,
                                   baseline=[(i, previous[i]) for i in sample]))
                continue
            event['last'] = index
            event['count'] += 1
            baseline = event['baseline']
            if sum(abs(frame[i] - value) < 20 for i, value in baseline) >= 0.7 * len(baseline):
                active.remove(event)
                completed.append(event)
        previous = frame
    return completed, active, index


def events(path, args):
    width, height = dimensions(path)
    # Keep timestamps from the same decode, even for variable-rate screen recordings.
    vf = f'scale={COLS}:{ROWS},format=gray,showinfo=checksum=0'
    cmd = ['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-i', str(path), '-map', '0:v:0',
           '-vf', vf, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']
    with tempfile.TemporaryFile() as log:
        with sp.Popen(cmd, stdout=sp.PIPE, stderr=log) as proc:
            closed, pending, last = scan(proc.stdout)
        log.seek(0)
        text = log.read().decode(errors='replace')
    times = [float(t) for t in re.findall(r'\bpts_time:\s*(\S+)', text)]
    if proc.returncode or len(times) != last + 1:
        sys.exit('Cannot align decoded frames with timestamps. Try changes or sheet.\n' + text[-400:])

    # Count repeat flashes in the same part of the screen (e.g. blinking indicators).
    def location(e):
        x, y, right, bottom = e['box']
        return (x + right) // 16, (y + bottom) // 12

    repeats = Counter(map(location, closed))

    def rank(e):
        # Prefer returns to baseline and quiet regions over persistent animation.
        start = times[e['start']]
        end = times[e['last']]
        transient = e.get('returned') and end - start <= 10
        noise = math.log2(e['count']) / 2 + math.log2(max(1, repeats[location(e)]))
        return (3 if transient else 0) + start / max(times[-1], 0.001) - noise

    for e in closed:
        e['returned'] = True
    selected = []
    for e in sorted(closed + pending, key=rank, reverse=True):
        if any(overlaps(e['box'], item['box']) and
               (repeats[location(e)] > 4 or abs(times[e['start']] - times[item['start']]) < 2)
               for item in selected):
            continue
        selected.append(e)
        if len(selected) == args.limit:
            break

    def seek(i):
        # Input -ss returns the first frame at or after the seek position.
        return round(max(0, (times[i-1] + times[i]) / 2), 6) if i else 0

    result = []
    for e in selected:
        x, y, right, bottom = e['box']
        x = max(0, x * width // COLS - 80) // 2 * 2
        y = max(0, y * height // ROWS - 50) // 2 * 2
        w = min(width, math.ceil(right * width / COLS) + 80) // 2 * 2 - x
        h = min(height, math.ceil(bottom * height / ROWS) + 50) // 2 * 2 - y
        start = e['start']
        returned = e.get('returned', False)
        end = e['last'] if returned else last
        middle = (start + end - 1) // 2 if returned else start
        frames = {'before': seek(start - 1), 'during': seek(middle)}
        if end > middle:
            frames['after' if returned else 'later'] = seek(end)
        result.append(dict(onset=times[start], returned=returned, crop=[w, h, x, y], frames=frames))
    if args.json:
        print(json.dumps(result))
    elif not result:
        print('No local candidates; inspect changes or sheet instead.')
    else:
        for n, item in enumerate(result, 1):
            print(f"Candidate {n} at {item['onset']:.3f}s")
            for label, t in item['frames'].items():
                print(label, 'frame', shlex.quote(args.source), t, '--crop', *item['crop'])


def changes(path, source):
    """Offer native-size crops for local changes, not a diagnosis."""
    width, height = dimensions(path)
    data = sp.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path), '-an',
                            '-vf', 'fps=5,tblend=all_mode=difference,bbox=min_val=48,metadata=print:file=-',
                            '-f', 'null', '-'], text=True)
    found = False
    for block in data.split('frame:')[1:]:
        box = dict(re.findall(r'lavfi\.bbox\.(\w+)=(\d+)', block))
        if not box or int(box['w']) < 40:
            continue
        t = float(block.split('pts_time:')[1].split()[0])
        x = max(0, int(box['x1']) - 160) // 2 * 2
        y = max(0, int(box['y1']) - 100) // 2 * 2
        w = min(width, int(box['x2']) + 162) // 2 * 2 - x
        h = min(height, int(box['y2']) + 102) // 2 * 2 - y
        found = True
        print(f'frame {shlex.quote(source)} {t + 0.1:.2f} --crop {w} {h} {x} {y}')
    if not found:
        print('No large changes detected; inspect a sheet instead.', file=sys.stderr)


def render(path, args):
    if args.command == 'events':
        return events(path, args)
    if args.command == 'changes':
        return changes(path, args.source)
    if args.command == 'overview':
        # A freshly saved HOST:ID has no duration on the agent machine.
        raw = sp.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                               '-show_entries', 'stream=duration', '-of', 'csv=p=0', str(path)])
        try:
            duration = float(raw)
        except ValueError:
            sys.exit('Unknown video duration; use sheet with an explicit interval.')
        if not math.isfinite(duration) or duration <= 0:
            sys.exit('Invalid video duration; use sheet with an explicit interval.')
        args = argparse.Namespace(command='sheet', seconds=0, step=duration / 20, crop=None)
    seconds = args.seconds
    if not math.isfinite(seconds) or seconds < 0:
        raise ValueError('seconds must be finite and nonnegative')
    filters = []
    if args.crop:
        filters.append('crop=' + ':'.join(map(str, args.crop)))
    codec = 'png'
    if args.command == 'sheet':
        step = float(args.step)
        if not math.isfinite(step) or step <= 0:
            raise ValueError('step must be finite and positive')
        filters += [f'fps=1/{step}:round=up', 'scale=320:-2', 'tile=4x5']
        codec = 'mjpeg'
    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(seconds), '-i', str(path)]
    if filters:
        cmd += ['-vf', ','.join(filters)]
    sp.run(cmd + ['-frames:v', '1', '-abort_on', 'empty_output', '-c:v', codec,
                  '-q:v', '2', '-f', 'image2pipe', '-'], check=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest='command', required=True)
    sub.add_parser('list')
    for name in ('save', 'status'):
        sub.add_parser(name).add_argument('host', nargs='?', help='configured recording Mac')
    overview = sub.add_parser('overview', help='sample the entire clip into one 4x5 JPEG on stdout')
    overview.add_argument('source', help='configured HOST:ID or local MP4 path')
    for name in ('sheet', 'frame', 'changes', 'events'):
        s = sub.add_parser(name)
        s.add_argument('source', help='configured HOST:ID or local MP4 path')
        if name == 'events':
            s.add_argument('--limit', type=int, default=2, choices=range(1, 11), help='candidate count (default: 2)')
            s.add_argument('--json', action='store_true', help='emit crop and seek positions as JSON')
            continue
        if name == 'changes':
            continue
        s.add_argument('seconds', type=float)
        if name == 'sheet':
            s.add_argument('step', type=float, help='seconds between tiles')
        s.add_argument('--crop', nargs=4, type=int, metavar=('W', 'H', 'X', 'Y'))
    args = p.parse_args()
    if sys.argv[0] == '-':
        import plistlib
        if sys.platform != 'darwin':
            sys.exit('Replay discovery runs on macOS. See setup.md.')
        if args.command in ('save', 'status'):
            return control(args.command, args.host)
        prefs = sp.run(['defaults', 'export', 'app.backtobug.mac', '-'], stdout=sp.PIPE, stderr=sp.DEVNULL)
        settings = json.loads(plistlib.loads(prefs.stdout).get('settings', '{}')) if prefs.returncode == 0 else {}
        folder = Path(settings.get('folderPath') or Path.home() / 'Movies/Back to Bug')
        if not folder.is_dir():
            sys.exit(f'Replay folder unavailable: {folder}. See setup.md.')
        paths = sorted((f for f in folder.iterdir() if f.name.startswith('Back to Bug ') and
                        f.suffix == '.mp4' and not f.is_symlink() and f.is_file()), reverse=True)
        if args.command == 'list':
            print(folder, flush=True)
            for path in paths[:6]:
                print(path.name, flush=True)
                sp.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                        'stream=width,height,duration', '-of', 'compact=p=0', str(path)])
            return
        matches = [f for f in paths if f.stem.split()[-1] == args.source.split(':')[-1]]
        if len(matches) != 1:
            sys.exit('Expected one matching replay ID')
        render(matches[0], args)
    elif args.command in ('save', 'status'):
        names, default = recording_macs()
        host = args.host or default
        if host not in names:
            p.error('Choose one configured recording Mac: ' + ', '.join(names))
        sys.exit(run(host, [args.command, host]))
    elif args.command == 'list':
        verified = False
        for host in hosts():
            print(host, flush=True)
            if run(host, ['list']):
                print(host, 'not verified', file=sys.stderr)
            else:
                verified = True
        if not verified:
            sys.exit('No recording Mac verified. See setup.md.')
    elif ':' in args.source and not Path(args.source).is_file():
        host, key = args.source.split(':', 1)
        if host not in hosts() or not key.isalnum():
            p.error('expected a configured HOST:ID or a local MP4 path')
        sys.exit(run(host, sys.argv[1:]))
    else:
        render(Path(args.source).resolve(strict=True), args)


if __name__ == '__main__':
    main()
