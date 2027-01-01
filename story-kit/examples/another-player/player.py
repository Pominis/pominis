#!/usr/bin/env python3
"""
A second player of the Pominis Story format, version 1, written from FORMAT.md alone: no code of ours, another language, Python's own library.
It is here to show that the text is enough, and to be copied: what a player decides is in `Player`, what it shows is up to you.

    python3 player.py ../the-door/story.json          plays a story in the terminal, in words
    node ../../fixtures/run.mjs python3 player.py     asks it every question of the fixtures

It has no pictures, no sound and no clock of its own: it says what is to be seen and heard, and when. `advance(seconds)` is the clock.
"""
import json
import operator
import re
import sys
import unicodedata

COMPARE = {'==': operator.eq, '!=': operator.ne, '<': operator.lt, '<=': operator.le, '>': operator.gt, '>=': operator.ge}
SILENT = 0.3  # a choice ignores picks this long
SEEN = 2.0  # a line that is only seen stands this long
AFTER_VOICE = 0.5


# ---------------------------------------------------------------- languages (section 2)

LIKELY = {'zh': 'Hans', 'zh-TW': 'Hant', 'zh-HK': 'Hant', 'zh-MO': 'Hant', 'sr': 'Cyrl', 'sr-ME': 'Latn', 'pa': 'Guru', 'pa-PK': 'Arab',
          'az': 'Latn', 'uz': 'Latn', 'mn': 'Cyrl', 'ja': 'Jpan', 'ko': 'Kore', 'ru': 'Cyrl', 'uk': 'Cyrl', 'ar': 'Arab', 'he': 'Hebr'}


def parts_of(tag):
    """(language, script): the script as Unicode's likely subtags give it; of those only what this small table knows."""
    bits = tag.split('-')
    language = bits[0].lower()
    script = next((bit.title() for bit in bits[1:] if len(bit) == 4 and bit.isalpha()), None)
    region = next((bit.upper() for bit in bits[1:] if len(bit) == 2), None)
    return language, script or LIKELY.get(f'{language}-{region}') or LIKELY.get(language, 'Latn')


def nearest(tags, wanted):
    """The same tag, else the same language in the same script, else the same language; the first of `tags` that fits."""
    for same in (lambda tag: tag.lower() == wanted.lower(), lambda tag: parts_of(tag) == parts_of(wanted),
                 lambda tag: parts_of(tag)[0] == parts_of(wanted)[0]):
        for tag in tags:
            if same(tag):
                return tag
    return None


def told_in(languages, reads):
    own = languages['default']
    tags = [own] + [tag for tag in languages.get('text', []) if tag != own]
    return next((found for found in (nearest(tags, wanted) for wanted in reads) if found), own)


def text_in(text, own, language):
    if text is None or isinstance(text, str):
        return text or ''
    tags = [own] + sorted(tag for tag in text if tag != own)
    return text.get(nearest([tag for tag in tags if tag in text], language or own) or own, '')


def captions_in(has, own, chosen):
    tags = ([own] if own in has else []) + sorted(tag for tag in has if tag != own)
    return nearest(tags, chosen) or (tags[0] if tags else None)


# ---------------------------------------------------------------- lines (section 3)

MARKS = re.compile('[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]')
HOW = r'[(（][^()（）]*[)）]'
GUESS = re.compile(rf'^([^()（）.,;:!?"“”。，；：！？「」]+?)\s*({HOW})?\s*(：\s*|:\s+)(\S.*)$')


def lines_of(text):
    return [line.strip() for line in re.split(r'\r\n|\r|\n', text) if line.strip()]


def names_of(people):
    return [name for one in people for name in ([one['name']] if isinstance(one['name'], str) else one['name'].values())]


def said_by(line, people):
    """(who, words): who is '' where nobody speaks. `people`: the names, or None where the story does not say."""
    if people is None:
        found = GUESS.match(line)
        if found:
            name, how, _, words = found.groups()
            small = any(unicodedata.category(word[0]) == 'Ll' for word in name.split())
            if len(name) <= 24 and not small and words[0] not in '"“「『':
                return f'{name} {how}' if how and line[len(name)].isspace() else name + (how or ''), words
        return '', line
    plain = lambda text: MARKS.sub('', unicodedata.normalize('NFC', text)).strip()
    found = re.match(rf'^([^:：]*?)(\s*{HOW})?\s*[:：]\s*(\S.*)$', line)
    if found and plain(found[1]) in [plain(name) for name in people]:
        return found[1] + (found[2] or ''), found[3]
    return '', line


def only_brackets(words):
    return re.fullmatch(HOW, words) is not None


def read_over_picture(who, words):
    """What a viewer reads over a picture: no brackets where somebody speaks, nothing of a line that is only seen."""
    if not who:
        return ('', '') if only_brackets(words) else ('', words)
    return re.sub(rf'\s*{HOW}\s*$', '', who), re.sub(r'\s+', ' ', re.sub(HOW, ' ', words)).strip()


def reading_time(*texts):
    wide = lambda sign: 3 if re.match(r'(CJK|HIRAGANA|KATAKANA|HANGUL)', unicodedata.name(sign, '')) else 1
    return 1.5 + 0.06 * sum(wide(sign) for text in texts for sign in text)


# ---------------------------------------------------------------- the story (section 4)


class State:
    def __init__(self, story, handed):
        self.values, self.visited, self.taken, self.once, self.picks, self.music = {}, set(), set(), set(), {}, None
        self.log = []  # every pick and outcome, in order: with these somebody goes on another day
        self.left = self.scene = None  # the last choice that was left, as Player.history has it; the scene before it, as Player.place has it
        for name, one in story.get('variables', {}).items():
            value = (handed or {}).get(name) if one.get('carry') in ('in', 'both') else None
            fits = {'bool': isinstance(value, bool), 'int': isinstance(value, int) and not isinstance(value, bool),
                    'enum': value in one.get('values', [])}[one['type']]
            self.values[name] = (min(one['max'], max(one['min'], value)) if one['type'] == 'int' else value) if fits else one['initial']

    def copy(self):
        new = object.__new__(State)
        new.values, new.picks, new.music, new.left, new.scene = dict(self.values), dict(self.picks), self.music, self.left, self.scene
        new.visited, new.taken, new.once, new.log = set(self.visited), set(self.taken), set(self.once), list(self.log)
        return new

    def holds(self, one):
        if one is None:
            return True
        if 'all' in one:
            return all(self.holds(part) for part in one['all'])
        if 'any' in one:
            return any(self.holds(part) for part in one['any'])
        if 'not' in one:
            return not self.holds(one['not'])
        if 'visited' in one:
            return one['visited'] in self.visited
        if 'picked' in one:
            return one['picked'] in self.taken
        a, b = self.values[one['var']], self.values[one['other']] if 'other' in one else one['value']
        return COMPARE[one['is']](a, b)


class Player:
    """
    `media`: what section 5 adds, as the fixtures give it: seconds (of clips), pictures, moving, stays, sounds, voices.
    `events` are those of section 6, each with its time in front; `shows`, `music`, `sounds`, `moves` what is seen and heard.
    """

    def __init__(self, story, media=None, handed=None, known=None, language=None, auto=False):
        self.story, self.media, self.known, self.auto = story, media or {}, known or {}, auto
        self.nodes, self.own, self.language = story['nodes'], story['languages']['default'], language
        self.people = None if 'people' not in story else names_of(story['people'])
        self.handed = handed
        self.now = 0.0  # the clock of whoever asks
        self.events, self.shows, self.reads, self.music, self.sounds, self.moves, self.remarks = [], [], [], [], [], [], []
        self.at_line = 0
        self.begin()

    def another_day(self, at_the_line=False):
        """All is gone but `place`, and perhaps the line at which the viewer stopped."""
        line = self.at_line if at_the_line else 0
        self.begin(self.place if self.place and (line or not self.place['first']) else None, line)

    def begin(self, place=None, line=0):
        """From the beginning; or, on another day, at `place`: the picks before it are made again unseen. If they no longer lead there, only the beginning is offered."""
        self.state = State(self.story, self.handed)
        self.played, self.remarks = 0.0, []
        self.picture = None
        self.on = {'is': 'nothing'}
        self.history = []  # of every scene and choice that was entered: what was before it, to go back to
        self.place = None  # where to go on another day: { scene, picks before it, seconds played until then }
        self.quiet = self.led = False
        self.heard = None  # the music that is on
        name = self.story['start']
        if place:
            name = self.pass_until(name, lambda at: at == place['scene'] and self.state.log == place['picks'], place['picks'])
            if not name:
                return self.begin()
            self.played = place['played']
        self.first = line  # of the lines of the scene that is entered now
        self.enter(name)
        self.first = 0

    def text(self, value):
        return text_in(value, self.own, self.language)

    def say(self, *event):
        if not self.quiet:
            self.events.append([round(self.now, 3), *event])

    # -- the rules

    def change(self, changes, where):
        for n, one in enumerate(changes or []):
            if one.get('once'):
                if (where, n) in self.state.once:
                    continue
                self.state.once.add((where, n))
            if 'set' in one:
                name, value = one['set'], one['to']
            else:
                name, value = one['add'], self.state.values[one['add']] + one['by']
            of = self.story['variables'][name]
            self.state.values[name] = min(of['max'], max(of['min'], value)) if of['type'] == 'int' else value

    def shown(self, node):
        """[(option, can be taken)] of those that are shown."""
        ways = [(option, self.state.holds(option.get('if'))) for option in node['options']]
        return [(option, free) for option, free in ways if free or option.get('otherwise') == 'locked']

    def skipped(self, node):
        shown = self.shown(node)
        return shown[0][0] if len(shown) == 1 and shown[0][1] and 'timer' in node and 'timeout' not in node else None

    def instant(self, name):
        """Whether this node takes no time and asks nobody."""
        node = self.nodes[name]
        return node['kind'] == 'branch' or (node['kind'] == 'choice' and self.skipped(node) is not None)

    def pass_by(self, name, picks=()):
        """Enters a node without a word and gives what follows it; None where only the viewer can say, or nothing follows."""
        node, kind = self.nodes.get(name, {}), self.nodes.get(name, {}).get('kind')
        if kind == 'branch':
            return self.branch(name)
        if kind == 'scene':
            self.begin_scene(name, node)
            return node['next']
        if kind == 'choice' and self.skipped(node):
            only = self.skipped(node)
            self.state.visited.add(name)
            return self.take(name, only, 'only', 0)
        made = len(self.state.log)
        called = picks[made][1] if made < len(picks) and picks[made][0] == name else None
        if kind == 'choice' and called:
            option = next((one for one, free in self.shown(node) if free and one['id'] == called), None)
            self.state.left, self.state.scene, self.led = self.way_to(name), self.place, False
            self.state.visited.add(name)
            return self.take(name, option, 'viewer', 0) if option or (called == 'timeout' and 'timeout' in node) else None
        if called and called in node.get('outcomes', {}):
            self.state.visited.add(name)
            self.led = False
            return self.come(name, called)
        return None

    def pass_until(self, name, there, picks=()):
        """Passes nodes by without a word until `there` says so; gives the name of that one, or None."""
        self.quiet = True
        for _ in range(100000):
            if not name or there(name):
                break
            name = self.pass_by(name, picks)
        else:
            name = None
        self.quiet = False
        return name

    def ahead(self, name):
        """The choice that comes next behind branches and choices that are skipped, on a copy of the state; {} if something else does."""
        kept, self.state = self.state, self.state.copy()
        found = self.pass_until(name, lambda at: not self.instant(at))
        self.state = kept
        return self.nodes[found] if found and self.nodes[found]['kind'] == 'choice' else {}

    def branch(self, name):
        node = self.nodes[name]
        to = next((case['to'] for case in node['cases'] if self.state.holds(case['if'])), node['else'])
        self.state.visited.add(name)
        return to

    def take(self, name, option, by, ms):
        """Records a pick and gives where it leads; `option` None: time was up, and that has a path of its own."""
        node = self.nodes[name]
        path, called = (option, option['id']) if option else (node['timeout'], 'timeout')
        self.say('pick', name, called, by, ms)
        self.state.taken.add(f'{name}.{called}')
        self.state.picks[name] = called
        self.state.log.append([name, called])
        self.change(path.get('do'), f'{name}.{called}')
        return path['to']

    def enter(self, name, after=False):
        """Enters a node and all behind it that takes no time."""
        for _ in range(102):
            node = self.nodes[name]
            kind = node['kind']
            if kind == 'branch':
                self.say('node', name)
                name = self.branch(name)
                continue
            if kind == 'choice':
                only = self.skipped(node)
                if only:
                    self.say('node', name)
                    self.state.visited.add(name)
                    name = self.take(name, only, 'only', 0)
                    continue
                return self.open_choice(name, node)
            self.say('node', name)
            if kind == 'scene':
                self.begin_scene(name, node)
                return self.open_scene(name, node)
            if kind == 'ending':
                self.remarks = [[self.text(one['by']), self.text(one['text'])] for one in node.get('remarks', []) if self.state.holds(one.get('if'))][:3]
                self.state.visited.add(name)
                self.change(node.get('do'), name)
                setback = ['setback'] if node.get('setback') else []
                self.say('end', name, dict(self.state.picks), self.out(), round(self.played * 1000), *setback)
                last, self.place = self.place, self.state.scene if setback else None  # after a setback: the scene before the last choice
                if self.place and self.place != last:
                    self.place = {**self.place, 'played': self.played}
                self.on = {'is': 'ending', 'name': name, 'opened': False}
                return
            self.state.visited.add(name)
            return self.open_extension(name, node, after)
        self.say('error', 'instant_loop')
        self.on = {'is': 'error'}

    def begin_scene(self, name, node):
        self.remarks, self.at_line = [], 0
        self.led = True  # whatever comes next comes behind a scene
        first = not self.history and not self.state.picks  # nothing is lost by beginning again, but the line
        self.history.append((name, self.state.copy(), self.picture))
        self.place = {'scene': name, 'picks': list(self.state.log), 'played': self.played, 'first': first}
        self.state.visited.add(name)
        self.change(node.get('do'), name)
        if 'music' in node:
            self.hear(node['music'])

    def out(self):
        return {name: self.state.values[name] for name, one in self.story.get('variables', {}).items() if one.get('carry') in ('out', 'both')}

    def hear(self, name):
        sound = None if name == 'silence' else name
        self.state.music = sound

    # -- what is on the screen: self.on, with `at`, the seconds since it began

    def open_choice(self, name, node):
        way, self.led = self.way_to(name), False
        shown = self.shown(node)
        self.say('node', name)
        self.state.visited.add(name)
        if not any(free for _, free in shown):
            self.say('error', 'no_option')
            self.on = {'is': 'error'}
            return
        self.say('choice', name)
        self.on = {'is': 'choice', 'name': name, 'at': 0.0, 'end': node.get('timer'), 'shown': shown, 'way': way}

    def way_to(self, name):
        """Where going back to this choice begins: in the scene that led to it, else at the choice itself."""
        return self.history[-1] if self.led else (name, self.state.copy(), self.picture)

    def open_scene(self, name, node):
        length = self.media.get('seconds', {}).get(name)
        if length is not None:
            following = self.ahead(node['next'])
            early = 'timer' in following and node.get('choiceAt') != 'end'
            self.picture = None
            self.on = {'is': 'clip', 'scene': True, 'to': node['next'], 'at': 0.0, 'end': max(0.0, length - following['timer']) if early else length}
        elif name in self.media.get('pictures', {}):
            lines = [said_by(line, self.people) for line in lines_of(self.text(node.get('text')))] or [('', '')]
            self.on = {'is': 'lines', 'scene': True, 'name': name, 'to': node['next'], 'lines': lines}
            self.line(min(self.first, len(lines) - 1))
        else:
            self.picture = None
            time = reading_time(self.text(node.get('title')), self.text(node.get('text')))
            self.on = {'is': 'card', 'scene': True, 'to': node['next'], 'at': 0.0, 'end': time if self.auto else None}

    def line(self, n):
        """Begins a line of a scene in pictures: its voice, and the pictures and sounds that come with it."""
        on = self.on
        self.at_line = n
        name, (who, words) = on['name'], on['lines'][n]
        voices = self.media.get('voices', {}).get(name, {})
        text = self.nodes[name].get('text')
        told = nearest(sorted(text), self.language or self.own) or self.own if isinstance(text, dict) else self.own
        voice = (voices.get(told) or [])[n:n + 1]
        voice = voice[0] if voice else None
        seen_only = not who and only_brackets(words)
        long = voice if voice is not None else SEEN if seen_only else reading_time(who, words)
        end = voice + AFTER_VOICE if voice is not None else SEEN if seen_only else long if self.auto or (who and only_brackets(words)) else None
        cues = []
        for what in ('pictures', 'sounds'):
            for number, one in enumerate(self.media.get(what, {}).get(name, []), 1):
                line, share = one if isinstance(one, list) else (one, 0)
                if line == n + 1:
                    cues.append((share * long, what, number))
                elif what == 'pictures' and line < n + 1:
                    standing = number
        on.update(line=n, at=0.0, end=end, hold=0.0, cues=sorted(cues, key=lambda cue: cue[0]))
        earlier = [cue for cue in on['cues'] if cue[1] == 'pictures' and cue[0] == 0]
        if not earlier:
            self.show(standing if standing != self.picture_number() else None, late=True)
        self.cue()

    def picture_number(self):
        return self.picture[1] if self.picture and self.picture[0] == self.on['name'] else None

    def show(self, number, late=False):
        on = self.on
        name = on['name']
        if number is not None:
            self.picture = (name, number)
            if number in self.media.get('moving', {}).get(name, []):
                self.moves.append([round(self.now, 3), str(number)])
            stays = self.media.get('stays', {}).get(name, {}).get(str(number))
            if stays and not late:  # only the line it comes with waits for it
                on['hold'] = max(on['hold'], on['at'] + stays)
        who, words = on['lines'][on['line']]
        self.shows.append([round(self.now, 3), name, on['line'] + 1, who, words, str(self.picture[1])])
        self.reads.append(list(read_over_picture(who, words)))

    def cue(self):
        on = self.on
        while on['cues'] and on['cues'][0][0] <= on['at'] + 1e-9:
            _, what, number = on['cues'].pop(0)
            if what == 'pictures':
                self.show(number)
            else:
                self.sounds.append([round(self.now, 3), str(number)])

    def open_extension(self, name, node, after):
        self.led = False
        known = self.known.get(node['kind']) == node['version']
        length = None if known or after else self.media.get('seconds', {}).get(name)
        time = length if length is not None else reading_time(self.text(node['fallback']['text'])) if self.auto and not after else None
        self.on = {'is': 'game' if known else 'fallback', 'scene': False, 'name': name, 'at': 0.0, 'end': None if known else time, 'after': after, 'clip': length is not None}

    # -- the clock and the viewer

    def due(self):
        on = self.on
        if on['is'] == 'lines':
            ends = [on['cues'][0][0]] if on['cues'] else []
            if on['end'] is not None:
                ends.append(max(on['end'], on['hold']))
            return min(ends) - on['at'] if ends else None
        return None if on.get('end') is None else on['end'] - on['at']

    def advance(self, seconds):
        until = self.now + seconds
        for _ in range(100000):
            if self.state.music != self.heard:
                self.heard = self.state.music
                self.music.append([round(self.now, 3), self.heard])
            due = self.due()
            step = until - self.now if due is None else min(max(0.0, due), until - self.now)
            self.now += step
            if 'at' in self.on:
                self.on['at'] += step
                if not self.on.get('after'):
                    self.played += step
            if due is None or due > step + 1e-9:
                return
            self.over()

    def over(self):
        """The time of what is on the screen is up."""
        on = self.on
        if on['is'] == 'lines' and on['cues'] and on['cues'][0][0] <= on['at'] + 1e-9:
            self.cue()
        elif on['is'] == 'choice':
            node = self.nodes[on['name']]
            self.leave(next((option for option in node['options'] if option['id'] == node.get('default')), None), 'time')
        else:
            self.next()

    def next(self):
        """A tap, or time: one line on, or to what follows."""
        on = self.on
        if on['is'] == 'lines':
            if on['line'] + 1 < len(on['lines']):
                return self.line(on['line'] + 1)
            last = [number for _, what, number in on['cues'] if what == 'pictures']
            if last:
                self.picture = (on['name'], last[-1])
                if last[-1] in self.media.get('moving', {}).get(on['name'], []):
                    self.moves.append([round(self.now, 3), str(last[-1])])
            self.enter(on['to'])
        elif on['is'] in ('clip', 'card'):
            self.enter(on['to'])
        elif on['is'] == 'fallback':
            self.done(self.nodes[on['name']]['fallback']['outcome'], True)

    def tap(self):
        if self.on['is'] in ('lines', 'card') or (self.on['is'] == 'fallback' and not self.on['clip']):
            self.next()

    def previous(self):
        if self.on['is'] == 'lines' and self.on['line']:
            self.picture = None
            self.line(self.on['line'] - 1)

    def pick(self, option):
        on = self.on
        if on['is'] == 'choice' and on['at'] >= SILENT:
            found = next((one for one, free in on['shown'] if free and one['id'] == option), None)
            if found:
                self.leave(found, 'viewer')

    def leave(self, option, by):
        on = self.on
        self.state.left, self.state.scene = on['way'], self.place
        self.enter(self.take(on['name'], option, by, round(on['at'] * 1000)))

    def report(self, outcome):
        """The host has run an extension node, and this is what came of it."""
        if self.on['is'] == 'game':
            self.done(outcome, False)

    def done(self, outcome, fallback):
        name, after = self.on['name'], self.on['after']
        to = self.come(name, outcome)
        self.say('outcome', name, outcome, fallback, self.out())
        if to:
            self.enter(to, after)
        else:
            self.on = {'is': 'finished'}

    def come(self, name, outcome):
        path = self.nodes[name]['outcomes'][outcome]
        self.state.taken.add(f'{name}.{outcome}')
        self.state.log.append([name, outcome])
        self.change(path.get('do'), f'{name}.{outcome}')
        return path.get('to')

    def open_after(self):
        if self.on['is'] == 'ending' and not self.on['opened'] and 'after' in self.nodes[self.on['name']]:
            self.enter(self.nodes[self.on['name']]['after'], True)

    # -- going back, another day

    def go_back(self, to):
        name, state, picture = to
        while self.history and self.history[-1][1] is not state:
            self.history.pop()
        if self.history:
            self.history.pop()
        self.state, self.picture, self.on = state.copy(), picture, {'is': 'nothing'}
        self.led, self.place = False, None
        self.enter(name)

    def back_to(self, scene):
        found = next((one for one in reversed(self.history) if one[0] == scene), None)
        if found:
            self.go_back(found)

    def again(self):
        """The last choice once more, as if it had not been picked."""
        if self.state.left:
            self.first = 10 ** 6  # over pictures it begins with the last line, a little earlier than it must
            self.go_back(self.state.left)
            self.first = 0
            if self.on['is'] == 'clip':
                self.enter(self.on['to'])

    def seek(self, to):
        if self.on['is'] == 'clip':
            self.on['at'] = min(max(0.0, to), self.on['end'])


def answer(question):
    """What fixtures/run.mjs asks, a question a line. A checker this is not: it leaves those out."""
    ask = question['ask']
    if ask == 'lines':
        people = None if question.get('people') is None else names_of(question['people'])
        return {'lines': [said_by(line, people) for line in lines_of(question['text'])]}
    if ask == 'language of story':
        return {'gets': told_in(question['languages'], question['reads'])}
    if ask == 'language of text':
        return {'gets': text_in(question['text'], question['default'], question['language'])}
    if ask == 'language of captions':
        return {'gets': captions_in(question['has'], question['default'], question['chosen'])}
    if ask != 'play':
        return {}
    player = Player(question['story'], question, *(question.get(what) for what in ('handed', 'known', 'language', 'auto')))
    does = {'pick': player.pick, 'back': player.back_to, 'seek': player.seek, 'outcome': player.report,
            'continue': lambda _: player.tap(), 'previous': lambda _: player.previous(), 'open': lambda _: player.open_after(),
            'again': lambda _: player.again(), 'resume': lambda how: player.another_day(how == 'line')}
    for one in question['input']:
        player.advance(max(0, one['at'] - player.now))
        for what, value in one.items():
            if what != 'at':
                does[what](value)
    player.advance(60)
    return {**{what: getattr(player, what) for what in ('events', 'shows', 'reads', 'music', 'sounds', 'moves', 'remarks')},
            'under': str(player.picture[1]) if player.picture else None}


def main(path):
    with open(path, encoding='utf-8-sig') as file:
        story = json.load(file)
    if story.get('format') != 'interactive-story' or story.get('formatVersion') != 1:
        sys.exit('This is not a story of version 1.')
    player = Player(story)
    print(player.text(story['episode']['title']).upper())
    while True:
        on = player.on
        if on['is'] == 'card':
            node = player.nodes[player.history[-1][0]]
            print('\n' + '\n'.join(one for one in (player.text(node.get('title')), player.text(node.get('text'))) if one))
            input('  … ')
            player.tap()
        elif on['is'] == 'choice':
            node = player.nodes[on['name']]
            print('\n' + player.text(node.get('prompt')))
            for n, (option, free) in enumerate(on['shown'], 1):
                print(f'  {n}  {player.text(option["label"])}' + ('' if free else f'  ({player.text(option.get("lockedText")) or "not now"})'))
            player.advance(SILENT)
            answer = input('  > ')
            if answer.isdigit() and 0 < int(answer) <= len(on['shown']):
                player.pick(on['shown'][int(answer) - 1][0]['id'])
        elif on['is'] == 'fallback':
            print('\n' + player.text(player.nodes[on['name']]['fallback']['text']))
            input('  … ')
            player.tap()
        else:
            break
    if on['is'] == 'ending':
        node, credits = player.nodes[on['name']], story.get('credits', {})
        print('\n' + '\n'.join(one for one in (player.text(node['title']), player.text(node.get('summary'))) if one))
        first = (story.get('parents') or [{}])[0]
        whose = [player.text(credits.get('author')), {'assisted': 'made with AI', 'generated': 'made by AI'}.get(credits.get('ai')),
                 first and f'changed from “{player.text(first["title"])}”' + (f' by {player.text(first["author"])}' if 'author' in first else ''),
                 'author' in node and f'this ending is by {player.text(node["author"])}']
        print('\n' + ' · '.join(one for one in whose if one))  # section 8: this much a player must say


if __name__ == '__main__':
    if len(sys.argv) > 1:
        try:
            main(sys.argv[1])
        except (EOFError, KeyboardInterrupt):
            print()
    else:
        for stream in (sys.stdin, sys.stdout):  # Windows would read and write them in a code page of its own
            stream.reconfigure(encoding='utf-8')
        for question in sys.stdin:
            print(json.dumps(answer(json.loads(question))), flush=True)
