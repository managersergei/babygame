"""Сверка реплик с озвучкой: все литералы в A.say('...') и в полях say/ask/tip/keySay
должны иметь mp3 (имя = FNV-1a текста) в assets/voice/list.js. python3 tools/check_voice.py"""
import re, os, sys
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import json
lazy = json.load(open(os.path.join(BASE, 'src/build.json'), encoding='utf-8')).get('lazy', {})   # код, который игра догружает (lane3d.js)
src = '\n'.join(open(os.path.join(BASE, f), encoding='utf-8').read() for f in ['index.html'] + list(lazy))
lst = open(os.path.join(BASE, 'assets/voice/list.js'), encoding='utf-8').read()
have = set(re.findall(r'"([0-9a-f]{8})"', lst))
def fnv(s):
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h ^= b; h = (h * 0x01000193) & 0xffffffff
    return '%08x' % h
texts = set()
for m in re.finditer(r"(?:A\.say|sayAfter|sayNext)\((.*?)\);", src, re.S):
    texts.update(re.findall(r"'((?:[^'\\]|\\.)*)'", m.group(1)))
for m in re.finditer(r"\b(?:say|ask|tip|keySay)\s*:\s*'((?:[^'\\]|\\.)*)'", src):
    texts.add(m.group(1))
texts = {t.replace("\\'", "'") for t in texts if t.strip()}
# куски конкатенаций ('Скажи: ' + w) и одиночные слова-ключи — не реплики
texts = {t for t in texts if not t.endswith(' ') and not t.startswith(' ') and t not in ('!',) and (' ' in t or t.endswith('!') or t[:1].isupper())}
missing = sorted(t for t in texts if fnv(t) not in have)
print('реплик: %d, без озвучки: %d' % (len(texts), len(missing)))
for t in missing: print('  MISSING', fnv(t), repr(t))
if '--speed' in sys.argv:
    # Приёмка без ушей (П-46, П-47): темп в слогах в секунду и средняя громкость каждой реплики.
    import subprocess
    rows = []
    for t in sorted(texts):
        f = os.path.join(BASE, 'assets/voice', fnv(t) + '.mp3')
        if not os.path.exists(f): continue
        r = subprocess.run(['ffmpeg', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_threshold=-45dB:stop_duration=0.25,volumedetect', '-f', 'null', '-'],
                           capture_output=True, text=True).stderr
        tm = re.findall(r'time=(\d+):(\d+):([\d.]+)', r); vol = re.search(r'mean_volume: (-?[\d.]+)', r)
        if not tm or not vol: continue
        dur = int(tm[-1][0]) * 3600 + int(tm[-1][1]) * 60 + float(tm[-1][2])
        syl = len(re.findall('[аеёиоуыэюяАЕЁИОУЫЭЮЯ]', t))
        if dur > 0.2 and syl >= 4: rows.append((syl / dur, float(vol.group(1)), t))
    sp = sorted(r[0] for r in rows); med = sp[len(sp) // 2]
    print('темп: медиана %.1f слога/с по %d репликам' % (med, len(rows)))
    for v, db, t in sorted(rows, reverse=True):
        if v > med * 1.3 or db < -22 or db > -12: print('  %s %.1f сл/с  %.1f дБ  %s' % ('БЫСТРО' if v > med * 1.3 else 'ГРОМКОСТЬ', v, db, t))
sys.exit(1 if missing else 0)
