WASM_CC ?= clang
CFLAGS = -std=c11 -O3 -Wall -Wextra -Werror
CORE = src/kanabridge.c src/layout.h src/kanabridge.h
EXPORTS = kb_input kb_data kb_size kb_init kb_convert kb_convert_mode kb_result kb_clear

.PHONY: native wasm check dictionary
native: build/example
wasm: docs/kanabridge.wasm

docs/kanabridge.wasm: $(CORE)
	$(WASM_CC) $(CFLAGS) --target=wasm32 -ffreestanding -nostdlib -Wl,--no-entry,--strip-all,-z,stack-size=524288 \
	    $(foreach symbol,$(EXPORTS),-Wl,--export=$(symbol)) src/kanabridge.c -o $@

build/libkanabridge.a: $(CORE)
	mkdir -p build
	$(CC) $(CFLAGS) -c src/kanabridge.c -o build/kanabridge.o
	ar rcs $@ build/kanabridge.o

build/example: examples/native.c build/libkanabridge.a
	$(CC) $(CFLAGS) -Isrc $^ -o $@

build/lexicon: docs/lexicon.bin
	mkdir -p build
	gzip -dc $< > $@

build/example: | build/lexicon

dictionary:
	python3 tools/dictionary.py

check: native
	$(CC) $(CFLAGS) -Isrc test/native.c build/libkanabridge.a -o build/native-test
	build/native-test
	$(CXX) -std=c++11 -Wall -Wextra -Werror -Isrc test/link.cpp build/libkanabridge.a -o build/link-test
	build/link-test
	node --test test/*.test.mjs
