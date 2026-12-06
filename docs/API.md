# API do template (KEYFILL PLAY)

Cada template exportado traz o runtime do KEYFILL PLAY. O código que escreves no editor corre só no template (no **Testar** e no playout), nunca no canvas do editor.

## Onde se escreve código

| Sítio | Quando corre | `this` |
|---|---|---|
| Composição → **Código ao carregar** | Uma vez, quando o template abre | a composição |
| Marcador **Código** | Quando a reprodução chega a esse frame | a composição |

Em ambos tens também `kf` (o template) e `data` (os últimos dados recebidos).

## `kf` — o template

| Membro | Descrição |
|---|---|
| `kf.play()` · `kf.next()` · `kf.stop()` · `kf.update(dados)` | Os mesmos comandos que o playout envia |
| `kf.onPlay(fn(next))` | Corre antes do Play. Chama `next()` para continuar com o comportamento normal |
| `kf.onNext(fn(next))` | Idem para Next |
| `kf.onStop(fn(next))` | Idem para Stop |
| `kf.onUpdate(fn(key, value, next))` | Para cada campo recebido |
| `kf.onUpdate("_chave", fn(key, value, next))` | Só para um campo |
| `kf.data` | Últimos valores recebidos, por chave |
| `kf.state` | `idle`, `in` ou `out` |

Os middlewares mais recentes correm primeiro. Se não chamares `next()`, o comportamento normal não acontece.

**Comportamento normal**

- **Play**: toca do frame 0.
- **Next**: se estiver parado numa Pausa, continua. Se estiver no Outro, faz Stop.
- **Stop**: salta para o Outro e toca até ao fim. Sem Outro, toca ao contrário.
- **Update**: procura a camada com essa chave e troca o texto (texto) ou a imagem (imagem).

## Composição (`this`)

| Membro | Descrição |
|---|---|
| `play({ reverse, from })` | Toca (opcionalmente ao contrário ou a partir de um frame) |
| `pause()` | Pára no frame atual |
| `seek(frame)` | Vai a um frame sem tocar |
| `goToAndPlay(frame)` · `goToAndStop(frame)` | Vai a um frame e toca / pára |
| `findByKey("_chave")` | Devolve o elemento com essa chave (ou `null`) |
| `findById(id)` | Idem, pelo id interno da camada |
| `activeFrame` · `duration` · `fps` · `isPlaying` | Estado (só leitura) |
| `outroFrame()` | Frame do marcador Outro (ou `null`) |

## Elemento

| Membro | Descrição |
|---|---|
| `setText(texto)` | Troca o texto (desliga a animação de texto, se houver) |
| `setImage(url)` | Troca a imagem |
| `set(prop, valor)` | Muda qualquer propriedade (ex.: `set("fill", "#ff0000")`) |
| `show()` · `hide()` | Mostra / esconde |
| `node` | O elemento DOM |
| `layer` | Os dados da camada |

## Exemplos

```js
// Código ao carregar: cargo em itálico se tiver "convidado"
kf.onUpdate("_cargo", (key, value, next) => {
  next();
  this.findByKey(key).set("italic", /convidad/i.test(value));
});
```

```js
// Marcador Código no último frame do brilho: repete 3 vezes e segue
this.voltas = (this.voltas || 0) + 1;
if (this.voltas < 3) this.goToAndPlay(20);
```

```js
// Esconder o logótipo quando o campo vem vazio
kf.onUpdate("_logo", (key, value, next) => {
  const el = this.findByKey(key);
  if (!value) el.hide(); else { el.show(); next(); }
});
```

## Rolagem de texto

As caixas de texto têm as propriedades `scroll` (`none`, `toLeft`, `toRight`, `toUp`, `toDown`), `scrollSpeed` (px/s) e `scrollGap` (px entre repetições). Também se mudam por código:

```js
// Acelerar o rodapé quando chega texto novo
kf.onUpdate("_texto", (key, value, next) => {
  next();
  this.findByKey(key).set("scrollSpeed", value.length > 200 ? 260 : 180);
});
```

## Dados aceites por `update`

- JSON em texto: `{"_nome":"Ana","_cargo":"Jornalista"}`
- Objeto JavaScript
- XML do CasparCG: `<templateData><componentData id="_nome"><data id="text" value="Ana"/></componentData></templateData>`
- Parâmetros do endereço: `template.html?autoplay=1&_nome=Ana`
