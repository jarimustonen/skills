"""Save or decode on one recording Mac; return metadata or one image, never video."""
import argparse
import math
import re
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
    import json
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


def changes(path, source):
    """Offer native-size crops for local changes, not a diagnosis."""
    dims = sp.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                            '-show_entries', 'stream=width,height', '-of', 'csv=s=x:p=0', str(path)])
    width, height = map(int, dims.split(b'x'))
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
    if args.command == 'changes':
        return changes(path, args.source)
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
    for name in ('sheet', 'frame', 'changes'):
        s = sub.add_parser(name)
        s.add_argument('source', help='configured HOST:ID or local MP4 path')
        if name == 'changes':
            continue
        s.add_argument('seconds', type=float)
        if name == 'sheet':
            s.add_argument('step', type=float, help='seconds between tiles')
        s.add_argument('--crop', nargs=4, type=int, metavar=('W', 'H', 'X', 'Y'))
    args = p.parse_args()
    if sys.argv[0] == '-':
        import json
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
