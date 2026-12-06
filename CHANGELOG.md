# KEYFILL PLAY — novidades

## 0.2.1

- Instalação com os ficheiros da app soltos (sem arquivo asar), para o importador de PSD carregar sempre

## 0.2.0

- **Modo Operar**, separado do Criar: alinhamento de grafismos (cada item com os seus valores e a sua camada), monitores de Preview e Programa, botões TAKE / NEXT / STOP / UPDATE / LIMPAR com atalhos (F1–F4, Enter, Espaço, Shift+Esc), vários grafismos no ar em camadas diferentes, alinhamentos .kfr
- **Saídas para o ar**: ecrã/HDMI em ecrã inteiro (fill, key ou fill + key em dois ecrãs), **NDI** com alfa e **Blackmagic DeckLink** (fill + key externo, key interno ou programa). Uma saída ligada a meio apanha o que já está no ar. Botão Identificar
- **Importar GT Title do vMix** (.gtzip / .gtxml): camadas, textos, imagens, formas, gradientes e animações de entrada e saída convertidas em keyframes; as camadas com nome passam a campos
- **Importar PSD**: cada layer visível vira camada; os textos ficam editáveis e passam a campos
- **Exportar** com mais destinos: HTML (CasparCG, vMix, OBS), pasta SPX Graphics com servidor/canal/camada, pacote **OGraf** (EBU), PNG do frame atual com transparência e projeto em JSON
- Corrigido: o "encolher para caber" não encolhia textos alinhados à direita

## 0.1.1

- Três temas de interface, como no Photoshop: escuro (quase preto), médio e claro. Escolhe nos quadrados ao lado de desfazer/refazer; a escolha fica guardada

## 0.1.0

- Primeira versão
- Editor com camadas de texto, retângulo, elipse e imagem; canvas com mover e redimensionar
- Animação por keyframes com curvas de easing (incluindo bézier personalizada)
- Timeline com keyframes arrastáveis, camadas com início e fim, propriedades animadas por camada
- Marcadores Pausa, Outro, Ciclo e Código
- Campos do operador por chave, com texto que encolhe para caber
- Testar com Play / Next / Stop / Update sobre o HTML exportado
- Exportar HTML único para CasparCG (com GDD), SPX Graphics, vMix e OBS
- Projetos .kfp com imagens embutidas; exemplo de lower third incluído
