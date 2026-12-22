#ifndef KANABRIDGE_H
#define KANABRIDGE_H

#ifdef __cplusplus
extern "C" {
#endif

/* Single instance. Serialize calls, and copy output before the next call.
 * Load exactly kb_size() uncompressed bytes into kb_data() once, then
 * call kb_init(). Do not modify this memory while the engine is in use. */
unsigned kb_size(void);
unsigned char *kb_data(void);
int kb_init(void);

/* UTF-8 bytes without terminator. Returns candidate count or -1 on error.
 * Index 0 is the reading. Indices 1..count are candidate strings. */
int kb_convert(const char *input, unsigned length, unsigned limit);
/* STRICT is the original kb_convert behavior. PRESERVE converts hiragana
 * only. ROMAJI also converts lowercase ASCII syllables. Both mixed modes
 * copy literal text into the reading and every candidate. */
enum { KB_STRICT, KB_PRESERVE, KB_ROMAJI };
int kb_convert_mode(const char *input, unsigned length, unsigned limit, unsigned mode);
const char *kb_result(unsigned index);
void kb_clear(void);

#ifdef __cplusplus
}
#endif
#endif
