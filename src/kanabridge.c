#include "kanabridge.h"
#include "layout.h"

typedef unsigned char Byte;
enum { MAX_KANA = 32, LIMIT = 10, BEAM = 24, WIDTH = 256 };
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

    unsigned pos = KB_START + KB_POS * KB_POS;
    for (unsigned i = 0; i < KB_KEYS; i++) {
        offsets[i] = pos;
        while (pos < KB_BYTES && dictionary[pos]) pos++;
        if (pos + 1 >= KB_BYTES) return -1;
        unsigned count = dictionary[pos + 1];
        pos += 2;
        while (count--) {
            if (pos + 7 > KB_BYTES || pair(dictionary + pos + 2) >= KB_POS ||
                pair(dictionary + pos + 4) >= KB_POS) return -1;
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

static const struct { const char *prefix, *row; } syllables[] = {
    /* Columns a i u e o. A full-width space marks an unsupported syllable. */
    {"","あいうえお"},{"k","かきくけこ"},{"g","がぎぐげご"},
    {"s","さしすせそ"},{"z","ざじずぜぞ"},{"t","たちつてと"},
    {"d","だぢづでど"},{"n","なにぬねの"},{"h","はひふへほ"},
    {"b","ばびぶべぼ"},{"p","ぱぴぷぺぽ"},{"m","まみむめも"},
    {"y","や　ゆ　よ"},{"r","らりるれろ"},{"w","わ　　ゑを"},
    {"x","ぁぃぅぇぉ"},{"l","ぁぃぅぇぉ"},{"ts","　　つ　　"}
};

static int normalize(const Byte *s, unsigned len, Byte *keys) {
    Byte str[100] = {0};
    if (!s || !len || len > 96) return -1;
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
        unsigned j = 0, v = 0;
        while (j < 3) {
            for (v = 0; v < 5 && p[j] != "aiueo"[v]; v++) {}
            if (v < 5) break;
            j++;
        }
        if (*p == 'n' && j != 1 && p[1] != 'y') {
            keys[n++] = 83;
            i += (p[1] == '\'' || (p[1] == 'n' && !p[2])) ? 2 : 1;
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
            (j == 1 && *p == 'j')) {
            k = *p == 's' ? 23 : *p == 'c' ? 33 : 24;
            small = (Byte[]){67,0,69,7,71}[v];
        } else if (j == 1 && *p == 'f') {
            k = 53;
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

static unsigned include(unsigned count, const char *text) {
    for (unsigned i = 1; i <= count; i++)
        if (same(text, result[i])) return count;
    count++;
    for (unsigned i = 0; text[i]; i++) result[count][i] = text[i];
    return count;
}

int kb_convert(const char *input, unsigned length, unsigned limit) {
    kb_clear();
    if (!ready || !limit || limit > LIMIT) return -1;
    Byte keys[MAX_KANA];
    int n = normalize((const Byte *)input, length, keys);
    if (n <= 0) return -1;
    Choices states[MAX_KANA + 1];
    for (int i = 0; i <= n; i++) states[i].count = 0;
    states[0].count = 1;
    states[0].paths[0] = (Path){0};
    char katakana[MAX_KANA*3 + 1];
    katakana[n*3] = 0;
    for (int i = 0; i < n; i++) {
        write_kana(result[0] + 3*i, keys[i], 0);
        write_kana(katakana + 3*i, keys[i], 1);
        for (int j = i+1; j <= n; j++) {
            const Byte *entry = lookup(keys+i, j-i);
            if (!entry) continue;
            unsigned count = *entry++;
            while (count--) {
                unsigned left = pair(entry+2), right = pair(entry+4);
                for (int a = 0; a < states[i].count; a++) {
                    const Path *prev = &states[i].paths[a];
                    unsigned link = dictionary[KB_START + prev->right*KB_POS + left] * 64u;
                    unsigned cost = prev->cost + pair(entry) + link;
                    append(&states[j], prev, cost, j == n ? 0 : right, entry+7, entry[6]);
                }
                entry += 7 + entry[6];
            }
        }
    }
    unsigned count = 0;
    /* Short readings have many homophones. For longer greetings and phrases,
       the natural spelling may be kana, so preserve the model's ranking. */
    for (int i = 0; i < states[n].count && count < limit; i++)
        if (n > 3 || !same(states[n].paths[i].text, result[0]))
            count = include(count, states[n].paths[i].text);
    if (count < limit) count = include(count, result[0]);
    if (count < limit) count = include(count, katakana);
    return (int)count;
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
    static char input[96];
    return input;
}
#endif
