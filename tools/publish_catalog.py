"""Upload the public site only. No credentials or game builds belong in this tree."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import md5
import json
import os
from pathlib import Path
import re
from urllib.request import urlopen

WEB = 'https://khoitgamesprod.z5.web.core.windows.net/'
TYPES = {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
         '.svg':'image/svg+xml', '.webp':'image/webp', '.mp4':'video/mp4', '.txt':'text/plain'}


def priority(key):
    if key.startswith('catalog-assets/'): return 0
    if key == 'build.txt': return 4
    if key == 'index.html': return 3
    return 2 if key.endswith('/index.html') else 1


def policy(key, sha):
    prefix = f'catalog-assets/{sha}/'
    name = key.removeprefix(prefix)
    if name in {'theme.js','pad.svg','style.css','arcade.js','library.js'} or re.fullmatch(
        r'(?:covers/[a-z0-9-]+\.webp|clips/[a-z0-9-]+\.mp4)', name
    ):
        return 'public,max-age=31536000,immutable' if name != key else 'no-cache'
    if key in ('index.html','build.txt') or (re.fullmatch(r'[a-z][a-z0-9-]*/index\.html', key)
            and key.split('/')[0] not in {'admin','api','stats','catalog-assets'}):
        return 'no-cache'
    raise ValueError('Not a public catalog path: '+key)


def publish():
    from azure.core.exceptions import ResourceNotFoundError
    from azure.identity import AzureCliCredential
    from azure.storage.blob import ContainerClient, ContentSettings

    sha = os.environ['GITHUB_SHA']
    if not re.fullmatch('[a-f0-9]{40}', sha) or os.environ['GITHUB_REF'] != 'refs/heads/main':
        raise ValueError('Not a production build')
    store = ContainerClient('https://khoitgamesprod.blob.core.windows.net', '$web', credential=AzureCliCredential())
    root = Path('catalog-blob')
    games = json.loads(Path('games.json').read_text())
    pages = {'index.html','privacy/index.html','build.txt',*(g['id']+'/index.html' for g in games)}
    assets = {'theme.js','pad.svg','style.css','arcade.js','library.js'}
    for game in games:
        slug = game['id']
        assets.update({f'covers/{slug}.webp', f'clips/{slug}.mp4', f'clips/{slug}-small.mp4',
                       f'covers/{slug}-480.webp', f'covers/{slug}-768.webp'})
    names = pages | assets | {f'catalog-assets/{sha}/{f}' for f in assets}
    if (root/'build.txt').read_text().strip() != sha: raise ValueError('Marker mismatch')
    for key in names:
        policy(key,sha)
        if not (root/key).is_file() or (root/key).is_symlink(): raise ValueError(key)

    def put(key):
        data = (root/key).read_bytes()
        digest = md5(data, usedforsecurity=False).digest()
        content = ContentSettings(content_type=TYPES[Path(key).suffix],cache_control=policy(key,sha),content_md5=digest)
        blob = store.get_blob_client(key)
        try: old = blob.get_blob_properties().content_settings
        except ResourceNotFoundError: old = None
        if old and old.content_md5 == digest and old.cache_control == content.cache_control and old.content_type == content.content_type:
            return
        if old and not priority(key): raise ValueError('Immutable release changed: '+key)
        blob.upload_blob(data, overwrite=bool(priority(key)), content_settings=content)
        if blob.get_blob_properties().content_settings.content_md5 != digest: raise ValueError(key)

    def verify(key):
        with urlopen(WEB+key.removesuffix('index.html'),timeout=20) as response:
            if response.read() != (root/key).read_bytes() or response.headers['Cache-Control'] != policy(key,sha):
                raise ValueError('Unexpected website response for '+key)

    with ThreadPoolExecutor(6) as pool:
        for phase in range(5):
            batch = sorted(k for k in names if priority(k)==phase)
            list(pool.map(put,batch))
            list(pool.map(verify,batch))
    print(f'Published and verified {len(names)} public Blob paths at {sha}')


if __name__ == '__main__':
    publish()
