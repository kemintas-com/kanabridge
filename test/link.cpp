#include "kanabridge.h"
#include <cassert>
#include <cstring>
#include <fstream>

int main() {
    std::ifstream data("build/lexicon", std::ios::binary);
    data.read(reinterpret_cast<char *>(kb_data()), kb_size());
    assert(data && kb_init() == 0);
    assert(kb_convert("kannji", 6, 3) == 3);
    assert(std::strcmp(kb_result(0), "かんじ") == 0);
    const char label[] = "'honkan' 1F";
    assert(kb_convert_mode(label, sizeof label - 1, 1, KB_ROMAJI) == 1);
    assert(std::strcmp(kb_result(1), "'本館' 1F") == 0);
    kb_clear();
    assert(!kb_result(0)[0] && !kb_result(1)[0]);
}
