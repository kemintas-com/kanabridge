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
    assert(kb_convert("a", 1, 0) < 0 && !kb_result(2)[0]);
    assert(kb_convert("a", 1, 11) < 0);
    assert(kb_convert("a\0a", 3, 1) < 0);
    assert(kb_convert(NULL, 0, 1) < 0);
    assert(kb_convert("\xe3\x81", 2, 1) < 0);
    assert(kb_convert("a", 97, 1) < 0);
    assert(kb_result(11) == NULL);
    puts("Native boundaries passed");
}
