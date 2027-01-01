"""Style 01 runner: one picture per call, no automatic retries.

Shows the exact request by default. Only --send makes a PAID request.
Prompts are read from STYLE-01-PLAN.md and HOUSE-STYLES.md so the plan is what gets sent.
The API key comes from OPENAI_API_KEY (any placeholder when a proxy adds the real one).
"""
import argparse, base64, hashlib, json, os, re, time
from pathlib import Path
import requests

HERE = Path(__file__).resolve().parent
OUT = HERE / 'results'
SETTINGS = {'model': 'gpt-image-2.6-sunburst', 'quality': 'high', 'size': '1024x1536', 'output_format': 'png', 'n': 1}


def prompt(n):
    plan = 'HOUSE-STYLES.md' if n >= 13 else 'STYLE-01-PLAN.md'
    text = (HERE / plan).read_text(encoding='utf-8')
    found = re.search(rf'^### {n}\. .*?```text\n(.*?)\n```', text, re.S | re.M)
    if not found:
        raise SystemExit(f'No prompt {n} in the plan')
    return found.group(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('picture', type=int, choices=range(1, 21))
    ap.add_argument('--winner', type=int, choices=(2, 3, 4), help='needed for pictures 5 and 6')
    ap.add_argument('--send', action='store_true', help='make the PAID request')
    ap.add_argument('--ref', type=Path, action='append', help='picture 20: outside style reference; never stored in the project')
    a = ap.parse_args()
    if (a.picture == 20) != bool(a.ref):
        ap.error('--ref is needed for picture 20 and only for it')
    if a.picture in (5, 6) and not a.winner:
        ap.error('pictures 5 and 6 need --winner')
    base = {8: 7, 9: 7, 10: 8, 13: 12, 14: 12, 15: 12, 16: 12, 17: 12, 18: 12, 19: 12}.get(a.picture, 1)
    refs = [] if a.picture == 1 else [OUT / f'picture-{base}.png']
    if a.picture == 12:
        refs = [OUT / 'picture-11.png', OUT / 'picture-10.png']
    if a.ref:
        refs = a.ref
    if a.picture in (5, 6):
        refs.append(OUT / f'picture-{a.winner}.png')
    data = {**SETTINGS, 'prompt': prompt(a.picture)}
    url = 'https://api.openai.com/v1/images/' + ('edits' if refs else 'generations')
    print(url, json.dumps(SETTINGS), 'attached:', [r.name for r in refs], '\n\n' + data['prompt'])
    if not a.send:
        print('\nDry run. Nothing sent.')
        return
    target = OUT / f'picture-{a.picture}.png'
    if target.exists():
        raise SystemExit(f'{target.name} already exists; not overwriting')
    blobs = [r.read_bytes() for r in refs]
    OUT.mkdir(exist_ok=True)
    head = {'Authorization': 'Bearer ' + os.environ['OPENAI_API_KEY']}
    start = time.time()
    if refs:
        files = [('image[]', (r.name, b, 'image/png')) for r, b in zip(refs, blobs)]
        res = requests.post(url, headers=head, data=data, files=files, timeout=600)
    else:
        res = requests.post(url, headers=head, json=data, timeout=600)
    if not res.ok:
        raise SystemExit(f'Failed, not retried: HTTP {res.status_code} {res.text[:800]}')
    body = res.json()
    target.write_bytes(base64.b64decode(body['data'][0]['b64_json']))
    meta = {'endpoint': url, 'settings': SETTINGS, 'prompt': data['prompt'], 'seconds': round(time.time() - start, 1),
            'attached': [{'name': r.name, 'sha256': hashlib.sha256(b).hexdigest()} for r, b in zip(refs, blobs)],
            'usage': body.get('usage'), 'created': body.get('created')}
    target.with_suffix('.json').write_text(json.dumps(meta, indent=2), encoding='utf-8')
    print('Saved', target, json.dumps(meta['usage']))


if __name__ == '__main__':
    main()
