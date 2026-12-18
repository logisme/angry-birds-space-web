# -*- coding: utf-8 -*-
"""Prepare web assets for AngryBirdsWeb from the extracted PC 1.4.1 data pack,
using the original levelOrder (level sequence + story comics)."""
import os, json, shutil, re

ROOT = r'm:\愤怒的小鸟'
PACK = os.path.join(ROOT, 'AngryBirdsPC', 'data_pack', 'space_pc')
WEB = os.path.join(ROOT, 'AngryBirdsWeb')
OUT = os.path.join(WEB, 'assets')
LEVEL_ORDER = os.path.join(ROOT, 'analysis', 'pc_json', 'levelOrder.json')

CHAPTER_ORDER = ['theme1', 'theme2', 'theme3', 'theme4', 'theme5', 'theme6', 'dangerZone', 'eggLevels', 'bonus']
CHAPTER_NAMES = {
    'theme1': ('PIG BANG', '主题 1 · 猪猪星球'),
    'theme2': ('COLD CUTS', '主题 2 · 冰与火'),
    'theme3': ('DANGER ZONE', '主题 3 · 危险地带'),
    'theme4': ('FRY ME TO THE MOON', '主题 4 · 油炸月球'),
    'theme5': ('RED PLANET', '主题 5 · 红色星球'),
    'theme6': ('PIG DIPPER', '主题 6 · 猪猪星海'),
    'dangerZone': ('DANGER ZONE', '危险地带'),
    'eggLevels': ('EGGSTEROIDS', '金蛋关卡'),
    'bonus': ('BONUS LEVELS', '奖励关卡'),
}
EPISODE_TITLE_SPRITE = {
    'theme1': 'EPISODE_TITLE_1', 'theme2': 'EPISODE_TITLE_2', 'theme3': 'EPISODE_TITLE_3',
    'theme4': 'EPISODE_TITLE_6', 'theme5': 'EPISODE_TITLE_9', 'theme6': 'EPISODE_TITLE_10',
    'dangerZone': 'DANGER_ZONE_BUTTON_1', 'eggLevels': 'EPISODE_TITLE_5', 'bonus': 'BUTTON_EGGSTEROID',
}


def main():
    os.makedirs(OUT, exist_ok=True)
    dst_img = os.path.join(OUT, 'images')
    if os.path.exists(dst_img):
        shutil.rmtree(dst_img)
    shutil.copytree(os.path.join(PACK, 'images'), dst_img)
    dst_aud = os.path.join(OUT, 'audio')
    if os.path.exists(dst_aud):
        shutil.rmtree(dst_aud)
    shutil.copytree(os.path.join(PACK, 'audio'), dst_aud)
    os.makedirs(os.path.join(WEB, 'vendor'), exist_ok=True)
    shutil.copy2(os.path.join(WEB, 'node_modules', 'matter-js', 'build', 'matter.min.js'),
                 os.path.join(WEB, 'vendor', 'matter.min.js'))

    levels = json.load(open(os.path.join(PACK, 'levels.json'), encoding='utf-8'))
    # attach original camera framing data (bird view / castle view) from the raw PC level JSONs
    RAW_LEVELS = os.path.join(ROOT, 'analysis', 'levels_json_pc')
    for key, lv in levels.items():
        parts = key.split('/')
        if len(parts) != 2:
            continue
        rp = os.path.join(RAW_LEVELS, parts[0], parts[1] + '.json')
        if not os.path.exists(rp):
            continue
        try:
            raw = json.load(open(rp, encoding='utf-8'))
        except Exception:
            continue
        for ck in ('birdCameraData', 'castleCameraData'):
            if ck in raw and ck not in lv:
                lv[ck] = raw[ck]
    defs = json.load(open(os.path.join(PACK, 'defs.json'), encoding='utf-8'))
    themes = json.load(open(os.path.join(PACK, 'themes.json'), encoding='utf-8'))
    sprites = json.load(open(os.path.join(PACK, 'sprites.json'), encoding='utf-8'))
    comps = json.load(open(os.path.join(PACK, 'comps.json'), encoding='utf-8'))
    materials = json.load(open(os.path.join(PACK, 'materials.json'), encoding='utf-8'))
    damage = json.load(open(os.path.join(PACK, 'damagefactors.json'), encoding='utf-8'))
    star = json.load(open(os.path.join(PACK, 'star_limits.json'), encoding='utf-8')).get('starTable', {})
    lo = json.load(open(LEVEL_ORDER, encoding='utf-8'))
    my_levels = lo.get('myLevels', {})
    meta = lo.get('myLevelsMetadata', {})

    # playable filter
    playable = set()
    skip_folders = {'Credits', 'EpisodeSelection', 'EpisodeSelection_noDangerZone'}
    for key, lv in levels.items():
        folder = key.split('/')[0]
        leaf = key.split('/')[-1]
        if folder in skip_folders or folder.startswith('EpisodeSelection'):
            continue
        if 'Selection' in leaf or 'Placeholder' in leaf or 'Comic' in leaf or leaf == 'Bonus279':
            continue
        hb = hp = False
        for o in lv['world'].values():
            d = defs.get(o.get('d'))
            if not d:
                continue
            if d.get('kind') == 'bird' and 'Cage' not in str(o.get('d')):
                hb = True
            elif d.get('kind') == 'pig':
                hp = True
            if hb and hp:
                break
        if hb and hp:
            playable.add(key)

    def nat(s):
        return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', s)]

    comics = {}
    chapters = []
    for folder in CHAPTER_ORDER:
        ordered = my_levels.get(folder) or []
        entries = []
        used = set()
        for name in ordered:
            key = folder + '/' + name
            if key in playable:
                entries.append({'type': 'level', 'key': key})
                used.add(key)
            elif name in meta and isinstance(meta[name], dict) and meta[name].get('comicFrames'):
                frames = []
                for f in meta[name]['comicFrames']:
                    sn = f.get('spriteName')
                    if sn and (sn in sprites or sn in comps):
                        frames.append({'sprite': sn, 'timer': float(f.get('timer', 2.0) or 2.0),
                                       'sound': f.get('sound') or ''})
                if frames:
                    comics[name] = {'id': name, 'frames': frames}
                    entries.append({'type': 'comic', 'id': name})
        # any playable levels in this folder missing from myLevels (fallback, sorted naturally)
        extra = [k for k in playable if k.startswith(folder + '/') and k not in used]
        for k in sorted(extra, key=lambda x: nat(x.split('/')[-1])):
            entries.append({'type': 'level', 'key': k})
        if not entries:
            continue
        en, cn = CHAPTER_NAMES.get(folder, (folder, folder))
        level_keys = [e['key'] for e in entries if e['type'] == 'level']
        chapters.append({'id': folder, 'en': en, 'cn': cn, 'entries': entries, 'levels': level_keys,
                         'titleSprite': EPISODE_TITLE_SPRITE.get(folder)})

    audio = {}
    for d, _, fs in os.walk(dst_aud):
        for f in fs:
            if f.lower().endswith(('.mp3', '.ogg', '.wav')):
                stem = os.path.splitext(f)[0].lower()
                rel = os.path.relpath(os.path.join(d, f), WEB).replace('\\', '/')
                audio.setdefault(stem, rel)

    data = {
        'levels': {k: v for k, v in levels.items() if k in playable},
        'defs': defs, 'themes': themes, 'sprites': sprites, 'comps': comps,
        'materials': materials, 'damage': damage, 'star': star, 'chapters': chapters,
        'comics': comics, 'audio': audio,
    }
    js = 'window.GAME_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
    with open(os.path.join(OUT, 'data.js'), 'w', encoding='utf-8') as f:
        f.write(js)
    print('chapters:')
    for c in chapters:
        nc = sum(1 for e in c['entries'] if e['type'] == 'comic')
        print(' ', c['id'], 'levels', len(c['levels']), 'comics', nc, 'entries', len(c['entries']))
    print('total levels', sum(len(c['levels']) for c in chapters), 'comics', len(comics), 'data.js MB', round(len(js.encode('utf-8')) / 1048576, 2))


if __name__ == '__main__':
    main()
