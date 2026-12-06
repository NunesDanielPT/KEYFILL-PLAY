// kfout.exe — saídas de vídeo do KEYFILL PLAY (NDI e Blackmagic DeckLink).
//
// O KEYFILL PLAY desenha o programa numa janela fora do ecrã e envia cada frame
// (BGRA, 8 bits, alfa pré-multiplicado, w*h*4 bytes) pelo stdin deste programa.
// Mensagens de estado saem no stdout, uma linha JSON por evento.
//
//   kfout list
//   kfout ndi --name "KEYFILL PLAY" --width 1920 --height 1080 --fps 50 --fpsden 1 [--alpha 1]
//   kfout decklink --device 0 --mode Hp50 --keyer external|internal|none
//
// NDI: carrega a biblioteca do "NDI Runtime"/"NDI Tools" (Processing.NDI.Lib.x64.dll) em tempo
// de execução — não é preciso o SDK para compilar. Estruturas iguais às do SDK NDI 5/6.
// DeckLink: COM, a partir dos IDL do SDK 12 (pasta decklink-sdk), driver Desktop Video 12+.

#define NOMINMAX
#include <windows.h>
#include <objbase.h>
#include <oleauto.h>
#include <io.h>
#include <fcntl.h>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <map>
#include "DeckLinkAPI_h.h"

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

static std::string jsonEscape(const std::string& s) {
    std::string o;
    for (unsigned char c : s) {
        switch (c) {
            case '"': o += "\\\""; break;
            case '\\': o += "\\\\"; break;
            case '\n': o += "\\n"; break;
            case '\r': o += "\\r"; break;
            case '\t': o += "\\t"; break;
            default:
                if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
                else o += (char)c;
        }
    }
    return o;
}

static void emit(const std::string& json) {
    fputs(json.c_str(), stdout);
    fputc('\n', stdout);
    fflush(stdout);
}

static void emitError(const std::string& msg) {
    emit("{\"event\":\"error\",\"message\":\"" + jsonEscape(msg) + "\"}");
}

static std::string fromBstr(BSTR b) {
    if (!b) return "";
    int n = WideCharToMultiByte(CP_UTF8, 0, b, -1, nullptr, 0, nullptr, nullptr);
    std::string s(n > 0 ? n - 1 : 0, '\0');
    if (n > 1) WideCharToMultiByte(CP_UTF8, 0, b, -1, &s[0], n, nullptr, nullptr);
    return s;
}

static std::map<std::string, std::string> parseArgs(int argc, char** argv, int from) {
    std::map<std::string, std::string> a;
    for (int i = from; i < argc; i++) {
        std::string k = argv[i];
        if (k.rfind("--", 0) == 0) {
            std::string v = (i + 1 < argc && std::string(argv[i + 1]).rfind("--", 0) != 0) ? argv[++i] : "1";
            a[k.substr(2)] = v;
        }
    }
    return a;
}

static int argInt(std::map<std::string, std::string>& a, const char* k, int d) {
    auto it = a.find(k);
    return it == a.end() ? d : atoi(it->second.c_str());
}

static bool readExact(uint8_t* p, size_t n) {
    while (n) {
        size_t r = fread(p, 1, n, stdin);
        if (r == 0) return false;
        p += r;
        n -= r;
    }
    return true;
}

static void unpremultiply(const uint8_t* src, uint8_t* dst, size_t pixels) {
    for (size_t i = 0; i < pixels; i++) {
        const uint8_t* s = src + i * 4;
        uint8_t* d = dst + i * 4;
        unsigned a = s[3];
        if (a == 255) { memcpy(d, s, 4); continue; }
        if (a == 0) { d[0] = d[1] = d[2] = d[3] = 0; continue; }
        for (int c = 0; c < 3; c++) {
            unsigned v = (s[c] * 255u + a / 2) / a;
            d[c] = (uint8_t)(v > 255 ? 255 : v);
        }
        d[3] = (uint8_t)a;
    }
}

// ---------------------------------------------------------------------------
// NDI (biblioteca carregada em tempo de execução)
// ---------------------------------------------------------------------------

struct NDIlib_send_create_t {
    const char* p_ndi_name;
    const char* p_groups;
    bool clock_video;
    bool clock_audio;
};

struct NDIlib_video_frame_v2_t {
    int xres, yres;
    int FourCC;
    int frame_rate_N, frame_rate_D;
    float picture_aspect_ratio;
    int frame_format_type;
    int64_t timecode;
    uint8_t* p_data;
    int line_stride_in_bytes;
    const char* p_metadata;
    int64_t timestamp;
};

typedef bool (*NDIInitialize)(void);
typedef void (*NDIDestroy)(void);
typedef void* (*NDISendCreate)(const NDIlib_send_create_t*);
typedef void (*NDISendDestroy)(void*);
typedef void (*NDISendVideo)(void*, const NDIlib_video_frame_v2_t*);

struct NdiLib {
    HMODULE dll = nullptr;
    NDIInitialize initialize = nullptr;
    NDIDestroy destroy = nullptr;
    NDISendCreate sendCreate = nullptr;
    NDISendDestroy sendDestroy = nullptr;
    NDISendVideo sendVideo = nullptr;
    std::string path;
};

static bool loadNdi(NdiLib& lib, std::string& err) {
    const char* name = "Processing.NDI.Lib.x64.dll";
    std::vector<std::string> cands;
    for (const char* var : {"NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5", "NDI_RUNTIME_DIR_V4"}) {
        char buf[MAX_PATH];
        DWORD n = GetEnvironmentVariableA(var, buf, MAX_PATH);
        if (n > 0 && n < MAX_PATH) cands.push_back(std::string(buf) + "\\" + name);
    }
    char exe[MAX_PATH];
    if (GetModuleFileNameA(nullptr, exe, MAX_PATH)) {
        std::string dir(exe);
        dir = dir.substr(0, dir.find_last_of("\\/"));
        cands.push_back(dir + "\\" + name);
    }
    cands.push_back(name);
    for (auto& c : cands) {
        lib.dll = LoadLibraryA(c.c_str());
        if (lib.dll) { lib.path = c; break; }
    }
    if (!lib.dll) {
        err = "NDI não encontrado. Instala o \"NDI Runtime\" ou as \"NDI Tools\" (ndi.video).";
        return false;
    }
    lib.initialize = (NDIInitialize)GetProcAddress(lib.dll, "NDIlib_initialize");
    lib.destroy = (NDIDestroy)GetProcAddress(lib.dll, "NDIlib_destroy");
    lib.sendCreate = (NDISendCreate)GetProcAddress(lib.dll, "NDIlib_send_create");
    lib.sendDestroy = (NDISendDestroy)GetProcAddress(lib.dll, "NDIlib_send_destroy");
    lib.sendVideo = (NDISendVideo)GetProcAddress(lib.dll, "NDIlib_send_send_video_v2");
    if (!lib.initialize || !lib.sendCreate || !lib.sendDestroy || !lib.sendVideo) {
        err = "A biblioteca NDI encontrada é demasiado antiga (" + lib.path + ").";
        return false;
    }
    if (!lib.initialize()) {
        err = "O NDI não arrancou neste computador (processador sem suporte?).";
        return false;
    }
    return true;
}

static int runNdi(std::map<std::string, std::string>& a) {
    NdiLib lib;
    std::string err;
    if (!loadNdi(lib, err)) { emitError(err); return 2; }
    const int w = argInt(a, "width", 1920), h = argInt(a, "height", 1080);
    const int fpsN = argInt(a, "fps", 50), fpsD = argInt(a, "fpsden", 1);
    const bool alpha = argInt(a, "alpha", 1) != 0;
    std::string name = a.count("name") ? a["name"] : "KEYFILL PLAY";

    NDIlib_send_create_t cfg{};
    cfg.p_ndi_name = name.c_str();
    cfg.p_groups = nullptr;
    cfg.clock_video = true;   // o NDI marca o ritmo: o KEYFILL PLAY descarta frames se ficar à frente
    cfg.clock_audio = false;
    void* sender = lib.sendCreate(&cfg);
    if (!sender) { emitError("Não consegui criar a fonte NDI \"" + name + "\"."); return 3; }

    const size_t bytes = (size_t)w * h * 4;
    std::vector<uint8_t> in(bytes), out(bytes);
    NDIlib_video_frame_v2_t vf{};
    vf.xres = w;
    vf.yres = h;
    vf.FourCC = alpha ? ('B' | ('G' << 8) | ('R' << 16) | ('A' << 24)) : ('B' | ('G' << 8) | ('R' << 16) | ('X' << 24));
    vf.frame_rate_N = fpsN;
    vf.frame_rate_D = fpsD;
    vf.picture_aspect_ratio = (float)w / (float)h;
    vf.frame_format_type = 1;               // progressivo
    vf.timecode = INT64_MAX;                // NDIlib_send_timecode_synthesize
    vf.line_stride_in_bytes = w * 4;
    vf.p_data = out.data();

    emit("{\"event\":\"ready\",\"type\":\"ndi\",\"name\":\"" + jsonEscape(name) + "\",\"width\":" + std::to_string(w) +
         ",\"height\":" + std::to_string(h) + ",\"library\":\"" + jsonEscape(lib.path) + "\"}");
    uint64_t frames = 0;
    DWORD last = GetTickCount();
    while (readExact(in.data(), bytes)) {
        if (alpha) unpremultiply(in.data(), out.data(), (size_t)w * h);   // o NDI usa alfa direto
        else memcpy(out.data(), in.data(), bytes);
        lib.sendVideo(sender, &vf);
        frames++;
        DWORD now = GetTickCount();
        if (now - last >= 5000) {
            emit("{\"event\":\"stats\",\"frames\":" + std::to_string(frames) + "}");
            last = now;
        }
    }
    lib.sendDestroy(sender);
    if (lib.destroy) lib.destroy();
    emit("{\"event\":\"closed\"}");
    return 0;
}

// ---------------------------------------------------------------------------
// DeckLink (COM)
// ---------------------------------------------------------------------------

template <class T> static void release(T*& p) { if (p) { p->Release(); p = nullptr; } }

static IDeckLinkIterator* createIterator() {
    IDeckLinkIterator* it = nullptr;
    HRESULT hr = CoCreateInstance(CLSID_CDeckLinkIterator, nullptr, CLSCTX_ALL, IID_IDeckLinkIterator, (void**)&it);
    return SUCCEEDED(hr) ? it : nullptr;
}

static BMDDisplayMode modeFromString(const std::string& s) {
    if (s.size() != 4) return (BMDDisplayMode)0;
    return (BMDDisplayMode)(((uint32_t)(uint8_t)s[0] << 24) | ((uint32_t)(uint8_t)s[1] << 16) |
                            ((uint32_t)(uint8_t)s[2] << 8) | (uint32_t)(uint8_t)s[3]);
}

static std::string listDeckLink() {
    std::string out = "[";
    IDeckLinkIterator* it = createIterator();
    if (!it) return "null";   // driver não instalado
    IDeckLink* dl = nullptr;
    int i = 0;
    while (it->Next(&dl) == S_OK) {
        BSTR name = nullptr, model = nullptr;
        dl->GetDisplayName(&name);
        dl->GetModelName(&model);
        IDeckLinkOutput* o = nullptr;
        bool hasOut = SUCCEEDED(dl->QueryInterface(IID_IDeckLinkOutput, (void**)&o)) && o;
        release(o);
        BOOL ext = FALSE, intk = FALSE;
        IDeckLinkProfileAttributes* attr = nullptr;
        if (SUCCEEDED(dl->QueryInterface(IID_IDeckLinkProfileAttributes, (void**)&attr)) && attr) {
            attr->GetFlag(BMDDeckLinkSupportsExternalKeying, &ext);
            attr->GetFlag(BMDDeckLinkSupportsInternalKeying, &intk);
        }
        release(attr);
        if (i) out += ",";
        out += "{\"index\":" + std::to_string(i) + ",\"name\":\"" + jsonEscape(fromBstr(name)) + "\",\"model\":\"" +
               jsonEscape(fromBstr(model)) + "\",\"output\":" + (hasOut ? "true" : "false") +
               ",\"externalKey\":" + (ext ? "true" : "false") + ",\"internalKey\":" + (intk ? "true" : "false") + "}";
        if (name) SysFreeString(name);
        if (model) SysFreeString(model);
        release(dl);
        i++;
    }
    release(it);
    return out + "]";
}

static int runDeckLink(std::map<std::string, std::string>& a) {
    const int index = argInt(a, "device", 0);
    const std::string modeStr = a.count("mode") ? a["mode"] : "Hp50";
    const std::string keyer = a.count("keyer") ? a["keyer"] : "none";
    BMDDisplayMode mode = modeFromString(modeStr);

    IDeckLinkIterator* it = createIterator();
    if (!it) { emitError("Driver Blackmagic Desktop Video não instalado (ou versão antiga)."); return 2; }
    IDeckLink* dl = nullptr;
    for (int i = 0; it->Next(&dl) == S_OK; i++) {
        if (i == index) break;
        release(dl);
    }
    release(it);
    if (!dl) { emitError("Placa DeckLink n.º " + std::to_string(index + 1) + " não encontrada."); return 3; }

    IDeckLinkOutput* out = nullptr;
    if (FAILED(dl->QueryInterface(IID_IDeckLinkOutput, (void**)&out)) || !out) {
        emitError("Esta placa DeckLink não tem saída de vídeo.");
        release(dl);
        return 4;
    }
    IDeckLinkDisplayMode* dm = nullptr;
    if (FAILED(out->GetDisplayMode(mode, &dm)) || !dm) {
        emitError("A placa não suporta o formato " + modeStr + ".");
        release(out); release(dl);
        return 5;
    }
    const long w = dm->GetWidth(), h = dm->GetHeight();
    BMDTimeValue dur = 0;
    BMDTimeScale scale = 0;
    dm->GetFrameRate(&dur, &scale);
    release(dm);

    HRESULT hr = out->EnableVideoOutput(mode, bmdVideoOutputFlagDefault);
    if (FAILED(hr)) {
        emitError("Não consegui ligar a saída da placa (já está a ser usada por outro programa?).");
        release(out); release(dl);
        return 6;
    }
    IDeckLinkKeyer* key = nullptr;
    if (keyer == "external" || keyer == "internal") {
        if (FAILED(dl->QueryInterface(IID_IDeckLinkKeyer, (void**)&key)) || !key) {
            emitError("Esta placa não tem keyer; o grafismo sai sem key.");
        } else if (FAILED(key->Enable(keyer == "external" ? TRUE : FALSE))) {
            emitError(keyer == "external" ? "Esta placa não faz key externo (fill + key)." : "Esta placa não faz key interno.");
            release(key);
        } else {
            key->SetLevel(255);
        }
    }

    emit("{\"event\":\"ready\",\"type\":\"decklink\",\"width\":" + std::to_string(w) + ",\"height\":" + std::to_string(h) +
         ",\"timeScale\":" + std::to_string((long long)scale) + ",\"frameDuration\":" + std::to_string((long long)dur) +
         ",\"keyer\":\"" + (key ? keyer : std::string("none")) + "\"}");

    const size_t bytes = (size_t)w * h * 4;
    std::vector<uint8_t> in(bytes);
    uint64_t frames = 0, failed = 0;
    DWORD last = GetTickCount();
    while (readExact(in.data(), bytes)) {
        IDeckLinkMutableVideoFrame* f = nullptr;
        if (FAILED(out->CreateVideoFrame((int)w, (int)h, (int)w * 4, bmdFormat8BitBGRA, bmdFrameFlagDefault, &f)) || !f) {
            failed++;
            continue;
        }
        void* p = nullptr;
        if (SUCCEEDED(f->GetBytes(&p)) && p) {
            memcpy(p, in.data(), bytes);   // a placa usa alfa pré-multiplicado
            if (FAILED(out->DisplayVideoFrameSync(f))) failed++;
        }
        release(f);
        frames++;
        DWORD now = GetTickCount();
        if (now - last >= 5000) {
            emit("{\"event\":\"stats\",\"frames\":" + std::to_string(frames) + ",\"failed\":" + std::to_string(failed) + "}");
            last = now;
        }
    }
    if (key) { key->Disable(); release(key); }
    out->DisableVideoOutput();
    release(out);
    release(dl);
    emit("{\"event\":\"closed\"}");
    return 0;
}

// ---------------------------------------------------------------------------

int main(int argc, char** argv) {
    _setmode(_fileno(stdin), _O_BINARY);
    setvbuf(stdin, nullptr, _IOFBF, 8 * 1024 * 1024);
    if (argc < 2) {
        emitError("Uso: kfout list | ndi ... | decklink ...");
        return 1;
    }
    std::string cmd = argv[1];
    auto args = parseArgs(argc, argv, 2);
    if (cmd == "ndi") return runNdi(args);

    HRESULT co = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    int rc = 1;
    if (cmd == "list") {
        NdiLib lib;
        std::string err;
        bool ndi = loadNdi(lib, err);
        emit("{\"event\":\"list\",\"ndi\":" + std::string(ndi ? "true" : "false") + ",\"ndiMessage\":\"" + jsonEscape(ndi ? lib.path : err) +
             "\",\"decklink\":" + listDeckLink() + "}");
        rc = 0;
    } else if (cmd == "decklink") {
        rc = runDeckLink(args);
    } else {
        emitError("Comando desconhecido: " + cmd);
    }
    if (SUCCEEDED(co)) CoUninitialize();
    return rc;
}
