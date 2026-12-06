/*
 * KEYFILL PLAY — barra de menus (como no Photoshop), Definições, Sobre e atualizações.
 */
(function () {
  'use strict';
  var api = window.keyfill;
  var E = function () { return window.KeyfillEditor; };
  var O = function () { return window.KeyfillOperate; };
  var $ = function (s) { return document.querySelector(s); };
  var el = function () { return E().el.apply(null, arguments); };
  var dialog = function (t, b, o) { return window.KeyfillIO.dialog(t, b, o); };

  var ST = { settings: null, info: {}, update: null, downloading: false, downloaded: false, progress: null };
  window.KeyfillSettings = { get: function () { return ST.settings; } };

  var isOperate = function () { return document.body.classList.contains('mode-operate'); };
  var editorCmd = function (n) { return function () { var c = E().cmd[n]; if (c) c(); }; };
  var opCmd = function (n) { return function () { if (!isOperate()) O().setMode('operate'); var c = O().cmd[n]; if (c) c(); }; };
  var inCreate = function () { return !isOperate(); };

  /* ================================================================== */
  /* Menus                                                               */
  /* ================================================================== */

  var MENUS = [
    { id: 'file', label: 'Ficheiro', items: [
      { label: 'Novo projeto', key: 'Ctrl+N', run: editorCmd('new') },
      { label: 'Abrir…', key: 'Ctrl+O', run: editorCmd('open') },
      { label: 'Abrir o exemplo', run: editorCmd('example') },
      '-',
      { label: 'Guardar', key: 'Ctrl+S', run: editorCmd('save') },
      { label: 'Guardar como…', key: 'Ctrl+Shift+S', run: editorCmd('saveAs') },
      '-',
      { label: 'Importar GT Title / PSD…', key: 'Ctrl+I', run: editorCmd('import') },
      { label: 'Exportar…', key: 'Ctrl+E', run: editorCmd('export') },
      '-',
      { label: 'Definições…', key: 'Ctrl+,', run: function () { openSettings(); } },
      '-',
      { label: 'Sair', key: 'Ctrl+Q', run: function () { api.quit && api.quit(); } }
    ] },
    { id: 'edit', label: 'Editar', items: [
      { label: 'Desfazer', key: 'Ctrl+Z', run: editorCmd('undo'), enabled: inCreate },
      { label: 'Refazer', key: 'Ctrl+Y', run: editorCmd('redo'), enabled: inCreate },
      '-',
      { label: 'Duplicar camada', key: 'Ctrl+D', run: editorCmd('duplicate'), enabled: inCreate },
      { label: 'Apagar camada', key: 'Delete', run: editorCmd('deleteLayer'), enabled: inCreate },
      { label: 'Subir camada', run: editorCmd('layerUp'), enabled: inCreate },
      { label: 'Descer camada', run: editorCmd('layerDown'), enabled: inCreate },
      '-',
      { label: 'Novo texto', key: 'T', run: editorCmd('addText'), enabled: inCreate },
      { label: 'Novo retângulo', key: 'R', run: editorCmd('addRect'), enabled: inCreate },
      { label: 'Nova elipse', key: 'E', run: editorCmd('addEllipse'), enabled: inCreate },
      { label: 'Nova imagem…', key: 'I', run: editorCmd('addImage'), enabled: inCreate },
      '-',
      { label: 'Definições da composição', run: function () { if (isOperate()) O().setMode('create'); E().cmd.composition(); } }
    ] },
    { id: 'view', label: 'Ver', items: [
      { label: 'Modo Criar', key: 'Ctrl+1', run: function () { O().setMode('create'); }, checked: inCreate },
      { label: 'Modo Operar', key: 'Ctrl+2', run: function () { O().setMode('operate'); }, checked: isOperate },
      '-',
      { label: 'Tema escuro', run: function () { setTheme('dark'); }, checked: function () { return window.KeyfillTheme.get() === 'dark'; } },
      { label: 'Tema médio', run: function () { setTheme('medium'); }, checked: function () { return window.KeyfillTheme.get() === 'medium'; } },
      { label: 'Tema claro', run: function () { setTheme('light'); }, checked: function () { return window.KeyfillTheme.get() === 'light'; } },
      '-',
      { label: 'Aproximar timeline', key: 'Ctrl+roda', run: editorCmd('zoomIn'), enabled: inCreate },
      { label: 'Afastar timeline', run: editorCmd('zoomOut'), enabled: inCreate },
      '-',
      { label: 'Ecrã inteiro', key: 'F11', run: function () { if (api.fullscreen) api.fullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); } }
    ] },
    { id: 'anim', label: 'Animação', items: [
      { label: 'Play / pausa', key: 'Espaço', run: editorCmd('togglePlay'), enabled: inCreate },
      { label: 'Ir para o início', key: 'Home', run: editorCmd('first'), enabled: inCreate },
      { label: 'Frame anterior', key: ',', run: editorCmd('prevFrame'), enabled: inCreate },
      { label: 'Frame seguinte', key: '.', run: editorCmd('nextFrame'), enabled: inCreate },
      { label: 'Repetir em ciclo', run: editorCmd('toggleLoop'), enabled: inCreate },
      '-',
      { label: 'Marcador Pausa no frame atual', run: editorCmd('addPause'), enabled: inCreate },
      { label: 'Marcador Outro no frame atual', run: editorCmd('addOutro'), enabled: inCreate },
      { label: 'Marcador Ciclo no frame atual', run: editorCmd('addLoop'), enabled: inCreate },
      { label: 'Marcador Código no frame atual', run: editorCmd('addCode'), enabled: inCreate },
      '-',
      { label: 'Testar como no playout', key: 'F5', run: editorCmd('preview'), enabled: inCreate }
    ] },
    { id: 'operate', label: 'Operar', items: [
      { label: 'TAKE', key: 'F1', run: opCmd('take') },
      { label: 'NEXT', key: 'F2', run: opCmd('next') },
      { label: 'STOP', key: 'F3', run: opCmd('stop') },
      { label: 'UPDATE', key: 'F4', run: opCmd('update') },
      { label: 'Limpar tudo', key: 'Shift+Esc', run: opCmd('clearAll') },
      '-',
      { label: 'Juntar o projeto atual ao alinhamento', run: opCmd('addCurrent') },
      { label: 'Juntar ficheiros ao alinhamento…', run: opCmd('addFiles') },
      { label: 'Abrir alinhamento…', run: opCmd('openFile') },
      { label: 'Guardar alinhamento…', run: opCmd('saveFile') },
      '-',
      { label: 'Saídas e placas…', run: function () { openSettings('outputs'); } },
      { label: 'Identificar saídas', run: function () { if (api.out) { api.out.identify(true); setTimeout(function () { api.out.identify(false); }, 3000); } } }
    ] },
    { id: 'help', label: 'Ajuda', items: [
      { label: 'Atalhos de teclado', run: function () { openShortcuts(); } },
      { label: 'Documentação', run: function () { api.openExternal('https://github.com/NunesDanielPT/KEYFILL-PLAY#readme'); } },
      { label: 'Novidades', run: function () { api.openExternal('https://github.com/NunesDanielPT/KEYFILL-PLAY/blob/main/CHANGELOG.md'); } },
      { label: 'Reportar um problema', run: function () { api.openExternal('https://github.com/NunesDanielPT/KEYFILL-PLAY/issues/new'); } },
      '-',
      { label: 'Procurar atualizações…', run: function () { checkUpdates(true); } },
      { label: 'Abrir a pasta de definições', run: function () { if (api.openFolder) api.openFolder('data'); }, enabled: function () { return !!api.isDesktop; } },
      { label: 'Ferramentas de programador', key: 'Ctrl+Shift+I', run: function () { if (api.devtools) api.devtools(); }, enabled: function () { return !!api.isDesktop; } },
      '-',
      { label: 'Sobre o KEYFILL PLAY', run: function () { openAbout(); } }
    ] }
  ];

  var openMenu = null;

  function buildMenubar() {
    var bar = $('#menus');
    MENUS.forEach(function (m) {
      var b = el('button', { class: 'menu-btn', text: m.label, 'data-menu': m.id });
      b.addEventListener('mousedown', function (e) { e.preventDefault(); if (openMenu === m.id) closeMenu(); else showMenu(m, b); });
      b.addEventListener('mouseenter', function () { if (openMenu && openMenu !== m.id) showMenu(m, b); });
      bar.appendChild(b);
    });
    document.addEventListener('mousedown', function (e) { if (openMenu && !e.target.closest('.menu-drop') && !e.target.closest('.menu-btn')) closeMenu(); });
    window.addEventListener('blur', closeMenu);
  }

  function showMenu(m, btn) {
    closeMenu();
    openMenu = m.id;
    btn.classList.add('open');
    var drop = el('div', { class: 'menu-drop' });
    m.items.forEach(function (it) {
      if (it === '-') { drop.appendChild(el('div', { class: 'menu-sep' })); return; }
      var off = it.enabled && !it.enabled();
      var chk = it.checked && it.checked();
      var row = el('button', { class: 'menu-item' + (off ? ' off' : ''), disabled: off }, [
        el('span', { class: 'mi-check', text: chk ? '✓' : '' }),
        el('span', { class: 'mi-label', text: it.label }),
        el('span', { class: 'mi-key', text: it.key || '' })
      ]);
      row.addEventListener('click', function () { closeMenu(); setTimeout(function () { try { it.run(); } catch (e) { E().showError(e); } }, 0); });
      drop.appendChild(row);
    });
    var r = btn.getBoundingClientRect();
    drop.style.left = r.left + 'px';
    drop.style.top = r.bottom + 'px';
    document.body.appendChild(drop);
  }

  function closeMenu() {
    openMenu = null;
    document.querySelectorAll('.menu-drop').forEach(function (d) { d.remove(); });
    document.querySelectorAll('.menu-btn.open').forEach(function (b) { b.classList.remove('open'); });
  }

  /* ================================================================== */
  /* Definições                                                          */
  /* ================================================================== */

  function save(partial) {
    return api.settings.set(partial).then(function (r) {
      ST.settings = r.settings;
      if (r.restartNeeded) restartPrompt();
      if (r.priorityFailed) E().toast('O Windows não deixou mudar a prioridade de todos os processos (a prioridade Alta pode precisar de administrador).', true);
      return r.settings;
    }).catch(E().showError);
  }

  function setTheme(t) {
    window.KeyfillTheme.set(t);
    save({ general: { theme: t } });
  }

  function restartPrompt() {
    var body = el('div', {}, [
      el('p', { text: 'Esta mudança só tem efeito depois de reiniciar o KEYFILL PLAY.' }),
      el('div', { class: 'btn-row' }, [
        el('button', { class: 'accent', text: 'Reiniciar agora', onclick: function () { if (E().confirmDiscard()) api.relaunch(); } }),
        el('button', { text: 'Mais tarde', onclick: function () { close(); } })
      ])
    ]);
    var close = dialog('Reiniciar', body, { width: 440 });
  }

  var TABS = [
    ['general', 'Geral'], ['outputs', 'Saídas e placas'], ['operate', 'Operação'],
    ['performance', 'Desempenho'], ['projects', 'Novos projetos'], ['updates', 'Atualizações']
  ];

  function openSettings(tab) {
    tab = tab || 'general';
    var S = ST.settings;
    var body = el('div', { class: 'settings' });
    var nav = el('div', { class: 'set-nav' });
    var pane = el('div', { class: 'set-pane' });
    body.appendChild(nav);
    body.appendChild(pane);
    var cache = { outputs: null, devices: null, modes: null };

    function row(label, control, hint) {
      pane.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: label, title: label }), el('div', { class: 'ctl' }, [control])]));
      if (hint) pane.appendChild(el('div', { class: 'hint', html: hint }));
    }
    function h(t) { pane.appendChild(el('h4', { class: 'set-h', text: t })); }
    function select(opts, value, onchange) {
      var s = el('select', {}, opts.map(function (o) { return el('option', { value: o[0], text: o[1], selected: String(o[0]) === String(value) }); }));
      s.addEventListener('change', function () { onchange(s.value); });
      return s;
    }
    function check(value, onchange, text) {
      var c = el('input', { type: 'checkbox', checked: !!value });
      c.addEventListener('change', function () { onchange(c.checked); });
      return el('label', { class: 'chk' }, [c, el('span', { text: text || '' })]);
    }
    function number(value, min, max, onchange) {
      var i = el('input', { type: 'number', value: value, min: min, max: max });
      i.addEventListener('change', function () { var n = Math.round(Number(i.value)); if (isFinite(n) && n >= min && n <= max) onchange(n); else i.value = value; });
      return i;
    }
    function set(section, key, value) {
      var p = {}; p[section] = {}; p[section][key] = value;
      return save(p).then(function (s) { if (s) S = s; });
    }

    function draw() {
      nav.innerHTML = '';
      TABS.forEach(function (t) {
        nav.appendChild(el('button', { class: 'set-tab' + (t[0] === tab ? ' on' : ''), text: t[1], onclick: function () { tab = t[0]; draw(); } }));
      });
      pane.innerHTML = '';
      if (tab === 'general') {
        h('Interface');
        row('Tema', select([['dark', 'Escuro (quase preto)'], ['medium', 'Médio'], ['light', 'Claro']], S.general.theme, function (v) { window.KeyfillTheme.set(v); set('general', 'theme', v); }));
        row('Abrir em', select([['create', 'Modo Criar'], ['operate', 'Modo Operar']], S.general.startMode, function (v) { set('general', 'startMode', v); }), 'O modo com que a app abre.');
        h('Projetos');
        row('Ao arrancar', check(S.general.reopenLast, function (v) { set('general', 'reopenLast', v); }, 'Reabrir o último projeto guardado'), S.lastProject ? 'Último: <code>' + S.lastProject.replace(/</g, '&lt;') + '</code>' : null);
        row('Guardar sozinho', select([[0, 'Desligado'], [1, 'A cada minuto'], [2, 'A cada 2 minutos'], [5, 'A cada 5 minutos'], [10, 'A cada 10 minutos']], S.general.autosaveMinutes, function (v) { set('general', 'autosaveMinutes', Number(v)).then(setupAutosave); }), 'Só para projetos que já têm ficheiro .kfp.');
        row('Ao fechar', check(S.general.confirmOnClose, function (v) { set('general', 'confirmOnClose', v); }, 'Perguntar se há alterações por guardar'));
      } else if (tab === 'outputs') {
        drawOutputs();
      } else if (tab === 'operate') {
        h('Alinhamento');
        row('Depois do TAKE', check(S.operate.advance, function (v) { set('operate', 'advance', v); if (O().state) O().state.advance = v; }, 'Selecionar o item seguinte'));
        row('Limpar tudo', check(S.operate.confirmClear, function (v) { set('operate', 'confirmClear', v); }, 'Pedir confirmação antes de tirar tudo do ar'));
        pane.appendChild(el('div', { class: 'hint', html: 'As saídas que ligam sozinhas escolhem-se no separador <b>Saídas e placas</b>.' }));
      } else if (tab === 'performance') {
        h('Processador');
        row('Prioridade', select([['low', 'Baixa'], ['belowNormal', 'Abaixo do normal'], ['normal', 'Normal'], ['aboveNormal', 'Acima do normal'], ['high', 'Alta']], S.performance.priority, function (v) { set('performance', 'priority', v); }),
          'Aplica-se à app, às janelas de saída e aos envios NDI/DeckLink. Em eventos, <b>Acima do normal</b> ou <b>Alta</b> evita saltos quando o PC está ocupado com outros programas.');
        h('Placa gráfica');
        row('Aceleração por hardware', check(S.performance.hardwareAcceleration, function (v) { set('performance', 'hardwareAcceleration', v); }, 'Usar a placa gráfica para desenhar'), 'Desliga só se vires a imagem a piscar ou janelas pretas. Precisa de reiniciar.');
      } else if (tab === 'projects') {
        h('Valores para projetos novos');
        row('Largura', number(S.projects.width, 16, 7680, function (v) { set('projects', 'width', v); }));
        row('Altura', number(S.projects.height, 16, 4320, function (v) { set('projects', 'height', v); }));
        row('Frames/s', select([[24, '24'], [25, '25'], [30, '30'], [50, '50'], [60, '60']], S.projects.fps, function (v) { set('projects', 'fps', Number(v)); }));
        row('Duração (frames)', number(S.projects.duration, 10, 100000, function (v) { set('projects', 'duration', v); }));
      } else if (tab === 'updates') {
        h('Atualizações');
        row('Ao arrancar', check(S.updates.checkOnStart, function (v) { set('updates', 'checkOnStart', v); }, 'Procurar uma versão nova'));
        row('Descarregar', check(S.updates.autoDownload, function (v) { set('updates', 'autoDownload', v); }, 'Descarregar sozinho e só perguntar para instalar'));
        pane.appendChild(el('div', { class: 'hint', html: 'Versão instalada: <b>' + (ST.info.version || '?') + '</b>. As atualizações vêm das releases do KEYFILL PLAY no GitHub (as mesmas que o ShowKit instala).' }));
        pane.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'accent', text: 'Procurar agora', onclick: function () { close(); checkUpdates(true); } })]));
      }
      pane.appendChild(el('div', { class: 'set-foot' }, [
        el('button', { class: 'mini danger', text: 'Repor tudo como de origem', onclick: function () {
          if (!window.confirm('Repor todas as definições? As saídas configuradas não são apagadas.')) return;
          api.settings.reset().then(function (s) { ST.settings = S = s; window.KeyfillTheme.set(s.general.theme); draw(); });
        } })
      ]));
    }

    function drawOutputs() {
      h('Saídas');
      if (!api.isDesktop) { pane.appendChild(el('div', { class: 'hint', text: 'As saídas só existem na app instalada.' })); return; }
      if (!cache.outputs) {
        pane.appendChild(el('div', { class: 'hint', text: 'A procurar saídas e placas…' }));
        Promise.all([api.out.list(), api.out.devices(), api.out.modes()]).then(function (r) {
          cache.outputs = r[0] || []; cache.devices = r[1] || {}; cache.modes = r[2] || {};
          if (tab === 'outputs') draw();
        }).catch(E().showError);
        return;
      }
      var outs = cache.outputs;
      if (!outs.length) pane.appendChild(el('div', { class: 'hint', text: 'Ainda não há saídas. Cria-as no modo Operar (painel Saídas) ou com o botão abaixo.' }));
      if (outs.length) {
        row('Saída principal', select([['', '— nenhuma —']].concat(outs.map(function (o) { return [o.id, o.name]; })), S.operate.mainOutput, function (v) { set('operate', 'mainOutput', v); }), 'A saída que usas mais; aparece destacada e liga primeiro.');
        pane.appendChild(el('div', { class: 'hint', text: 'Ligar sozinhas ao abrir o modo Operar:' }));
        outs.forEach(function (o) {
          var on = (S.operate.autoStartOutputs || []).indexOf(o.id) >= 0;
          pane.appendChild(el('div', { class: 'row nokf' }, [el('label', { text: '' }), check(on, function (v) {
            var list = (S.operate.autoStartOutputs || []).filter(function (x) { return x !== o.id; });
            if (v) list.push(o.id);
            set('operate', 'autoStartOutputs', list);
          }, o.name)]));
        });
      }
      pane.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'mini', text: '+ Nova saída…', onclick: function () { close(); O().setMode('operate'); O().cmd.addOutput(); } })]));

      h('Placas e bibliotecas encontradas');
      var dv = cache.devices;
      var dl = dv.decklink;
      pane.appendChild(el('div', { class: 'hint', html:
        '<b>NDI:</b> ' + (dv.ndi ? 'disponível (<code>' + (dv.ndiMessage || '') + '</code>)' : '<span style="color:var(--danger)">' + (dv.ndiMessage || 'não encontrado') + '</span>') + '<br>' +
        '<b>Blackmagic DeckLink:</b> ' + (dl === null || dl === undefined ? '<span style="color:var(--danger)">driver Desktop Video não encontrado</span>' : dl.length ? dl.map(function (d) { return (d.index + 1) + '. ' + d.name + (d.externalKey ? ' (fill + key)' : d.internalKey ? ' (key interno)' : ''); }).join(' · ') : 'nenhuma placa ligada') }));
      pane.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'mini', text: 'Procurar outra vez', onclick: function () { cache.outputs = null; draw(); } })]));

      h('Valores para saídas novas');
      var D = S.outputDefaults;
      row('Placa DeckLink', select((dl && dl.length ? dl.map(function (d) { return [d.index, (d.index + 1) + '. ' + d.name]; }) : [[0, 'Placa 1']]), D.decklinkDevice, function (v) { set('outputDefaults', 'decklinkDevice', Number(v)); }));
      row('Formato DeckLink', select(Object.keys(cache.modes).map(function (k) { return [k, cache.modes[k].label]; }), D.decklinkMode, function (v) { set('outputDefaults', 'decklinkMode', v); }));
      row('Key DeckLink', select([['external', 'Fill + key externo'], ['internal', 'Key interno'], ['none', 'Sem key']], D.decklinkKeyer, function (v) { set('outputDefaults', 'decklinkKeyer', v); }));
      var nn = el('input', { type: 'text', value: D.ndiName });
      nn.addEventListener('change', function () { set('outputDefaults', 'ndiName', nn.value || 'KEYFILL PLAY'); });
      row('Nome NDI', nn);
      row('Resolução NDI', select([['1920x1080', '1920×1080'], ['1280x720', '1280×720'], ['3840x2160', '3840×2160']], D.ndiResolution, function (v) { set('outputDefaults', 'ndiResolution', v); }));
      row('Frames/s NDI', select([['25', '25'], ['29.97', '29.97'], ['30', '30'], ['50', '50'], ['59.94', '59.94'], ['60', '60']], D.ndiFps, function (v) { set('outputDefaults', 'ndiFps', v); }));
      row('Sinal no ecrã', select([['fill', 'Fill'], ['key', 'Key'], ['fillkey', 'Fill + key']], D.screenSignal, function (v) { set('outputDefaults', 'screenSignal', v); }));
    }

    draw();
    var close = dialog('Definições', body, { width: 820 });
  }

  /* ================================================================== */
  /* Sobre, atalhos                                                      */
  /* ================================================================== */

  function openAbout() {
    var i = ST.info;
    var body = el('div', { class: 'about' }, [
      el('img', { src: '../assets/icon.png', alt: '' }),
      el('div', {}, [
        el('h2', { html: 'KEYFILL <span>PLAY</span>' }),
        el('p', { text: 'Versão ' + (i.version || '?') + (i.packaged === false ? ' (desenvolvimento)' : '') }),
        el('p', { text: 'Editor e playout de grafismo HTML para televisão e eventos: CasparCG, SPX, OGraf, vMix, OBS, HDMI, NDI e Blackmagic DeckLink.' }),
        el('p', { html: 'Criado por <b>Daniel Nunes</b> · parte do ShowKit' }),
        el('p', { class: 'hint', text: [i.electron ? 'Electron ' + i.electron : '', i.chrome ? 'Chromium ' + i.chrome : '', i.node ? 'Node ' + i.node : '', i.platform || ''].filter(Boolean).join(' · ') }),
        el('p', { class: 'hint', text: 'Inclui: ag-psd e fflate (MIT); cabeçalhos do SDK Blackmagic DeckLink (licença Blackmagic Design). NDI® é uma marca registada da Vizrt NDI AB.' }),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'accent', text: 'Procurar atualizações', onclick: function () { close(); checkUpdates(true); } }),
          el('button', { text: 'GitHub', onclick: function () { api.openExternal('https://github.com/NunesDanielPT/KEYFILL-PLAY'); } }),
          el('button', { text: 'Novidades', onclick: function () { api.openExternal('https://github.com/NunesDanielPT/KEYFILL-PLAY/blob/main/CHANGELOG.md'); } })
        ])
      ])
    ]);
    var close = dialog('Sobre o KEYFILL PLAY', body, { width: 600 });
  }

  function openShortcuts() {
    var rows = [
      ['Criar', ''], ['Espaço / K', 'Play / pausa'], ['L · J', 'Play · frame anterior'], [', · .', 'Frame anterior · seguinte'], ['Home · End', 'Início · fim'],
      ['T · R · E · I', 'Novo texto · retângulo · elipse · imagem'], ['Setas (Shift = 10 px)', 'Mover a camada'], ['Delete', 'Apagar keyframe, marcador ou camada'],
      ['Ctrl+Z · Ctrl+Y', 'Desfazer · refazer'], ['Ctrl+D', 'Duplicar camada'], ['F5', 'Testar'], ['Ctrl+E · Ctrl+I', 'Exportar · importar'],
      ['Operar', ''], ['F1 · Enter · duplo clique', 'TAKE'], ['F2 · Espaço', 'NEXT'], ['F3', 'STOP'], ['F4', 'UPDATE'], ['Shift+Esc', 'Limpar tudo'], ['↑ ↓', 'Item anterior · seguinte'],
      ['Geral', ''], ['Ctrl+N · Ctrl+O · Ctrl+S', 'Novo · abrir · guardar'], ['Ctrl+1 · Ctrl+2', 'Modo Criar · Operar'], ['Ctrl+,', 'Definições'], ['F11', 'Ecrã inteiro'], ['Ctrl+Q', 'Sair']
    ];
    var t = el('table', { class: 'keys' }, rows.map(function (r) {
      return r[1] ? el('tr', {}, [el('td', {}, [el('kbd', { text: r[0] })]), el('td', { text: r[1] })]) : el('tr', {}, [el('th', { colspan: 2, text: r[0] })]);
    }));
    dialog('Atalhos de teclado', t, { width: 560 });
  }

  /* ================================================================== */
  /* Atualizações                                                        */
  /* ================================================================== */

  function badge() {
    var b = $('#update-badge');
    if (!b) return;
    var u = ST.update;
    b.classList.toggle('hidden', !(u && u.available));
    if (u && u.available) b.textContent = ST.downloaded ? 'Instalar ' + u.version : ST.downloading ? 'A descarregar ' + (ST.progress || '') : 'Nova versão ' + u.version;
  }

  function checkUpdates(manual) {
    if (!api.update) return manual && E().toast('Atualizações só na app instalada.', true);
    if (manual) E().toast('A procurar atualizações…');
    api.update.check().then(function (u) {
      ST.update = u;
      badge();
      if (u.dev) { if (manual) E().toast('Versão de desenvolvimento: as atualizações só funcionam na app instalada.'); return; }
      if (!u.available) { if (manual) E().toast('Tens a versão mais recente (' + u.current + ').'); return; }
      if (manual) openUpdate();
      else if (ST.settings && ST.settings.updates.autoDownload) download(false);
    }).catch(function (e) { if (manual) E().showError(e); });
  }

  function download(show) {
    if (ST.downloading || ST.downloaded) { if (show) openUpdate(); return Promise.resolve(); }
    ST.downloading = true; badge();
    return api.update.download(ST.update).then(function () {
      ST.downloading = false; ST.downloaded = true; badge();
      E().toast('A versão ' + ST.update.version + ' está pronta a instalar.');
      if (show) openUpdate();
    }).catch(function (e) { ST.downloading = false; badge(); E().showError(e); });
  }

  function openUpdate() {
    var u = ST.update;
    if (!u || !u.available) return checkUpdates(true);
    var body = el('div', { class: 'update' });
    body.appendChild(el('p', { html: 'Instalada: <b>' + u.current + '</b> → nova: <b>' + u.version + '</b>' + (u.size ? ' (' + Math.round(u.size / 1048576) + ' MB)' : '') }));
    if (u.notes) body.appendChild(el('pre', { class: 'notes', text: u.notes.slice(0, 4000) }));
    var bar = el('div', { class: 'progress' }, [el('div', { class: 'fill' })]);
    var status = el('div', { class: 'hint', text: '' });
    body.appendChild(bar);
    body.appendChild(status);
    var go = el('button', { class: 'accent' });
    var setBtn = function () {
      go.textContent = ST.downloaded ? 'Instalar e reiniciar' : ST.downloading ? 'A descarregar…' : 'Descarregar';
      go.disabled = ST.downloading;
      bar.style.display = ST.downloading || ST.downloaded ? '' : 'none';
      if (ST.downloaded) { bar.firstChild.style.width = '100%'; status.textContent = 'Descarregado. A app fecha, instala a versão nova e volta a abrir.'; }
    };
    go.addEventListener('click', function () {
      if (ST.downloaded) {
        if (O().anyOnAir && O().anyOnAir() && !window.confirm('Há grafismos no ar. As saídas vão desligar durante a atualização. Continuar?')) return;
        if (!E().confirmDiscard()) return;
        api.update.install().catch(E().showError);
      } else download(false).then(setBtn);
      setBtn();
    });
    progressView = function (p) {
      var pct = p.total ? Math.round(p.got / p.total * 100) : 0;
      bar.firstChild.style.width = pct + '%';
      status.textContent = Math.round(p.got / 1048576) + ' MB' + (p.total ? ' de ' + Math.round(p.total / 1048576) + ' MB' : '');
    };
    body.appendChild(el('div', { class: 'btn-row' }, [go, el('button', { text: 'Ver no GitHub', onclick: function () { api.openExternal(u.page); } })]));
    setBtn();
    dialog('Atualização disponível', body, { width: 600, onClose: function () { progressView = null; } });
  }
  var progressView = null;

  /* ================================================================== */
  /* Guardar sozinho, teclado, arranque                                  */
  /* ================================================================== */

  var autosaveTimer = null;
  function setupAutosave() {
    clearInterval(autosaveTimer);
    var m = ST.settings && ST.settings.general.autosaveMinutes;
    if (m > 0) autosaveTimer = setInterval(function () { E().autosave(); }, m * 60000);
  }

  function onKey(e) {
    var ctrl = e.ctrlKey || e.metaKey;
    var k = e.key.toLowerCase();
    if (ctrl && e.key === ',') { e.preventDefault(); return openSettings(); }
    if (ctrl && k === '1') { e.preventDefault(); return O().setMode('create'); }
    if (ctrl && k === '2') { e.preventDefault(); return O().setMode('operate'); }
    if (ctrl && k === 'q') { e.preventDefault(); return api.quit && api.quit(); }
    if (ctrl && e.shiftKey && k === 'i' && api.devtools) { e.preventDefault(); return api.devtools(); }
    if (e.key === 'F11') { e.preventDefault(); if (api.fullscreen) api.fullscreen(); }
    if (e.key === 'Escape' && openMenu) { e.preventDefault(); closeMenu(); }
  }

  function init() {
    buildMenubar();
    window.addEventListener('keydown', onKey);
    $('#update-badge').addEventListener('click', function () { if (ST.downloaded || !ST.downloading) openUpdate(); });
    if (api.update) api.update.onProgress(function (p) {
      ST.progress = p.total ? Math.round(p.got / p.total * 100) + '%' : Math.round(p.got / 1048576) + ' MB';
      badge();
      if (progressView) progressView(p);
    });
    window.KeyfillTheme.onChange = function (t) { if (ST.settings && ST.settings.general.theme !== t) save({ general: { theme: t } }); };
    Promise.all([api.settings.get(), api.info()]).then(function (r) {
      ST.settings = r[0];
      ST.info = r[1] || {};
      window.KeyfillTheme.set(ST.settings.general.theme);
      setupAutosave();
      if (O().state) O().state.advance = ST.settings.operate.advance;
      if (ST.settings.general.startMode === 'operate') O().setMode('operate');
      if (ST.settings.general.reopenLast && ST.settings.lastProject && !(ST.info && ST.info.openFile)) E().openFile(ST.settings.lastProject);
      if (ST.settings.updates.checkOnStart) setTimeout(function () { checkUpdates(false); }, 4000);
    }).catch(function (e) { console.error(e); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.KeyfillMenu = { openSettings: openSettings, openAbout: openAbout, checkUpdates: checkUpdates };
})();
