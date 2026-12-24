"""Run after npm ci --omit=dev in stats/. Output is never served by the arcade."""
from pathlib import Path
import json,zipfile
root=Path(__file__).resolve().parent
games=json.loads((root.parent/'games.json').read_text())
with zipfile.ZipFile(root/'stats.zip','w',zipfile.ZIP_DEFLATED) as out:
    for name in ['index.js','model.js','package.json','package-lock.json','host.json']:
        out.write(root/name,name)
    out.writestr('catalog.json',json.dumps({game['id']:True for game in games}))
    for file in (root/'node_modules').rglob('*'):
        if file.is_file() and not file.is_symlink():
            out.write(file,file.relative_to(root).as_posix())
