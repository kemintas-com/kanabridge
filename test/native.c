#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "kanabridge.h"

int main(void) {
    assert(kb_convert("a", 1, 1) < 0);
    FILE *file = fopen("build/lexicon", "rb");
    assert(file && fread(kb_data(), 1, kb_size(), file) == kb_size());
    fclose(file);
    kb_data()[0] ^= 1;
    assert(kb_init() < 0);
    kb_data()[0] ^= 1;
    assert(kb_init() == 0);
    assert(kb_convert("hashi", 5, 3) == 3);
    assert(strcmp(kb_result(2), "箸") == 0);
    const char decomposed[] = "A-か\u3099っこう";
    assert(kb_convert_mode(decomposed, sizeof decomposed - 1, 1, KB_PRESERVE) == 1);
    assert(!strcmp(kb_result(1), "A-学校"));
    const char quoted[] = "'honkan' 1F";
    assert(kb_convert_mode(quoted, sizeof quoted - 1, 10, KB_ROMAJI) == 10);
    assert(!strcmp(kb_result(0), "'ほんかん' 1F"));
    char full[96];
    for (int i = 0; i < 96; i += 3) memcpy(full+i, "xtu", 3);
    assert(kb_convert(full, sizeof full, 1) == 1 && strlen(kb_result(0)) == 96);
    assert(kb_convert(full, sizeof full - 1, 1) == -1);
    assert(kb_convert("a", 1, 0) < 0 && !kb_result(2)[0]);
    assert(kb_convert("a", 1, 11) < 0);
    assert(kb_convert("a\0a", 3, 1) < 0);
    assert(kb_convert(NULL, 0, 1) < 0);
    assert(kb_convert("\xe3\x81", 2, 1) < 0);
    assert(kb_convert("a", 97, 1) < 0);
    assert(kb_result(11) == NULL);
    assert(kb_convert_mode("a", 1, 5, 3) == -1);
    assert(kb_convert_mode("", 0, 5, KB_PRESERVE) == -1);
    assert(kb_convert_mode("A", 1, 0, KB_PRESERVE) == -1);
    assert(kb_convert_mode("A", 1, 11, KB_ROMAJI) == -1);
    assert(kb_convert_mode("A", 97, 5, KB_ROMAJI) == -1);
    assert(kb_convert_mode("a\0b", 3, 5, KB_PRESERVE) == -1);
    const char *bad[] = {"\x80", "\xc0\xaf", "\xe0\x80\x80", "\xed\xa0\x80",
                         "\xf0\x80\x80\x80", "\xf4\x90\x80\x80", "\xf5\x80\x80\x80",
                         "\xe3\x81", "\xe3\x41\x80", "\xc2\x9f", "\x7f", "\t"};
    for (unsigned i = 0; i < sizeof bad / sizeof *bad; i++)
        assert(kb_convert_mode(bad[i], strlen(bad[i]), 5, KB_PRESERVE) == -1);
    char input[96];
    for (int i = 0; i < 96; i += 3) memcpy(input+i, "aXX", 3);
    assert(kb_convert_mode(input, 96, 10, KB_ROMAJI) == 10);
    assert(strlen(kb_result(0)) == 160);
    for (int i = 1; i <= 10; i++) assert(strlen(kb_result(i)) >= 160);
    assert(kb_convert_mode("A", 1, 5, KB_PRESERVE) == 1);
    assert(!strcmp(kb_result(0), "A") && !strcmp(kb_result(1), "A"));
    for (int i = 2; i <= 10; i++) assert(!kb_result(i)[0]);
    assert(kb_convert_mode("あ2k", 5, 5, KB_ROMAJI) == -1);
    for (int i = 0; i <= 10; i++) assert(!kb_result(i)[0]);
    puts("Native boundaries passed");
}
