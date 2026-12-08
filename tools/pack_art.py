#!/usr/bin/env python3
"""Собирает src/art-real.js — реальные репродукции картин в виде data:URL.

Источник: Wikimedia Commons (Special:FilePath, ширина 800 px).
Исходники кэшируются в tools/art-src/*.jpg; повторный запуск ничего не качает.

    python3 tools/pack_art.py            # собрать (используя кэш, докачать недостающее)
    python3 tools/pack_art.py --offline  # только из кэша

Файл кладётся в src/art-real.js и подключается в index.html перед textures.js.
Если файла нет, textures.js рисует холсты кодом (запасной вариант).
"""
import base64
import io
import os
import sys
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'art-src')
OUT = os.path.join(ROOT, 'src', 'art-real.js')
UA = {'User-Agent': 'museum-hall-demo/1.0 (local offline museum demo)'}

# ключ -> (файл на Commons, подпись)
SOURCES = {
    'mona': ('Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg',
             'Леонардо да Винчи — Мона Лиза (1503)'),
    'starry': ('Vincent van Gogh Starry Night.jpg',
               'Винсент Ван Гог — Звёздная ночь (1889)'),
    'scream': ('Edvard Munch, 1893, The Scream, oil, tempera and pastel on cardboard, 91 x 73 cm, National Gallery of Norway.jpg',
               'Эдвард Мунк — Крик (1893)'),
    'sunflowers': ('Vincent Willem van Gogh 127.jpg',
                   'Винсент Ван Гог — Подсолнухи (1889)'),
    'wave': ('Tsunami by hokusai 19th century.jpg',
             'Кацусика Хокусай — Большая волна в Канагаве (1831)'),
    'pearl': ('1665 Girl with a Pearl Earring.jpg',
              'Ян Вермеер — Девушка с жемчужной серёгой (1665)'),
    'nightwatch': ('La ronda de noche, por Rembrandt van Rijn.jpg',
                   'Рембрандт — Ночной дозор (1642)'),
    'kiss': ('The Kiss - Gustav Klimt - Google Cultural Institute.jpg',
             'Густав Климт — Поцелуй (1908)'),
    'wanderer': ('Caspar David Friedrich - Wanderer above the Sea of Fog.jpeg',
                 'Каспар Давид Фридрих — Странник над морем тумана (1818)'),
    'venus': ('Sandro Botticelli - La nascita di Venere - Google Art Project - edited.jpg',
              'Сандро Боттичелли — Рождение Венеры (1486)'),
    'lilies': ('Claude Monet - Water Lilies - 1906, Ryerson.jpg',
               'Клод Моне — Водяные лилии (1906)'),
    'gothic': ('Grant Wood - American Gothic (1930).jpg',
               'Грант Вуд — Американская готика (1930)'),
    'memory': ('The Persistence of Memory.jpg',
               'Сальвадор Дали — Постоянство памяти (1931)'),
    'nighthawks': ('Nighthawks by Edward Hopper 1942.jpg',
                   'Эдвард Хоппер — Полуночники (1942)'),
    'supper': ('The Last Supper - Leonardo Da Vinci - High Resolution 32x16.jpg',
               'Леонардо да Винчи — Тайная вечеря (1498)'),
    'mondrian': ('Piet Mondriaan, 1930 - Mondrian Composition II in Red, Blue, and Yellow.jpg',
                 'Пит Мондриан — Композиция в красном, синем и жёлтом (1930)'),
    'cafe': ('Van Gogh - Terrace of a Café at Night (Place du Forum) 1888.jpg',
             'Винсент Ван Гог — Терраса кафе вечером (1888)'),
    'liberty': ('La Liberté guidant le peuple - Eugène Delacroix - Musée du Louvre Peintures RF 129 - après restauration 2024.jpg',
                'Эжен Делакруа — Свобода на баррикадах (1830)'),
    'garden': ('The Garden of Earthly Delights by Bosch High Resolution.jpg',
               'Иероним Босх — Сад земных наслаждений (1500)'),
    'madonna': ('Raphael - The Sistine Madonna - Google Arts & Culture.jpg',
                'Рафаэль — Сикстинская мадонна (1513)'),
    'babel': ('Pieter Bruegel the Elder - The Tower of Babel (Rotterdam) - Google Art Project - edited.jpg',
              'Питер Брейгель Старший — Вавилонская башня (1563)'),
    'morning': ('Shishkin, Ivan - Morning in a Pine Forest.jpg',
                'Иван Шишкин — Утро в сосновом лесу (1889)'),
    'ninth': ('Aivazovsky, Ivan - The Ninth Wave.jpg',
              'Иван Айвазовский — Девятый вал (1850)'),
    # правое крыло: второй коридор
    'milkmaid': ('Johannes Vermeer - Het melkmeisje - Google Art Project.jpg',
                 'Ян Вермеер — Молочница (1658)'),
    'sunrise': ('Claude Monet, Impression, soleil levant, 1872.jpg',
                'Клод Моне — Впечатление. Восходящее солнце (1872)'),
    'irises': ('Vincent van Gogh - Irises (1889).jpg',
               'Винсент Ван Гог — Ирисы (1889)'),
    'moulin': ('Auguste Renoir - Dance at Le Moulin de la Galette - Google Art Project.jpg',
               'Пьер Огюст Ренуар — Бал в Мулен де ла Галетт (1876)'),
    'meninas': ('Las Meninas, by Diego Velázquez, from Prado in Google Earth.jpg',
                'Диего Веласкес — Менины (1656)'),
    'primavera': ('Sandro Botticelli - La Primavera - Google Art Project.jpg',
                  'Сандро Боттичелли — Весна (1482)'),
    'hunters': ('Pieter Bruegel the Elder - Hunters in the Snow (Winter) - Google Art Project.jpg',
                'Питер Брейгель Старший — Охотники на снегу (1565)'),
    'grande': ('Georges Seurat - A Sunday on La Grande Jatte -- 1884 - Google Art Project.jpg',
               'Жорж Сёра — Воскресный день на острове Гранд-Жатт (1886)'),
    'temeraire': ('The Fighting Temeraire, JMW Turner, National Gallery.jpg',
                  'Уильям Тёрнер — Последний рейс «Темерера» (1839)'),
    'dance': ('Henri Matisse - Dance 1910.jpg',
              'Анри Матисс — Танец (1910)'),
    'athens': ('Raphael School of Athens.jpg',
               'Рафаэль — Афинская школа (1511)'),
}

# файлы, которые есть только в en.wikipedia (не на Commons)
LOCAL_WIKI = {
    'memory': 'https://upload.wikimedia.org/wikipedia/en/d/dd/The_Persistence_of_Memory.jpg',
}

MAX_SIDE = 512
QUALITY = 80


def download(key, offline):
    dst = os.path.join(CACHE, key + '.jpg')
    if os.path.exists(dst) and os.path.getsize(dst) > 2000:
        return dst
    if offline:
        raise SystemExit('offline: нет кэша для ' + key)
    name = SOURCES[key][0]
    if key in LOCAL_WIKI:
        url = LOCAL_WIKI[key]
    else:
        url = ('https://commons.wikimedia.org/wiki/Special:FilePath/'
               + urllib.parse.quote(name) + '?width=800')
    print('  качаю', key, url[:100])
    data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
    os.makedirs(CACHE, exist_ok=True)
    with open(dst, 'wb') as f:
        f.write(data)
    return dst


def main():
    offline = '--offline' in sys.argv
    parts = []
    meta = []
    total = 0
    for key in SOURCES:
        src = download(key, offline)
        im = Image.open(src).convert('RGB')
        w, h = im.size
        k = min(1.0, MAX_SIDE / max(w, h))
        if k < 1.0:
            im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
        buf = io.BytesIO()
        # baseline (не progressive): Safari на части устройств не рисует
        # прогрессивные JPEG в canvas — картинки остаются пустыми
        im.save(buf, 'JPEG', quality=QUALITY, optimize=True, progressive=False)
        raw = buf.getvalue()
        total += len(raw)
        b64 = base64.b64encode(raw).decode('ascii')
        parts.append('  %s: "data:image/jpeg;base64,%s"' % (key, b64))
        meta.append('  %s: { ar: %.4f, w: %d, h: %d, src: %r, title: %r }'
                    % (key, im.width / im.height, im.width, im.height,
                       SOURCES[key][0], SOURCES[key][1]))
        print('  %-11s %3dx%-3d  %5.1f КБ' % (key, im.width, im.height, len(raw) / 1024))

    out = ('/* Реальные репродукции с Wikimedia Commons. Файл собран tools/pack_art.py.\n'
           '   Данные встроены как data:URL, чтобы музей работал и с file://, и без сети.\n'
           '   Все работы — общественное достояние (авторы умерли более 70 лет назад),\n'
           '   кроме «Постоянства памяти» Дали (не свободна; используется как цитата в\n'
           '   локальной демонстрации). */\n'
           'window.REAL_ART = {\n' + ',\n'.join(parts) + '\n};\n'
           'window.REAL_ART_META = {\n' + ',\n'.join(meta) + '\n};\n')
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(out)
    print('готово: %s, %.2f МБ (изображения %.2f МБ)'
          % (OUT, os.path.getsize(OUT) / 1048576, total / 1048576))


if __name__ == '__main__':
    main()
