<p align="center"><img src="assets/icon.png" width="96" alt="KEYFILL PLAY"></p>

# KEYFILL PLAY

**PT** · Editor de grafismo para TV e eventos. Desenhas e animas com keyframes, defines os campos que o operador muda (nome, cargo, imagem…) e exportas um único ficheiro HTML que funciona no **CasparCG**, **SPX Graphics**, **vMix** e **OBS**. Faz parte do [ShowKit](https://github.com/NunesDanielPT/launcher-catalog).

**EN** · Broadcast graphics editor. Design and animate with keyframes, define the fields the operator changes, and export a single HTML file that runs in CasparCG, SPX Graphics, vMix and OBS. Part of ShowKit.

Criado por / Created by **Daniel Nunes** — [github.com/NunesDanielPT](https://github.com/NunesDanielPT)

---

## Download

Instala pelo **ShowKit** ou descarrega o `KEYFILL-PLAY-Setup-x.y.z.exe` da [última release](https://github.com/NunesDanielPT/KEYFILL-PLAY/releases/latest) (Windows 10/11, 64 bits).

## O que já faz (0.5)

- **Camadas**: texto, retângulo, elipse e imagem (PNG, JPG, SVG, GIF, WebP embutidas no projeto)
- **Animação** com keyframes em posição, tamanho, rotação, escala, opacidade, cores, desfoque, sombra, cantos, contorno, tamanho e espaçamento do texto
- **Rolagem de texto** (rodapés e créditos): para a esquerda, direita, cima ou baixo, com velocidade e espaço entre repetições; continua a andar enquanto está no ar
- **Curvas de easing**: linear, suave, in/out, expo, com ressalto, salto, ou bézier personalizada
- **Timeline**: arrastar keyframes, mover e aparar camadas, ver as propriedades animadas da camada selecionada
- **Marcadores**: Pausa (espera por Next), Outro (fim da entrada; o Stop toca a saída), Ciclo e Código (JavaScript num frame)
- **Campos do operador**: qualquer camada de texto ou imagem com uma *chave* (ex.: `_nome`) passa a ser editável no playout; texto comprido encolhe para caber
- **Testar**: janela com Play / Next / Stop / Update que corre exatamente o HTML exportado
- **Exportar HTML**: ficheiro único, sem dependências, com definição de campos para CasparCG (GDD) e SPX embutida
- Projetos `.kfp` (ZIP com `project.json` + imagens), desfazer/refazer, atalhos de teclado
- Três temas de interface (escuro, médio e claro), como no Photoshop, nas Definições
- **8 exemplos** prontos a adaptar: lower thirds, notícias, rodapé que corre, previsão do tempo, marcador e abertura desportiva, "ao vivo" no canto
- **Importar** títulos do vMix GT Designer (`.gtzip`, `.gtxml`) e ficheiros do Photoshop (`.psd`)
- **Exportar** para HTML (CasparCG, vMix, OBS), SPX Graphics, OGraf (EBU), **vídeo com transparência** (ProRes 4444, QuickTime Animation, WebM VP9, sequência PNG, Fill + Key), PNG e JSON
- **Modo Operar** com alinhamento, preview/programa e saídas para o ar: **HDMI**, **NDI** e **Blackmagic DeckLink**
- **Barra de menus** ao estilo do Photoshop, **Definições** (tema, saídas e placas por defeito, prioridade do processador, aceleração por hardware, projetos novos) e **atualização automática** pelas releases do GitHub

## Operar (pôr no ar)

Carrega em **OPERAR** no topo.

1. **+ Projeto atual** junta o grafismo aberto no Criar; **+ Ficheiros** junta vários `.kfp`. **Duplicar** cria outro item do mesmo grafismo (ex.: um oráculo por orador) e editas os campos à direita.
2. **TAKE** (F1 / Enter / duplo clique) põe o item no ar; **NEXT** (F2 / Espaço) avança uma Pausa; **STOP** (F3) tira com a animação de saída; **UPDATE** (F4) manda os campos editados para o que está no ar; **LIMPAR** (Shift+Esc) tira tudo de imediato.
3. Cada item tem uma **camada** (1 a 8). Itens em camadas diferentes ficam no ar ao mesmo tempo; na mesma camada o TAKE troca um pelo outro.
4. Em **Saídas** adicionas onde o programa aparece:

| Saída | Como liga | Precisa de |
|---|---|---|
| **Ecrã / HDMI** | Janela em ecrã inteiro num monitor: *fill* (grafismo sobre preto), *key* (alfa em branco sobre preto) ou *fill + key* em dois monitores. Liga à mesa (ex.: ATEM) e usa luma key. | Um segundo ecrã |
| **NDI** | Fonte NDI na rede, com alfa, em 720p, 1080p ou 4K. | [NDI Runtime ou NDI Tools](https://ndi.video) |
| **Blackmagic DeckLink** | Fill + key externo (duas saídas SDI), key interno da placa, ou programa sobre preto, nos formatos 720p/1080i/1080p/4K. Na mesa liga **Pre Multiplied Key**. | Driver Blackmagic Desktop Video 12 ou mais recente |

O alinhamento grava-se sozinho; **Guardar…** e **Abrir…** usam ficheiros `.kfr`.

## Importar

- **GT Title do vMix** (`.gtzip`, `.gtxml`): camadas aninhadas, textos, imagens, retângulos e elipses (cor, gradiente, contorno), opacidade, rotação e as animações dos storyboards *TransitionIn* e *TransitionOut* (Fade, Fly, Bounce, Scroll, Reveal, Expand, Zoom, ZoomFade, Rotate), convertidas em keyframes. Camadas com nome próprio (ex.: `NOME`) passam a campos. Os *wipes* ficam aproximados com escala a partir da borda; storyboards de dados/páginas, máscaras e sombras não entram (ficam no relatório).
- **Photoshop** (`.psd`): cada layer visível vira camada; os textos ficam editáveis (letra, tamanho, cor, alinhamento) e passam a campos. Uma imagem com nome começado por `_` (ex.: `_logo`) também fica campo. Entrada em cascata e saída em fade, para ajustares depois.

## Usar o template exportado

| Sistema | Como |
|---|---|
| **CasparCG** | Copia o `.html` para a pasta `templates`. `CG 1-20 ADD 1 "lower-third" 1 "{\"_nome\":\"Ana\"}"`, depois `CG 1-20 STOP 1`. Também aceita o XML `templateData` clássico. |
| **SPX Graphics** | Copia para `ASSETS/templates/<projeto>/`. O SPX lê os campos do próprio ficheiro. |
| **vMix** | Input **Web Browser** com o caminho do ficheiro e `?autoplay=1&_nome=Ana`. |
| **OBS** | **Browser source** (ficheiro local), 1920×1080, com `?autoplay=1&_nome=Ana`. |
| **OGraf** | Exporta como **OGraf (EBU)**: pasta com `<nome>.ograf.json` e `graphic.mjs`, para sistemas compatíveis (SPX, OGraf Devtool…). |
| **Vídeo** | Exportar › **Vídeo com transparência**. ProRes 4444 (.mov) para vMix, CasparCG, edição e media servers; QuickTime Animation (.mov) sem perdas; WebM VP9 com alfa; sequência PNG; ou **Fill + Key** em dois .mp4 para mesas ATEM e key externo. Escolhe entrada + tempo no ar + saída (ou só entrada, só saída, timeline inteira) e, se quiseres, **um vídeo por pessoa** a partir de uma tabela (uma coluna por campo; cola do Excel ou importa CSV; fica gravada no projeto). Cada frame é desenhado exatamente, sem depender da velocidade do PC. |

O template expõe as funções globais `play()`, `next()`, `stop()` e `update(dados)`. `update` aceita JSON (`{"_nome":"Ana"}`), um objeto ou o XML do CasparCG.

## Vídeo no vMix: fica no ar até tirares o overlay

1. Exportar › Vídeo com transparência › ProRes 4444 › **Entrada e saída em 2 ficheiros**. Saem `<nome>_ENTRADA.mov` e `<nome>_SAIDA.mov`.
2. No vMix adiciona os dois como inputs de vídeo. Em cada um: **Auto Play** e **Auto Restart** ligados, **Loop** desligado.
3. Transição **Cut** nos dois canais de overlay usados (ex.: Overlay 1 e 2).
4. No input `_ENTRADA` › Triggers: **OnTransitionOut** → `OverlayInput2In` com o input `_SAIDA`.
5. No input `_SAIDA` › Triggers: **OnCompletion** → `OverlayInput2Out`.
6. No ar: carregas em Overlay 1 com a `_ENTRADA` — anima e fica parada no último frame. Quando voltares a carregar em Overlay 1 para a tirar, a `_SAIDA` arranca no mesmo frame e anima a saída; no fim o Overlay 2 desliga-se sozinho.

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
| Ctrl+, | Definições |
| Ctrl+1 · Ctrl+2 | Modo Criar · Operar |
| F11 | Ecrã inteiro |

## Roadmap

1. ~~Runtime, formato de projeto e export HTML~~ (0.1)
2. ~~Editor base: canvas, inspetor, timeline~~ (0.1)
3. ~~Playout com HDMI, NDI e DeckLink; importar GT Title e PSD; export OGraf/SPX/PNG~~ (0.2)
4. API HTTP/OSC para o Companion, biblioteca partilhada com o BROADSport
5. Editor de código com autocomplete, Google Fonts embebidas, Lottie, máscaras, caminhos (Pen), export para vídeo com alfa, dados ao vivo (JSON/CSV/Google Sheets)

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
src/importers/               GT Title (vMix) e PSD
electron/outputs.js          saídas: ecrã/HDMI, NDI, DeckLink
native/kfout.cpp             programa que envia os frames para NDI e DeckLink
electron/                    processo principal e preload
app/operate.js               modo Operar
app/playout.*                página do programa (o que vai para o ar)
app/                         interface do editor
installer/KeyfillPlay.iss    instalador (Inno Setup)
examples/                    exemplos da galeria (gerados por tools/make-examples.js)
```

Cada push na `main` com uma `version` nova no `package.json` gera a release com o instalador (GitHub Actions).
