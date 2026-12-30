"""Publish a checked Blood game to its own container. Old releases stay, so going back is one step.

    python3 blood/publish.py <game> <out folder>

Runs in the game's own GitHub Actions, signed in as an identity that can only write that game's container.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen
import hashlib
import os
import re
import subprocess
import sys

import brotli
from azure.core.exceptions import ResourceNotFoundError
from azure.identity import AzureCliCredential
from azure.storage.blob import ContainerClient, ContentSettings

ACCOUNT = 'https://khoitgamesprod.blob.core.windows.net'
HERE = Path(__file__).parent
MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
        '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm'}


def publish(game, folder):
    sha = os.environ['GITHUB_SHA']
    assert re.fullmatch('[a-f0-9]{40}', sha) and os.environ['GITHUB_REF'] == 'refs/heads/main'
    assert re.fullmatch('[a-z0-9]{3,40}', game) and (folder / 'build.txt').read_text().strip() == sha
    files = sorted(folder.iterdir())
    for file in files:
        if file.is_symlink() or not file.is_file() or file.suffix not in MIME:
            raise ValueError(file)
    blob = ContainerClient(ACCOUNT, game, credential=AzureCliCredential())
    root = f'{ACCOUNT}/{game}/'
    release = f'releases/{sha}/'
    try:
        previous = blob.get_blob_client('build.txt').get_blob_properties().metadata
    except ResourceNotFoundError:
        previous = {}
    updated = previous['gameupdated'] if previous.get('revision') == sha else datetime.now(timezone.utc).isoformat()
    metadata = {'revision': sha, 'gameupdated': updated}

    def put(name, data, cache, meta=None):
        # The arcade's edge doesn't compress WebAssembly, so it is stored that way.
        packed = name.endswith('.wasm')
        if packed:
            data = brotli.compress(data, quality=11, lgwin=22)
        digest = hashlib.md5(data, usedforsecurity=False).digest()
        settings = ContentSettings(content_type=MIME[Path(name).suffix], cache_control=cache, content_md5=digest,
                                   content_encoding='br' if packed else None)
        target = blob.get_blob_client(name)
        target.upload_blob(data, overwrite=True, content_settings=settings, metadata=meta)
        props = target.get_blob_properties()
        assert props.size == len(data) and props.content_settings.content_md5 == digest

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda f: put(release + f.name, f.read_bytes(), 'public,max-age=31536000,immutable'), files))
    print(f'Checked {len(files)} release files for {game} at {sha}', flush=True)
    page = (folder / 'index.html').read_text()
    assert '<head>' in page and '<base ' not in page
    current = {'index.html': page.replace('<head>', f'<head><base href="./{release}">', 1).encode(),
               'build.txt': (folder / 'build.txt').read_bytes()}
    saved = {}
    for name in current:
        try:
            stream = blob.download_blob(name)
            saved[name] = (stream.readall(), stream.properties.metadata)
        except ResourceNotFoundError:
            saved[name] = None
    try:
        put('index.html', current['index.html'], 'no-cache', metadata)
        subprocess.run(['node', str(HERE / 'check.mjs'), '--live', root + 'index.html', sha], check=True, timeout=240)
        put('build.txt', current['build.txt'], 'no-cache', metadata)
        for name, data in current.items():
            with urlopen(root + name, timeout=20) as response:
                assert response.read() == data and response.headers['x-ms-meta-gameupdated'] == updated
    except BaseException:
        for name, old in saved.items():
            if old:
                put(name, old[0], 'no-cache', old[1])
            else:
                try:
                    blob.delete_blob(name)
                except ResourceNotFoundError:
                    pass
        raise
    print('Published and played', root, sha)


if __name__ == '__main__':
    publish(sys.argv[1], Path(sys.argv[2]))
