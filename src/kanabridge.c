#include "kanabridge.h"
#include "layout.h"

typedef unsigned char Byte;
enum { MAX_KANA = 32, LIMIT = 10, BEAM = 24, MAX_INPUT = 96,
       WIDTH = MAX_INPUT + 9 * MAX_KANA + 1 };
static Byte dictionary[KB_BYTES];
static unsigned offsets[KB_KEYS];
static char result[LIMIT + 1][WIDTH];
static int ready;

unsigned kb_size(void) { return KB_BYTES; }
Byte *kb_data(void) { return dictionary; }
const char *kb_result(unsigned i) { return i <= LIMIT ? result[i] : 0; }
void kb_clear(void) {
    volatile char *p = (volatile char *)result;
    for (unsigned i = 0; i < sizeof result; i++) p[i] = 0;
}

static unsigned pair(const Byte *p) { return p[0] + 256u * p[1]; }

int kb_init(void) {
    ready = 0;
    unsigned table[256], crc = ~0u;
    for (unsigned i = 0; i < 256; i++) {
        unsigned v = i;
        for (int j = 0; j < 8; j++) v = (v >> 1) ^ ((v & 1) ? 0xedb88320u : 0);
        table[i] = v;
    }
    for (unsigned i = 0; i < KB_BYTES; i++)
        crc = (crc >> 8) ^ table[(crc ^ dictionary[i]) & 255];
    if (~crc != KB_CRC) return -1;

    /* Skip the license and connection matrix. Each zero-terminated key
       is followed by a count and that many variable-length entries. */
    unsigned pos = KB_START + KB_POS * KB_POS;
    for (unsigned i = 0; i < KB_KEYS; i++) {
        offsets[i] = pos;
        unsigned start = pos;
        while (pos < KB_BYTES && dictionary[pos]) pos++;
        if (pos + 1 >= KB_BYTES) return -1;
        unsigned key_length = pos - start;
        unsigned count = dictionary[pos + 1];
        pos += 2;
        while (count--) {
            /* tools/dictionary.py packs three little-endian 16-bit fields
               (cost, left ID, right ID), then a byte count and UTF-8 text. */
            if (pos + 7 > KB_BYTES ||
                pair(dictionary + pos + 2) >= KB_POS ||
                pair(dictionary + pos + 4) >= KB_POS) return -1;
            /* Bound every possible expansion, including many short words.
               WIDTH also reserves space for all literal input bytes. */
            if (dictionary[pos + 6] > 9 * key_length) return -1;
            pos += 7 + dictionary[pos + 6];
        }
    }
    ready = pos == KB_BYTES;
    return ready ? 0 : -1;
}

/* Keys use the low offset from U+3040, reserving 127 for the long mark. */
static unsigned kana(const Byte *s) {
    if (s[0] != 0xe3 || s[1] < 0x81 || s[1] > 0x83 ||
        s[2] < 0x80 || s[2] > 0xbf) return 0;
    unsigned k = (s[1] - 0x81) * 64 + s[2] - 0x80;
    return k == 188 ? 127 : k <= 86 ? k : 0;
}

static void write_kana(char *out, unsigned k, int katakana) {
    unsigned u = k == 127 ? 188 : k + (katakana ? 96 : 0);
    out[0] = (char)0xe3;
    out[1] = (char)(0x81 + (u >> 6));
    out[2] = (char)(0x80 + (u & 63));
}

/* Only compose hiragana pairs, before a combining mark could split a
 * reading. Normalizing the entire label would also change literal bytes. */
static unsigned compose_hiragana(const Byte *s, unsigned len, char *out) {
    unsigned used = 0;
    for (unsigned i = 0; i < len;) {
        if (len - i >= 6 && s[i+3] == 0xe3 && s[i+4] == 0x82 &&
            (s[i+5] == 0x99 || s[i+5] == 0x9a)) { /* U+3099 or U+309A */
            unsigned base = kana(s+i);
            int semi = s[i+5] == 0x9a;
            const Byte *row = (const Byte *)(semi ? "はひふへほ" : "かきくけこさしすせそたちつてとはひふへほ");
            unsigned combined = !semi && base == kana((const Byte *)"う") ? 84 : 0;
            for (; *row; row += 3)
                if (base == kana(row)) combined = base + 1 + semi;
            if (combined) {
                write_kana(out+used, combined, 0);
                used += 3;
                i += 6;
                continue;
            }
        }
        out[used++] = (char)s[i++];
    }
    return used;
}

static int vowel(Byte c) {
    return c == 'a' || c == 'i' || c == 'u' || c == 'e' || c == 'o';
}

static const struct { const char *prefix, *row; } syllables[] = {
    /* Columns a i u e o. A full-width space marks an unsupported syllable. */
    {"","あいうえお"},{"k","かきくけこ"},{"g","がぎぐげご"},
    {"s","さしすせそ"},{"z","ざじずぜぞ"},{"t","たちつてと"},
    {"d","だぢづでど"},{"n","なにぬねの"},{"h","はひふへほ"},
    {"b","ばびぶべぼ"},{"p","ぱぴぷぺぽ"},{"m","まみむめも"},
    {"y","や　ゆ　よ"},{"r","らりるれろ"},{"w","わ　　ゑを"},
    {"x","ぁぃぅぇぉ"},{"l","ぁぃぅぇぉ"},{"ts","　　つ　　"},
    {"xw","ゎ　　　　"},{"lw","ゎ　　　　"},
    {"xk","ゕ　　ゖ　"},{"lk","ゕ　　ゖ　"}
};

static int normalize(const Byte *s, unsigned len, Byte *keys) {
    Byte str[MAX_INPUT + 4] = {0}; /* zero padding for lookahead through xtsu */
    if (!s || !len || len > MAX_INPUT) return -1;
    for (unsigned i = 0; i < len; i++) {
        if (!s[i]) return -1;
        str[i] = s[i] >= 'A' && s[i] <= 'Z' ? s[i] + 32 : s[i];
    }
    int n = 0;
    for (unsigned i = 0; i < len;) {
        Byte *p = str + i;
        if (n == MAX_KANA) return -1;
        if (*p >= 128) {
            if (len - i < 3 || !kana(p)) return -1;
            keys[n++] = kana(p);
            i += 3;
            continue;
        }
        if (*p == '-') {
            if (!n) return -1;
            keys[n++] = 127;
            i++;
            continue;
        }
        if ((*p == 'x' || *p == 'l') && p[1] == 't' &&
            (p[2] == 'u' || (p[2] == 's' && p[3] == 'u'))) {
            keys[n++] = 35; /* small tsu */
            i += p[2] == 'u' ? 3 : 4;
            continue;
        }
        unsigned j = 0, v = 0;
        while (j < 3) {
            for (v = 0; v < 5 && p[j] != "aiueo"[v]; v++) {}
            if (v < 5) break;
            j++;
        }
        if (*p == 'n' && j != 1 && p[1] != 'y') {
            keys[n++] = 83;
            /* Leave the second n for na/nya in annai/shinnyou. Before
             * another consonant (including a third n), nn is one ん. */
            i++;
            if (p[1] == 'n' && !vowel(p[2]) && p[2] != 'y') i++;
            if (str[i] == '\'') i++;
            continue;
        }
        if (j && *p >= 'a' && *p <= 'z' && (*p == p[1] ||
            (*p == 't' && p[1] == 'c' && p[2] == 'h'))) {
            keys[n++] = 35;
            i++;
            continue;
        }
        if (j == 3) return -1;
        unsigned k = 0, small = 0;
        if ((j == 2 && (p[0] == 's' || p[0] == 'c') && p[1] == 'h') ||
            (*p == 'j' && (j == 1 || (j == 2 && p[1] == 'y')))) {
            k = *p == 's' ? 23 : *p == 'c' ? 33 : 24;
            small = (Byte[]){67,0,69,7,71}[v];
        } else if (j == 1 && (*p == 'f' || *p == 'v')) {
            k = *p == 'f' ? 53 : 84;
            small = (Byte[]){1,3,0,7,9}[v];
        } else {
            int glide = j == 2 && p[1] == 'y';
            for (unsigned a = 0; a < sizeof syllables / sizeof *syllables; a++) {
                const char *q = syllables[a].prefix;
                unsigned b = 0;
                while (q[b] && q[b] == p[b]) b++;
                if (q[b] || b != (glide ? 1 : j)) continue;
                if (glide) {
                    small = (Byte[]){67,3,69,7,71}[v];
                    if (*p == 'x' || *p == 'l') { k = small; small = 0; break; }
                }
                k = kana((const Byte *)syllables[a].row + 3 * (glide ? 1 : v));
                break;
            }
        }
        if (!k || (small && n + 1 == MAX_KANA)) return -1;
        keys[n++] = k;
        if (small) keys[n++] = small;
        i += j + 1;
    }
    return n;
}

/* Binary search over the packed, byte-sorted reading keys. */
static const Byte *lookup(const Byte *key, int len) {
    unsigned lo = 0, hi = KB_KEYS;
    while (lo < hi) {
        unsigned mid = (lo + hi) / 2;
        const Byte *p = dictionary + offsets[mid];
        int i = 0;
        while (i < len && key[i] == p[i]) i++;
        int d = (i == len ? 0 : key[i]) - p[i];
        if (!d) return p + len + 1;
        if (d > 0) lo = mid + 1;
        else hi = mid;
    }
    return 0;
}

typedef struct {
    unsigned cost, right, length;
    char text[WIDTH];
} Path;
typedef struct { int count; Path paths[BEAM]; } Choices;

static int same(const char *a, const char *b) {
    while (*a && *a == *b) { a++; b++; }
    return *a == *b;
}

static void append(Choices *dest, const Path *prev, unsigned cost,
                   unsigned right, const Byte *word, unsigned bytes) {
    if (prev->length + bytes >= WIDTH) return;
    /* Retain insertion order on ties. Once full, the beam drops the
       last path, so changing this comparison also changes candidate order. */
    int slot = dest->count;
    while (slot && dest->paths[slot - 1].cost > cost) slot--;
    if (slot == BEAM) return;
    Path path;
    path.cost = cost;
    path.length = prev->length + bytes;
    path.right = right;
    for (unsigned i = 0; i < prev->length; i++) path.text[i] = prev->text[i];
    for (unsigned i = 0; i < bytes; i++) path.text[prev->length+i] = word[i];
    path.text[path.length] = 0;
    /* Equal surfaces with different right IDs may connect differently later. */
    int end = dest->count;
    for (int i = 0; i < dest->count; i++) {
        Path *old = &dest->paths[i];
        if (right == old->right && same(path.text, old->text)) {
            if (old->cost <= cost) return;
            end = i;
            break;
        }
    }
    if (end == BEAM) end--;
    else if (end == dest->count) dest->count++;
    for (int i = end; i > slot; i--) dest->paths[i] = dest->paths[i-1];
    dest->paths[slot] = path;
}

enum Context { PLAIN, NUMBER, ORDINAL, LETTER };

/* A label after an identifier often names a physical unit. Score only
 * existing dictionary tokens, never synthesize a spelling from a reading.
 * An ordinal prefix cancels the place bias but keeps numeric connections. */
static unsigned initial_link(enum Context context, unsigned left, const Byte *word,
                             unsigned bytes) {
    /* Right ID of the numeral 一 in the pinned Mozc dictionary. */
    unsigned previous = context == NUMBER || context == ORDINAL ? 2046 : 0;
    unsigned link = dictionary[KB_START + previous * KB_POS + left] * 64u;
    if ((context == NUMBER || context == LETTER) && bytes == 3) {
        const char *units = "階棟館室席号番線区列";
        for (const char *p = units; *p; p += 3)
            if (word[0] == (Byte)p[0] && word[1] == (Byte)p[1] && word[2] == (Byte)p[2])
                return 0;
    }
    return link;
}

static void segment(const Byte *keys, int n, enum Context context,
                    char *reading, Choices *out) {
    /* states[i] holds paths covering the first i reading keys. A word
       spanning [i, j) extends those paths into states[j]. */
    Choices states[MAX_KANA + 1];
    for (int i = 0; i <= n; i++) states[i].count = 0;
    states[0].count = 1;
    states[0].paths[0] = (Path){0};
    char katakana[MAX_KANA*3 + 1] = {0};
    for (int i = 0; i < n; i++) {
        write_kana(reading + 3*i, keys[i], 0);
        write_kana(katakana + 3*i, keys[i], 1);
        for (int j = i+1; j <= n; j++) {
            const Byte *entry = lookup(keys+i, j-i);
            if (!entry) continue;
            unsigned count = *entry++;
            while (count--) {
                unsigned left = pair(entry+2), right = pair(entry+4);
                for (int a = 0; a < states[i].count; a++) {
                    const Path *prev = &states[i].paths[a];
                    /* Rows use the previous right ID, columns the next left ID.
                       Restore the matrix cost from units of 64 before adding it. */
                    unsigned link = i
                        ? dictionary[KB_START + prev->right * KB_POS + left] * 64u
                        : initial_link(context, left, entry + 7, entry[6]);
                    unsigned cost = prev->cost + pair(entry) + link;
                    /* At the end no word follows, so equal surfaces can merge. */
                    append(&states[j], prev, cost, j == n ? 0 : right,
                           entry + 7, entry[6]);
                }
                entry += 7 + entry[6];
            }
        }
    }

    reading[3*n] = 0;
    out->count = 0;
    Path empty = {0};
    /* Compare ranks across independent segments. Their raw model costs
       depend on length and would make short alternatives dominate. */
    for (int i = 0; i < states[n].count && out->count < LIMIT; i++) {
        const Path *path = &states[n].paths[i];
        if (n > 3 || !same(path->text, reading))
            append(out, &empty, out->count, 0, (const Byte *)path->text, path->length);
    }
    append(out, &empty, out->count, 0, (const Byte *)reading, 3*n);
    append(out, &empty, out->count, 0, (const Byte *)katakana, 3*n);
}

/* Reject non-scalar, non-shortest UTF-8 and C0/C1 controls before copying
 * literals. A malformed sequence must never become a different label. */
static int valid_text(const Byte *s, unsigned len) {
    for (unsigned i = 0; i < len;) {
        unsigned c = s[i++];
        if (c < 0x20 || c == 0x7f) return 0;
        if (c < 128) continue;
        if (c < 0xc2 || c > 0xf4) return 0;
        unsigned extra = c < 0xe0 ? 1 : c < 0xf0 ? 2 : 3;
        if (extra > len - i) return 0;
        unsigned u = c & (0x3f >> extra);
        for (unsigned j = 0; j < extra; j++) {
            if ((s[i] & 0xc0) != 0x80) return 0;
            u = u*64 + (s[i++] & 63);
        }
        if (u < 0xa0 || (extra == 2 && u < 0x800) || (extra == 3 && u < 0x10000) ||
            (u >= 0xd800 && u <= 0xdfff) || u > 0x10ffff) return 0;
    }
    return 1;
}

static unsigned reading_span(const Byte *s, unsigned len, unsigned mode) {
    if (mode == KB_STRICT) return len;
    unsigned i = 0;
    while (i < len) {
        if (len - i >= 3 && kana(s+i) && (i || kana(s+i) != 127)) {
            i += 3;
            continue;
        }
        if (mode != KB_ROMAJI) break;
        Byte c = s[i], prev = i ? s[i-1] : 0;
        /* Consume a hyphen only immediately after a romaji vowel.
           A second hyphen, or one after kana, is literal punctuation. */
        /* A final quote after n is punctuation, as in 'honkan'. */
        if ((c >= 'a' && c <= 'z') ||
            (c == '\'' && prev == 'n' && i+1 < len && (vowel(s[i+1]) || s[i+1] == 'y')) ||
            (c == '-' && vowel(prev))) i++;
        else break;
    }
    return i;
}

static enum Context preceding(const Path *prefix) {
    const Byte *s = (const Byte *)prefix->text;
    unsigned i = prefix->length;
    while (i) {
        if (s[i-1] >= '0' && s[i-1] <= '9') i--;
        else if (i >= 3 && s[i-3] == 0xef && s[i-2] == 0xbc &&
                 s[i-1] >= 0x90 && s[i-1] <= 0x99) i -= 3;
        else break;
    }
    if (i < prefix->length)
        return i >= 3 && s[i-3] == 0xe7 && s[i-2] == 0xac && s[i-1] == 0xac
            ? ORDINAL : NUMBER; /* 第 */
    if (i && ((s[i-1] >= 'A' && s[i-1] <= 'Z') ||
              (s[i-1] >= 'a' && s[i-1] <= 'z'))) return LETTER;
    return PLAIN;
}

int kb_convert_mode(const char *input, unsigned length, unsigned limit, unsigned mode) {
    kb_clear();
    const Byte *s = (const Byte *)input;
    if (!ready || !limit || limit > LIMIT || mode > KB_ROMAJI ||
        !s || !length || length > MAX_INPUT || !valid_text(s, length))
        return -1;

    char composed[MAX_INPUT];
    length = compose_hiragana(s, length, composed);
    s = (const Byte *)composed;
    Choices prefixes, words, next;
    prefixes.count = 1;
    prefixes.paths[0] = (Path){0};
    /* total counts normalized kana across all spans. used counts UTF-8
       bytes in the reading, including literal text between spans. */
    unsigned total = 0, used = 0;
    char reading[WIDTH];
    for (unsigned pos = 0; pos < length;) {
        unsigned span = reading_span(s+pos, length-pos, mode);
        if (!span) {
            /* Every non-ASCII reading begins at a UTF-8 lead byte. */
            unsigned start = pos++;
            while (pos < length && !reading_span(s+pos, length-pos, mode)) pos++;
            for (unsigned j = start; j < pos; j++) reading[used++] = composed[j];
            for (int i = 0; i < prefixes.count; i++) {
                Path *path = &prefixes.paths[i];
                for (unsigned j = start; j < pos; j++) path->text[path->length++] = composed[j];
                path->text[path->length] = 0;
            }
            continue;
        }
        Byte keys[MAX_KANA];
        int n = normalize(s+pos, span, keys);
        if (n <= 0 || total + n > MAX_KANA) return -1;
        total += n;
        /* The leading hypothesis supplies context across a literal gap. */
        segment(keys, n, preceding(&prefixes.paths[0]), reading+used, &words);
        used += 3*n;
        pos += span;
        next.count = 0;
        for (int i = 0; i < prefixes.count; i++) {
            const Path *prev = &prefixes.paths[i];
            for (int j = 0; j < words.count; j++) {
                const Path *word = &words.paths[j];
                append(&next, prev, prev->cost + word->cost, 0,
                       (const Byte *)word->text, word->length);
            }
        }
        prefixes.count = next.count;
        for (int i = 0; i < next.count; i++) prefixes.paths[i] = next.paths[i];
    }
    for (unsigned i = 0; i < used; i++) result[0][i] = reading[i];
    unsigned count = (unsigned)prefixes.count < limit ? (unsigned)prefixes.count : limit;
    for (unsigned i = 0; i < count; i++) {
        const Path *path = &prefixes.paths[i];
        for (unsigned j = 0; j < path->length; j++) result[i+1][j] = path->text[j];
    }
    return (int)count;
}

int kb_convert(const char *input, unsigned length, unsigned limit) {
    return kb_convert_mode(input, length, limit, KB_STRICT);
}

#ifdef __wasm__
/* Freestanding compiler support for bounded local struct copies. */
void *memcpy(void *dest, const void *src, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) ((Byte *)dest)[i] = ((const Byte *)src)[i];
    return dest;
}
void *memset(void *dest, int value, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) ((Byte *)dest)[i] = value;
    return dest;
}
char *kb_input(void) {
    static char input[MAX_INPUT];
    return input;
}
#endif
