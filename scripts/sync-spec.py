"""Explicitly sync the public specification between this site and an iOS checkout."""
import argparse
import shutil
from pathlib import Path

ROOT_FILES = [
    'README.md',
    'ai-studio.md',
    'rules.md',
    'authentication.md',
    'comments.md',
    'openapi-next.md',
    'media.md',
    'server.md',
    'validation.md',
    'source.schema.json',
]
SYNC_FOLDERS = ['examples', 'demo', 'next']


def collect_folder_files(base: Path) -> list[str]:
    files = []
    for folder in SYNC_FOLDERS:
        target_dir = base / folder
        if not target_dir.is_dir():
            continue
        for path in target_dir.rglob('*'):
            if path.is_file() and '__pycache__' not in path.parts and not path.name.startswith('.'):
                files.append(str(path.relative_to(base)))
    return files


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('direction', choices=['import', 'export', 'check'])
    parser.add_argument('ios_repository', type=Path)
    args = parser.parse_args()

    site = Path(__file__).resolve().parent.parent / 'content'
    app = args.ios_repository.resolve() / 'docs/book-source'
    if not app.is_dir():
        parser.error('Expected an iOS checkout containing docs/book-source')

    if args.direction == 'check':
        names = sorted(
            set(ROOT_FILES)
            | set(collect_folder_files(site))
            | set(collect_folder_files(app))
        )
    else:
        origin = app if args.direction == 'import' else site
        names = list(ROOT_FILES) + sorted(collect_folder_files(origin))

    different = []
    for name in names:
        local, remote = site / name, app / name
        if args.direction == 'check':
            if not local.exists() or not remote.exists() or local.read_bytes() != remote.read_bytes():
                different.append(name)
        else:
            source, target = (remote, local) if args.direction == 'import' else (local, remote)
            if not source.exists():
                raise SystemExit(f'Missing source file: {source}')
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)

    if different:
        raise SystemExit('Specification drift:\n' + '\n'.join(different))
    print(f'{args.direction}: {len(names)} public specification files')


if __name__ == '__main__':
    main()
