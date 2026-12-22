#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include "kanabridge.h"

int main(int argc, char **argv) {
    FILE *file = fopen("build/lexicon", "rb");
    if (!file) return 1;
    size_t size = fread(kb_data(), 1, kb_size(), file);
    int extra = fgetc(file);
    fclose(file);
    if (size != kb_size() || extra != EOF || kb_init() != 0) return 1;
    /* Example output is explicit. The library performs no I/O. */
    const char *input = argc > 1 ? argv[1] : "kaigishitsu";
    unsigned limit = 5;
    if (argc > 2) {
        char *end;
        long number = strtol(argv[2], &end, 10);
        if (*end || number < 1 || number > 10) return 2;
        limit = (unsigned)number;
    }
    unsigned mode = KB_STRICT;
    if (argc > 4) return 2;
    if (argc == 4) {
        if (!strcmp(argv[3], "preserve")) mode = KB_PRESERVE;
        else if (!strcmp(argv[3], "romaji")) mode = KB_ROMAJI;
        else if (strcmp(argv[3], "strict")) return 2;
    }
    int count = kb_convert_mode(input, strlen(input), limit, mode);
    if (count < 0) return 2;
    for (int i = 0; i <= count; i++) puts(kb_result(i));
    kb_clear();
    return 0;
}
