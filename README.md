<p align="center"><img src="assets/icon.png" width="96" alt="KEYFILL PLAY"></p>

# KEYFILL PLAY

**PT** · Editor de grafismo para TV e eventos. Desenhas e animas com keyframes, defines os campos que o operador muda (nome, cargo, imagem…) e exportas um único ficheiro HTML que funciona no **CasparCG**, **SPX Graphics**, **vMix** e **OBS**. Faz parte do [ShowKit](https://github.com/NunesDanielPT/launcher-catalog).

**EN** · Broadcast graphics editor. Design and animate with keyframes, define the fields the operator changes, and export a single HTML file that runs in CasparCG, SPX Graphics, vMix and OBS. Part of ShowKit.

Criado por / Created by **Daniel Nunes** — [github.com/NunesDanielPT](https://github.com/NunesDanielPT)

---

## Download

Instala pelo **ShowKit** ou descarrega o `KEYFILL-PLAY-Setup-x.y.z.exe` da [última release](https://github.com/NunesDanielPT/KEYFILL-PLAY/releases/latest) (Windows 10/11, 64 bits).

## O que já faz (0.1.1)

- **Camadas**: texto, retângulo, elipse e imagem (PNG, JPG, SVG, GIF, WebP embutidas no projeto)
- **Animação** com keyframes em posição, tamanho, rotação, escala, opacidade, cores, desfoque, sombra, cantos, contorno, tamanho e espaçamento do texto
- **Curvas de easing**: linear, suave, in/out, expo, com ressalto, salto, ou bézier personalizada
- **Timeline**: arrastar keyframes, mover e aparar camadas, ver as propriedades animadas da camada selecionada
- **Marcadores**: Pausa (espera por Next), Outro (fim da entrada; o Stop toca a saída), Ciclo e Código (JavaScript num frame)
- **Campos do operador**: qualquer camada de texto ou imagem com uma *chave* (ex.: `_nome`) passa a ser editável no playout; texto comprido encolhe para caber
- **Testar**: janela com Play / Next / Stop / Update que corre exatamente o HTML exportado
- **Exportar HTML**: ficheiro único, sem dependências, com definição de campos para CasparCG (GDD) e SPX embutida
- Projetos `.kfp` (ZIP com `project.json` + imagens), desfazer/refazer, atalhos de teclado
- Três temas de interface (escuro, médio e claro), como no Photoshop

## Usar o template exportado

| Sistema | Como |
|---|---|
| **CasparCG** | Copia o `.html` para a pasta `templates`. `CG 1-20 ADD 1 "lower-third" 1 "{\"_nome\":\"Ana\"}"`, depois `CG 1-20 STOP 1`. Também aceita o XML `templateData` clássico. |
| **SPX Graphics** | Copia para `ASSETS/templates/<projeto>/`. O SPX lê os campos do próprio ficheiro. |
| **vMix** | Input **Web Browser** com o caminho do ficheiro e `?autoplay=1&_nome=Ana`. |
| **OBS** | **Browser source** (ficheiro local), 1920×1080, com `?autoplay=1&_nome=Ana`. |

O template expõe as funções globais `play()`, `next()`, `stop()` e `update(dados)`. `update` aceita JSON (`{"_nome":"Ana"}`), um objeto ou o XML do CasparCG.

## Código nas ações

No **Código ao carregar** (composição) ou num marcador **Código**:

```js
// Pôr o nome sempre em maiúsculas
kf.onUpdate("_nome", (key, value, next) => {
  this.findByKey(key).setText(value.toUpperCase());
});

// Tocar ao contrário no Stop
kf.onStop((next) => { this.play({ reverse: true }); });
```

Referência completa em [docs/API.md](docs/API.md).

## Atalhos

| Tecla | Ação |
|---|---|
| Espaço / K | Play / pausa |
| L · J | Play · frame anterior |
| , · . | Frame anterior · seguinte |
| Home · End | Início · fim |
| T · R · E · I | Novo texto · retângulo · elipse · imagem |
| Setas (Shift = 10 px) | Mover a camada |
| Delete | Apagar keyframe, marcador ou camada selecionada |
| Ctrl+Z · Ctrl+Y | Desfazer · refazer |
| Ctrl+D | Duplicar camada |
| Ctrl+S · Ctrl+Shift+S · Ctrl+O · Ctrl+N | Guardar · guardar como · abrir · novo |
| Ctrl+E · F5 | Exportar HTML · testar |
| Ctrl + roda do rato na timeline | Zoom |

## Roadmap

1. ~~Runtime, formato de projeto e export HTML~~ (0.1)
2. ~~Editor base: canvas, inspetor, timeline~~ (0.1)
3. Editor de código com autocomplete, export OGraf, Google Fonts embebidas, Lottie, máscaras, caminhos (Pen)
4. **Playout interno** com saída **NDI com alfa** e **DeckLink fill + key**, API HTTP/OSC para o Companion, biblioteca partilhada com o BROADSport
5. Importar GTZIP do vMix e PSD, export para vídeo com alfa, dados ao vivo (JSON/CSV/Google Sheets)

## Desenvolvimento

```bash
npm install
npm start        # abre a app
npm test         # testes do runtime e do exportador
npm run pack     # app em release/win-unpacked
```

O editor também abre num browser normal (sem Electron) para testar a interface: `python -m http.server` na raiz e abrir `/app/index.html`.

Estrutura:

```
runtime/keyfill-runtime.js   motor de animação (vai dentro de cada template)
src/core/project.js          modelo do projeto, keyframes, campos
src/core/exporter.js         gera o HTML do template (+ GDD e SPX)
src/core/kfp.js              ficheiros .kfp
electron/                    processo principal e preload
app/                         interface do editor
installer/KeyfillPlay.iss    instalador (Inno Setup)
```

Cada push na `main` com uma `version` nova no `package.json` gera a release com o instalador (GitHub Actions).
