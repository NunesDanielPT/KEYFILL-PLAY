# KEYFILL PLAY — novidades

## 0.7.0

- Exportar vídeo: **tabela de pessoas** com uma coluna por campo (ex.: Nome e Cargo). Escreve à mão ou copia as colunas do Excel e cola na 1.ª célula: as linhas são criadas sozinhas (o cabeçalho é ignorado). Também **Importar CSV**
- Cada linha tem uma caixa para a incluir ou não; a contagem mostra quantos vídeos (e ficheiros) vão sair. Um clique em Exportar faz todos
- A tabela fica gravada no projeto (.kfp)

## 0.6.2

- Corrigido: no Windows a exportação de vídeo podia parar logo com "Frame com tamanho inesperado (0×0)". Os desenhos vazios que o Windows entrega ao arrancar são agora ignorados

## 0.6.1

- Vídeo: novo modo **Entrada e saída em 2 ficheiros** (`_ENTRADA` e `_SAIDA`). A entrada acaba parada no ar e a saída começa exatamente nesse frame: no vMix o grafismo fica no ar até tirares o overlay e só então toca a saída. Também funciona com a lista de pessoas
- Corrigido: o primeiro frame de um vídeo que começa a meio da animação (só a saída) podia sair vazio

## 0.6.0

- **Exportar vídeo com transparência** (Exportar › Vídeo com transparência), com a animação completa:
  - **ProRes 4444** com alfa (.mov): vMix, CasparCG, Premiere, DaVinci, Resolume, Millumin
  - **QuickTime Animation** (.mov), sem perdas
  - **WebM VP9** com alfa: OBS e páginas web
  - **Sequência PNG** com transparência (uma pasta)
  - **Fill + Key** separados (dois .mp4): mesas ATEM, media players e key externo
- Escolhe o que exportar: entrada + tempo no ar + saída, só a entrada, só a saída ou a timeline inteira. Os textos com rolagem continuam a andar durante o tempo no ar
- **Um vídeo por pessoa**: cola uma lista (uma linha por pessoa, `Nome ; Cargo`, também do Excel) e sai um ficheiro para cada uma
- Barra de progresso com tempo restante e botão Cancelar; no fim abre a pasta do ficheiro
- O ffmpeg vem incluído na instalação

## 0.5.0

- **Rolagem de texto** nas caixas de texto (inspetor › Rolagem): para a esquerda, direita, cima ou baixo, com velocidade em px/s e espaço entre repetições. O texto entra pela borda, repete sem cortes e continua a andar enquanto está no ar (mesmo parado no Outro) até ao Stop — rodapés e créditos sem keyframes
- O exemplo "Rodapé que corre" passa a usar a rolagem

## 0.4.2

- Corrigido: na app instalada as imagens dos exemplos não apareciam na galeria (a caixa da miniatura ficava com altura zero)

## 0.4.1

- Galeria de exemplos com imagem de cada cena; ao passar o rato por cima, a animação toca na miniatura

## 0.4.0

- **Galeria de exemplos** (botão Exemplos ou Ficheiro › Exemplos…), com miniaturas: lower third, lower third moderno, notícias de última hora, rodapé que corre (crawler em ciclo), previsão do tempo, marcador desportivo, abertura desportiva e "ao vivo" no canto
- Os campos do operador aparecem pela ordem de leitura no ecrã (de cima para baixo, da esquerda para a direita)

## 0.3.2

- O tema escolhe-se só nas Definições (Ficheiro › Definições › Geral); saíram os quadrados de tema da barra de cima

## 0.3.1

- Corrigido: depois de atualizar a partir da 0.1 ou da 0.2.0, a app continuava a abrir a versão antiga (o instalador agora apaga os ficheiros da instalação anterior)

## 0.3.0

- **Barra de menus** como no Photoshop: Ficheiro, Editar, Ver, Animação, Operar e Ajuda, com os atalhos ao lado de cada comando
- **Definições** (Ficheiro › Definições, Ctrl+,): tema, modo ao abrir, reabrir o último projeto, guardar sozinho; saída principal e saídas que ligam sozinhas ao abrir o Operar; placa DeckLink, formato e key por defeito; nome, resolução e fps NDI por defeito; prioridade do processador (de Baixa a Alta, também para as saídas); aceleração por hardware; tamanho e fps de projetos novos; atualizações
- **Atualização automática**: procura versão nova ao arrancar, descarrega com progresso, instala em silêncio e volta a abrir a app
- **Sobre o KEYFILL PLAY** (Ajuda) e lista de **atalhos de teclado**
- Limpar tudo no Operar pede confirmação (pode desligar-se nas Definições)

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
