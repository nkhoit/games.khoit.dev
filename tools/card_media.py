"""Generate compact previews from the shipping originals (Pillow and ffmpeg)."""
import json
from pathlib import Path
import subprocess
import sys
from PIL import Image


def generate(slug):
    path = Path('public/covers') / f'{slug}.webp'
    with Image.open(path) as image:
        for width in (480, 768):
            resized = image.resize((width, width * 9 // 16), Image.Resampling.LANCZOS)
            dest = path.with_stem(f'{slug}-{width}')
            resized.save(dest, quality=87, method=6)
            if dest.stat().st_size >= path.stat().st_size:
                raise ValueError(f'Check encoded cover: {dest}')
    video = Path('public/clips') / f'{slug}.mp4'
    dest = video.with_stem(f'{slug}-small')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(video),'-map','0:v:0',
                    '-vf','scale=576:324:flags=lanczos','-an','-c:v','libx264','-pix_fmt','yuv420p',
                    '-crf','22','-preset','slow','-threads','4','-movflags','+faststart',str(dest)],check=True)
    if dest.stat().st_size >= video.stat().st_size:
        raise ValueError(f'Check encoded clip: {dest}')


if __name__ == '__main__':
    games = {g['id'] for g in json.loads(Path('games.json').read_text())}
    for game in sys.argv[1:] or sorted(games):
        if game not in games: raise ValueError(game)
        generate(game)
