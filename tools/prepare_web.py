# -*- coding: utf-8 -*-
"""Prepare web assets for AngryBirdsWeb from the extracted PC 1.4.1 data pack,
using the original levelOrder (level sequence + story comics)."""
import os, json, shutil, re, struct, glob

ROOT = r'm:\愤怒的小鸟'
PACK = os.path.join(ROOT, 'AngryBirdsPC', 'data_pack', 'space_pc')
WEB = os.path.join(ROOT, 'AngryBirdsWeb')
OUT = os.path.join(WEB, 'assets')
LEVEL_ORDER = os.path.join(ROOT, 'analysis', 'pc_json', 'levelOrder.json')
PC_JSON = os.path.join(ROOT, 'analysis', 'pc_json')
PC_CFG = os.path.join(ROOT, 'pc_extracted', 'config')
TEXT_BASIC = os.path.join(ROOT, 'pc_extracted', 'full', 'localization', 'TEXTS_BASIC.dat')

EXTRA_DEF_KEYS = ('spawnedObjects', 'spawningBomb', 'spawnDistance', 'spriteFreeze',
                  'hitSprites', 'soundRadius', 'soundForce', 'onCreated', 'onDestroyed')


def parse_en_texts(path):
    """Parse KA3D TEXT container -> English (first language) string table."""
    if not os.path.exists(path):
        return {}
    b = open(path, 'rb').read()
    p = 16 + 2
    if b[p:p + 4] != b'LDAT':
        return {}
    p += 4
    p += 4
    cnt = struct.unpack('>H', b[p:p + 2])[0]; p += 2
    langs = []
    for _ in range(cnt):
        l = struct.unpack('>H', b[p:p + 2])[0]; p += 2
        langs.append(b[p:p + l].decode('latin1')); p += l
    if b[p:p + 4] != b'LIDS':
        return {}
    p += 4
    p += 4
    cnt = struct.unpack('>H', b[p:p + 2])[0]; p += 2
    ids = []
    for _ in range(cnt):
        l = struct.unpack('>H', b[p:p + 2])[0]; p += 2
        ids.append(b[p:p + l].decode('latin1')); p += l
    if b[p:p + 4] != b'TXGP':
        return {}
    p += 4
    size = struct.unpack('>I', b[p:p + 4])[0]; p += 4
    end = p + size
    strs = []
    while p + 2 <= end:
        l = struct.unpack('>H', b[p:p + 2])[0]; p += 2
        if p + l > end:
            break
        raw = b[p:p + l]; p += l
        try:
            strs.append(raw.decode('utf-8'))
        except UnicodeDecodeError:
            strs.append(raw.decode('latin1'))
    return dict(zip(ids, strs[:len(ids)]))


def merge_extra_defs(defs):
    """Attach official fields lost by the packer: bird sounds/sprites, spawn-on-destroy,
    freeze sprites and sound force values (from the decrypted official configs)."""
    birds_path = os.path.join(PC_JSON, 'birds.json')
    if os.path.exists(birds_path):
        bj = json.load(open(birds_path, encoding='utf-8'))
        for b in bj.get('birds', []):
            name = b.get('definition')
            d = defs.get(name)
            if not d:
                continue
            for k in ('sounds', 'sprites', 'soundRadius', 'soundForce', 'scale', 'group',
                      'aimingAidSprite', 'normalTrailSprite', 'specialTrailSprite',
                      'particlesCollision', 'particlesDestroyed', 'enterGravitationParticles',
                      'normalTailParticles', 'atmosphereTailParticles', 'specialParticles',
                      'groundCollisionParticles', 'controllable', 'specialty'):
                if k in b and b[k] is not None:
                    d['sounds' if k == 'sounds' else k] = b[k]
    extra = {}
    for fn in glob.glob(os.path.join(PC_CFG, '*.json')):
        try:
            cfg = json.load(open(fn, encoding='utf-8'))
        except Exception:
            continue

        def walk(x):
            if isinstance(x, dict):
                if 'definition' in x and x.get('definition') in defs:
                    tgt = extra.setdefault(x['definition'], {})
                    for k in EXTRA_DEF_KEYS:
                        if k in x and x[k] is not None:
                            tgt[k] = x[k]
                for v in x.values():
                    walk(v)
            elif isinstance(x, list):
                for v in x:
                    walk(v)
        walk(cfg)
    for name, kv in extra.items():
        defs[name].update(kv)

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

    # Official PC level JSONs (extracted from the game data) are the full-fidelity source:
    # they carry per-object overrides (radius/width/height, gravity sensor forces, explosion values,
    # bird startNumber, themeTexture...) and all five Box2D joint kinds with their parameters.
    RAW_LEVELS = os.path.join(ROOT, 'analysis', 'levels_json_pc')
    levels_packed = json.load(open(os.path.join(PACK, 'levels.json'), encoding='utf-8'))
    defs = json.load(open(os.path.join(PACK, 'defs.json'), encoding='utf-8'))
    merge_extra_defs(defs)
    particles = json.load(open(os.path.join(PC_JSON, 'particles.json'), encoding='utf-8')).get('particles', {})
    themes = json.load(open(os.path.join(PACK, 'themes.json'), encoding='utf-8'))
    # merge official theme fields dropped by the packer (gravitySliceSprite / Faded / Box variants)
    raw_themes_path = os.path.join(PC_JSON, 'themes.json')
    if os.path.exists(raw_themes_path):
        try:
            rt = json.load(open(raw_themes_path, encoding='utf-8'))
            for tname, tv in rt.items():
                if tname == 'filename' or not isinstance(tv, dict) or tname not in themes:
                    continue
                for k, v in tv.items():
                    if k not in themes[tname]:
                        themes[tname][k] = v
        except Exception as e:
            print('theme merge fail', e)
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
    for key, lv in levels_packed.items():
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
                cm = meta[name]
                for f in cm['comicFrames']:
                    sn = f.get('spriteName')
                    if sn and (sn in sprites or sn in comps):
                        fr = {'sprite': sn, 'timer': float(f.get('timer', 2.0) or 2.0),
                              'sound': f.get('sound') or '',
                              'name': f.get('name') or '',
                              'pos': int(f.get('pos', 1) or 1),
                              'offsetX': float(f.get('offsetX', 0) or 0),
                              'offsetY': float(f.get('offsetY', 0) or 0)}
                        sc = f.get('scale')
                        if sc is not None:
                            try:
                                fr['scale'] = float(sc)
                            except Exception:
                                pass
                        frames.append(fr)
                if frames:
                    init = cm.get('initialComicTimer', 1.0)
                    try:
                        init = float(init)
                    except Exception:
                        init = 1.0
                    comics[name] = {'id': name, 'frames': frames, 'initialTimer': init,
                                    'nextLevel': cm.get('nextLevelName') or None}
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

    def _num(v, d=0.0):
        try:
            return float(v)
        except Exception:
            return d

    def _truthy(v):
        if isinstance(v, str):
            return v.strip().lower() in ('1', 'true', 'yes')
        return bool(v)

    def rebuild_level(key, packed_lv):
        parts = key.split('/', 1)
        if len(parts) == 1:
            rp = os.path.join(RAW_LEVELS, parts[0] + '.json')
        else:
            rp = os.path.join(RAW_LEVELS, parts[0], parts[1] + '.json')
        if not os.path.exists(rp):
            return packed_lv
        raw = json.load(open(rp, encoding='utf-8'))
        out = {
            'theme': raw.get('theme') or packed_lv.get('theme'),
            'gfm': packed_lv.get('gfm'),
            'ptw': raw.get('physicsToWorld') or 20,
        }
        world = {}
        for oname, o in (raw.get('world') or {}).items():
            if not isinstance(o, dict):
                continue
            dname = o.get('definition') or o.get('d')
            ent = {'d': dname, 'x': _num(o.get('x', 0)), 'y': _num(o.get('y', 0)), 'a': _num(o.get('angle', 0))}
            for k, v in o.items():
                if k in ('name', 'definition', 'd', 'x', 'y', 'angle'):
                    continue
                if k == 'startNumber':
                    ent['sn'] = v
                else:
                    ent[k] = v
            world[oname] = ent
        out['world'] = world
        joints = []
        rj = raw.get('joints') or {}
        if isinstance(rj, dict):
            rj = list(rj.values())
        for j in rj:
            if not isinstance(j, dict):
                continue
            t = int(_num(j.get('type'), 0))
            cj = {'t': t, 'a': j.get('end1'), 'b': j.get('end2')}
            for k in ('x1', 'y1', 'x2', 'y2'):
                if k in j and _num(j[k], 0) != 0:
                    cj[k] = _num(j[k], 0)
            if _truthy(j.get('breakable')):
                cj['brk'] = 1
                cj['bf'] = _num(j.get('breakForce'), 0)
            if _truthy(j.get('collideConnected')):
                cj['cc'] = 1
            if t == 1:
                cj['freq'] = _num(j.get('frequency'), 4)
                cj['damp'] = _num(j.get('dampingRatio'), 0.5)
            elif t in (3, 4):
                if _truthy(j.get('motor')):
                    cj['motor'] = 1
                cj['ms'] = _num(j.get('motorSpeed'), 0)
                cj['mt'] = _num(j.get('maxTorque'), 10000)
                if _truthy(j.get('limit')):
                    cj['lim'] = 1
                cj['lo'] = _num(j.get('lowerLimit'), 0)
                cj['hi'] = _num(j.get('upperLimit'), 0)
                if _truthy(j.get('backAndForth')):
                    cj['baf'] = 1
                if t == 4:
                    cj['wx'] = _num(j.get('worldAxisX'), 0)
                    cj['wy'] = _num(j.get('worldAxisY'), 0)
            elif t == 5:
                cj['dt'] = _num(j.get('destroyTimer'), 0)
            if 'jointPosX' in j:
                cj['jx'] = _num(j.get('jointPosX'), 0)
                cj['jy'] = _num(j.get('jointPosY'), 0)
            joints.append(cj)
        out['joints'] = joints
        for ck in ('birdCameraData', 'castleCameraData'):
            if ck in raw:
                out[ck] = raw[ck]
            elif ck in packed_lv:
                out[ck] = packed_lv[ck]
        return out

    levels = {}
    for key in playable:
        levels[key] = rebuild_level(key, levels_packed.get(key, {'theme': 'theme1', 'world': {}, 'joints': []}))

    # Official menu object definitions (blocks_menu.lua) and full menu scene layouts
    # (MainMenu / EpisodeSelection / per-chapter LevelSelection) extracted from the PC level JSONs.
    menu_defs_path = os.path.join(PC_JSON, 'blocks_menu.json')
    if os.path.exists(menu_defs_path):
        mj = json.load(open(menu_defs_path, encoding='utf-8'))
        mout = []

        def walk_menu(x):
            if isinstance(x, dict):
                if 'definition' in x:
                    mout.append(x)
                for v in x.values():
                    walk_menu(v)
            elif isinstance(x, list):
                for v in x:
                    walk_menu(v)
        walk_menu(mj)
        for md in mout:
            name = md.get('definition')
            if not name:
                continue
            base = defs.get(name, {})
            merged = dict(base)
            merged.update(md)
            if 'kind' not in merged:
                merged['kind'] = 'menu'
            defs[name] = merged
        print('menu defs merged', len(mout))

    # Merge official levelGoal definitions (pig state animations, emotion sensors, inflated/frozen
    # sprites, score sprites...) from blocks_levelgoals.lua into defs.
    lg_path = os.path.join(PC_JSON, 'blocks_levelgoals.json')
    if os.path.exists(lg_path):
        lj = json.load(open(lg_path, encoding='utf-8'))
        cnt = 0
        for md in lj.get('levelGoals', []):
            name = md.get('definition')
            if not name:
                continue
            base = defs.get(name, {})
            merged = dict(base)
            for k, v in md.items():
                if k in ('definition', 'filename'):
                    continue
                merged[k] = v
            defs[name] = merged
            cnt += 1
        print('levelgoal defs merged', cnt)

    menu_scenes = {}
    menu_files = [('MainMenu', 'MainMenu')] + [('EpisodeSelection', 'EpisodeSelection')] +                  [(t, t + '/LevelSelection') for t in ('theme1', 'theme2', 'theme3', 'theme4', 'theme5', 'theme6', 'dangerZone', 'bonus')]
    for mkey, mpath in menu_files:
        rp = os.path.join(RAW_LEVELS, mpath + '.json')
        if not os.path.exists(rp):
            continue
        try:
            mlv = rebuild_level(mpath, {'theme': 'theme1', 'world': {}, 'joints': []})
        except Exception as e:
            print('menu scene fail', mkey, e)
            continue
        mlv['theme'] = (json.load(open(rp, encoding='utf-8')) or {}).get('theme') or mlv.get('theme')
        menu_scenes[mkey] = mlv
    print('menu scenes', list(menu_scenes.keys()))
    jtypes = {}
    oextra = 0
    for lv in levels.values():
        for j in lv.get('joints') or []:
            if not isinstance(j, dict):
                continue
            jtypes[j['t']] = jtypes.get(j['t'], 0) + 1
        for o in lv['world'].values():
            oextra += max(0, len(o) - 4)
    print('rebuilt levels', len(levels), 'joints by type', jtypes, 'object override fields', oextra)

    audio = {}
    for d, _, fs in os.walk(dst_aud):
        for f in fs:
            if f.lower().endswith(('.mp3', '.ogg', '.wav')):
                stem = os.path.splitext(f)[0].lower()
                rel = os.path.relpath(os.path.join(d, f), WEB).replace('\\', '/')
                audio.setdefault(stem, rel)

    data = {
        'levels': levels,
        'defs': defs, 'themes': themes, 'sprites': sprites, 'comps': comps,
        'materials': materials, 'damage': damage, 'star': star, 'chapters': chapters,
        'comics': comics, 'audio': audio, 'texts': parse_en_texts(TEXT_BASIC),
        'particles': particles, 'menuScenes': menu_scenes,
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
