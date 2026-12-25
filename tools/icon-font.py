# Makes src/fonts/icons.woff2: the site's line icons (Lucide, ISC licence) in the places of the emoji the pages are written with.
# So a page can keep saying 🏆 and shows a trophy drawn in one line, in the colour of its text. Emoji that aren't listed stay as they are.
# To add one: put it in ICONS, then: pip install fonttools brotli && npm pack lucide-static && python3 tools/icon-font.py <folder of lucide-static>
import json, sys
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

ICONS = {
    '⭐': 'star', '🌟': 'star', '🏆': 'trophy', '🎉': 'party-popper', '🔥': 'flame', '🎓': 'graduation-cap', '⬆': 'arrow-up', '⬇': 'arrow-down', '✅': 'circle-check',
    '🧩': 'puzzle', '💡': 'lightbulb', '🪜': 'chart-no-axes-column-increasing', '📖': 'book-open', '🧠': 'brain', '🎯': 'target', '🪞': 'gauge', '🤝': 'handshake',
    '🙈': 'eye-off', '🏫': 'map', '⚡': 'zap', '⏮': 'skip-back', '⏭': 'skip-forward', '⏩': 'fast-forward', '⏸': 'pause', '⏹': 'square', '🔑': 'key-round', '⚔': 'swords', '🛡': 'shield', '👥': 'users-round',
    '👁': 'eye', '👀': 'eye', '🎲': 'dices', '✏': 'pencil', '📚': 'library', '📅': 'calendar-days', '🗓': 'calendar-check', '🎞': 'film', '🎬': 'film', '🔍': 'search', '🔎': 'search', '🔬': 'microscope',
    '👋': 'user-round-plus', '🏁': 'flag', '🚩': 'flag', '🎨': 'palette', '🧑': 'user-round-pen', '👤': 'circle-user-round', '🔒': 'lock', '📸': 'camera', '📣': 'megaphone', '💬': 'messages-square',
    '🤔': 'circle-help', '❓': 'circle-help', '🚀': 'rocket', '📲': 'download', '📤': 'share-2', '📝': 'notebook-pen', '💾': 'save', '👑': 'crown', '🎩': 'crown', '⚠': 'triangle-alert',
    '🧾': 'receipt', '🧰': 'list-checks', '🤖': 'cpu', '🗑': 'trash-2', '🔁': 'repeat', '🔀': 'shuffle', '📱': 'smartphone', '📊': 'chart-column', '📈': 'trending-up', '📂': 'folder-open', '🏛': 'landmark',
    '🏅': 'medal', '🎖': 'award', '🌐': 'globe', '⛵': 'sailboat', '⛄': 'snowflake', '⚙': 'settings', '⏳': 'hourglass', '⏱': 'timer', '🪤': 'triangle-alert', '🛠': 'wrench', '🚪': 'log-out', '🗄': 'database',
    '🖥': 'monitor', '🔗': 'link', '🔕': 'bell-off', '🔔': 'bell', '🔈': 'volume-1', '🔇': 'volume-x', '📘': 'book', '📏': 'ruler', '📍': 'map-pin', '📌': 'pin', '📋': 'clipboard-list', '🐛': 'bug',
    '🌙': 'moon', '☀': 'sun', '✨': 'sparkles', '✉': 'mail', '🏰': 'castle', '💯': 'badge-check', '💪': 'dumbbell', '💥': 'bomb', '🧱': 'brick-wall', '👕': 'shirt', '🎆': 'sparkles', '🌠': 'sparkles', '🐣': 'egg',
    '🐢': 'turtle', '🦊': 'paw-print', '🦉': 'bird', '🦅': 'bird', '🐺': 'dog', '🐉': 'flame', '🐴': 'chess-knight', '🎠': 'chess-knight', '🤴': 'chess-king', '👸': 'chess-queen', '💃': 'chess-queen', '🗼': 'chess-rook', '🐜': 'chess-pawn', '🚶': 'footprints', '🛖': 'castle', '🎣': 'fish', '🍴': 'utensils', '☠': 'skull', '🗡': 'sword', '🎪': 'tent', '🌱': 'sprout', '🍀': 'clover', '😊': 'smile', '🙂': 'smile', '😄': 'smile', '😂': 'laugh', '😅': 'laugh', '🧐': 'glasses', '🧘': 'leaf', '👍': 'thumbs-up', '👏': 'thumbs-up', '💇': 'scissors',
}
home = sys.argv[1]
codes = json.load(open(home + '/font/codepoints.json'))
old = TTFont(home + '/font/lucide.ttf')
old_cmap, old_glyphs, units = old.getBestCmap(), old.getGlyphSet(), old['head'].unitsPerEm
glyphs, names, widths = {'.notdef': TTGlyphPen(None).glyph(), 'blank': TTGlyphPen(None).glyph()}, {}, {'.notdef': 0, 'blank': 0}
for emoji, icon in ICONS.items():
    name = names[ord(emoji)] = icon.replace('-', '_')
    pen = TTGlyphPen(None)
    # Emoji sit a little below the line of the letters, so the icons do too.
    old_glyphs[old_cmap[codes[icon]]].draw(TransformPen(pen, (1.08, 0, 0, 1.08, 0, -.17 * units)))
    glyphs[name], widths[name] = pen.glyph(), round(1.12 * units)
names[0xFE0F] = 'blank'  # the mark after an emoji that asks for its coloured form takes no room
font = FontBuilder(units, isTTF=True)
font.setupGlyphOrder(list(glyphs)); font.setupCharacterMap(names); font.setupGlyf(glyphs)
font.setupHorizontalMetrics({g: (w, font.font['glyf'][g].xMin if w else 0) for g, w in widths.items()})
font.setupHorizontalHeader(ascent=round(.92 * units), descent=round(-.2 * units))
font.setupNameTable({'familyName': 'CheckBlitz Icons', 'styleName': 'Regular', 'licenseDescription': 'Lucide icons, ISC licence, https://lucide.dev/license'})
font.setupOS2(sTypoAscender=round(.92 * units), sTypoDescender=round(-.2 * units), usWinAscent=round(.92 * units), usWinDescent=round(.2 * units)); font.setupPost(keepGlyphNames=False)
font.font.flavor = 'woff2'; font.save('src/fonts/icons.woff2')
print(len(ICONS), 'icons. unicode-range for look.css:', ','.join('U+%X' % c for c in sorted(names)))
