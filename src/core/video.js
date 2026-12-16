/*
 * Exportar vídeo com transparência: plano de frames, formatos e argumentos do ffmpeg.
 * Sem dependências do Electron (usado pelo processo principal e pelos testes).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KeyfillVideo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Formatos disponíveis. alpha: se o ficheiro leva transparência. */
  var FORMATS = [
    { id: 'prores', title: 'ProRes 4444 com alfa (.mov)', ext: 'mov', alpha: true,
      desc: 'O mais compatível: vMix, CasparCG, Premiere, DaVinci, Resolume, Millumin. Ficheiros grandes, qualidade máxima.' },
    { id: 'qtrle', title: 'QuickTime Animation (.mov)', ext: 'mov', alpha: true,
      desc: 'Sem perdas (RLE). Ótimo para grafismo com cores lisas; leve em barras e pesado em gradientes.' },
    { id: 'webm', title: 'WebM VP9 com alfa (.webm)', ext: 'webm', alpha: true,
      desc: 'Ficheiros pequenos. Para OBS, browsers e páginas web. O vMix e o CasparCG também o leem.' },
    { id: 'png', title: 'Sequência PNG (pasta)', ext: 'png', alpha: true, folder: true,
      desc: 'Um PNG com transparência por frame. Para After Effects, Resolume ou para converter noutro programa.' },
    { id: 'fillkey', title: 'Fill + Key separados (2 × .mp4)', ext: 'mp4', alpha: false, pair: true,
      desc: 'Dois vídeos H.264 alinhados: a cor sobre preto (fill) e a máscara a preto e branco (key). Para mesas ATEM, media players e sistemas de key externo.' }
  ];

  var MODES = [
    { id: 'split', title: 'Entrada e saída em 2 ficheiros (vMix: fica no ar até tirares)' },
    { id: 'full', title: 'Entrada, fica no ar e saída' },
    { id: 'in', title: 'Só a entrada (acaba parado no ar)' },
    { id: 'out', title: 'Só a saída (começa parado no ar)' },
    { id: 'timeline', title: 'Timeline inteira, tal como está' }
  ];

  function formatById(id) {
    for (var i = 0; i < FORMATS.length; i++) if (FORMATS[i].id === id) return FORMATS[i];
    throw new Error('Formato de vídeo desconhecido: ' + id);
  }

  function markers(project) {
    return (project.actions || []).slice().sort(function (a, b) { return a.frame - b.frame; });
  }

  /** O mesmo que Composition.outroFrame / holdFrame do runtime. */
  function outroFrame(project) {
    var m = markers(project).filter(function (a) { return a.type === 'outro'; })[0];
    return m ? m.frame : null;
  }
  function holdFrame(project) {
    var out = outroFrame(project);
    if (out != null) return out;
    var p = markers(project).filter(function (a) { return a.type === 'pause'; })[0];
    return p ? p.frame : project.duration - 1;
  }

  /**
   * Lista de frames a desenhar: [{ frame, scroll }]. "scroll" é o tempo extra (s) dos textos a rolar,
   * para que um rodapé continue a andar enquanto o grafismo está parado no ar.
   * holdSeconds: quanto tempo fica parado no ar (modos full, in e out).
   */
  function framePlan(project, mode, holdSeconds) {
    var fps = project.fps || 25;
    var last = Math.max(0, (project.duration || 1) - 1);
    var out = outroFrame(project);
    var hold = Math.min(last, Math.max(0, holdFrame(project)));
    var extra = Math.max(0, Math.round((Number(holdSeconds) || 0) * fps));
    var plan = [];
    var f, k;
    mode = mode || 'full';
    if (mode === 'timeline') {
      for (f = 0; f <= last; f++) plan.push({ frame: f, scroll: 0 });
      return plan;
    }
    if (mode === 'full' || mode === 'in') for (f = 0; f <= hold; f++) plan.push({ frame: f, scroll: 0 });
    for (k = 1; k <= extra; k++) plan.push({ frame: hold, scroll: k / fps });
    if (mode === 'out' && !extra) plan.push({ frame: hold, scroll: 0 });
    if (mode === 'full' || mode === 'out') {
      var s = extra / fps;
      if (out != null) for (f = out + 1; f <= last; f++) plan.push({ frame: f, scroll: s });
      else for (f = hold - 1; f >= 0; f--) plan.push({ frame: f, scroll: s }); // sem Outro: sai ao contrário
    }
    return plan;
  }

  function rate(fps) {
    // 29.97 / 59.94 como fração exata
    var n = Number(fps) || 25;
    if (Math.abs(n - 29.97) < 0.01) return '30000/1001';
    if (Math.abs(n - 59.94) < 0.01) return '60000/1001';
    if (Math.abs(n - 23.976) < 0.01) return '24000/1001';
    return String(n);
  }

  /**
   * Argumentos do ffmpeg. Entrada: frames BGRA crus com alfa pré-multiplicado (o que o Chromium desenha), pelo stdin.
   * outputs: um caminho (ou dois no fill + key: [fill, key]; ou um padrão %05d na sequência PNG).
   */
  function ffmpegArgs(formatId, width, height, fps, outputs) {
    var fmt = formatById(formatId);
    var outs = [].concat(outputs);
    var args = ['-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', width + 'x' + height, '-r', rate(fps), '-i', 'pipe:0'];
    // o Chromium entrega a cor já multiplicada pelo alfa: desfazer para os formatos com alfa direto
    var straight = 'unpremultiply=inplace=1';
    var toYuv = straight + ',scale=out_color_matrix=bt709:out_range=tv';
    var meta = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
    if (fmt.id === 'prores') {
      args.push('-vf', toYuv, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16',
        '-vendor', 'apl0', '-qscale:v', '4');
      args = args.concat(meta, ['-movflags', '+faststart', outs[0]]);
    } else if (fmt.id === 'qtrle') {
      args.push('-vf', straight, '-c:v', 'qtrle', '-pix_fmt', 'argb', outs[0]);
    } else if (fmt.id === 'webm') {
      args.push('-vf', toYuv, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '12',
        '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-auto-alt-ref', '0');
      args = args.concat(meta, [outs[0]]);
    } else if (fmt.id === 'png') {
      args.push('-vf', straight, '-c:v', 'png', '-pix_fmt', 'rgba', '-start_number', '0', outs[0]);
    } else if (fmt.id === 'fillkey') {
      // fill: a cor pré-multiplicada já é o grafismo sobre preto; key: o alfa em cinzento
      var x264 = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '4', '-tune', 'animation', '-pix_fmt', 'yuv420p',
        '-x264-params', 'keyint=' + Math.max(1, Math.round(Number(fps) || 25)), '-color_range', 'tv', '-movflags', '+faststart'].concat(meta);
      args.push('-filter_complex', '[0:v]split[a][b];[a]format=bgr0,scale=out_color_matrix=bt709:out_range=tv[fill];[b]alphaextract,scale=out_range=tv,format=yuv420p[key]',
        '-map', '[fill]');
      args = args.concat(x264, [outs[0], '-map', '[key]'], x264, [outs[1]]);
    }
    return args;
  }

  /**
   * Trabalhos a desenhar. No modo "split" cada vídeo dá dois ficheiros: _ENTRADA (acaba parado no
   * frame do ar) e _SAIDA (começa exatamente nesse frame), sem tempo no ar. Devolve [{ base, data, mode, hold }].
   */
  function expandJobs(jobs, mode, holdSeconds) {
    var out = [];
    jobs.forEach(function (j) {
      if (mode === 'split') {
        out.push({ base: j.base + '_ENTRADA', data: j.data, mode: 'in', hold: 0 });
        out.push({ base: j.base + '_SAIDA', data: j.data, mode: 'out', hold: 0 });
      } else out.push({ base: j.base, data: j.data, mode: mode, hold: holdSeconds });
    });
    return out;
  }

  /** Total de frames de um modo (os dois ficheiros, no modo split). */
  function planLength(project, mode, holdSeconds) {
    if (mode === 'split') return framePlan(project, 'in', 0).length + framePlan(project, 'out', 0).length;
    return framePlan(project, mode, holdSeconds).length;
  }

  /** Nome de ficheiro seguro (sem / \ : * ? " < > |). */
  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'video';
  }

  /** Caminhos de saída de um vídeo, a partir do caminho base sem extensão. */
  function outputPaths(formatId, base) {
    var fmt = formatById(formatId);
    if (fmt.pair) return [base + '_FILL.mp4', base + '_KEY.mp4'];
    if (fmt.folder) return [base + '/' + base.split(/[\\/]/).pop() + '_%05d.png'];
    return [base + '.' + fmt.ext];
  }

  /**
   * Lista de pessoas (um vídeo por linha). Cada linha: valores separados por ; | ou tab, pela ordem dos campos.
   * Devolve [{ name, data }]; o nome do ficheiro vem do primeiro valor.
   */
  function parseBatch(text, fields) {
    var rows = [];
    var used = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      if (!line.trim() || /^\s*#/.test(line)) return;
      var vals = line.split(/\s*[;|\t]\s*/);
      var data = {};
      fields.forEach(function (f, i) { if (vals[i] != null && vals[i] !== '') data[f.key] = vals[i].trim(); });
      var name = safeName(vals[0]);
      var n = name, i = 2;
      while (used[n.toLowerCase()]) n = name + ' (' + (i++) + ')';
      used[n.toLowerCase()] = true;
      rows.push({ name: n, data: data });
    });
    return rows;
  }

  /**
   * Texto colado do Excel ou de um CSV -> linhas de células. Deteta o separador (tab, ; ou ,)
   * e aceita aspas à maneira do CSV ("Silva, Ana" fica numa célula só).
   */
  function parseTable(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var sep = first.indexOf('\t') >= 0 ? '\t' : first.indexOf(';') >= 0 ? ';' : ',';
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.map(function (r) { return r.map(function (c) { return c.trim(); }); })
      .filter(function (r) { return r.some(function (c) { return c !== ''; }); });
  }

  /** Se a 1.ª linha tem os nomes dos campos (Nome, Cargo…) é um cabeçalho: tira-se. */
  function dropHeader(rows, fields) {
    if (!rows.length) return rows;
    var norm = function (s) { return String(s || '').toLowerCase().replace(/^_/, '').trim(); };
    var names = {};
    fields.forEach(function (f) { names[norm(f.label)] = 1; names[norm(f.key)] = 1; });
    var hits = rows[0].filter(function (c) { return names[norm(c)]; }).length;
    return hits && hits >= Math.min(rows[0].length, fields.length) / 2 ? rows.slice(1) : rows;
  }

  /** Linhas da tabela ({ on, values }) -> trabalhos [{ name, data }]; salta as desligadas e as vazias. */
  function rowsToBatch(rows, fields) {
    var used = {};
    var out = [];
    (rows || []).forEach(function (r) {
      if (!r || r.on === false) return;
      var v = r.values || {};
      var data = {};
      var any = false;
      fields.forEach(function (f) { var x = v[f.key]; if (x != null && String(x).trim() !== '') { data[f.key] = String(x).trim(); any = true; } });
      if (!any) return;
      var name = safeName(data[fields[0].key] || fields.map(function (f) { return data[f.key]; }).filter(Boolean)[0]);
      var nm = name, i = 2;
      while (used[nm.toLowerCase()]) nm = name + ' (' + (i++) + ')';
      used[nm.toLowerCase()] = true;
      out.push({ name: nm, data: data });
    });
    return out;
  }

  return {
    parseTable: parseTable, dropHeader: dropHeader, rowsToBatch: rowsToBatch,
    FORMATS: FORMATS, MODES: MODES, formatById: formatById,
    outroFrame: outroFrame, holdFrame: holdFrame, framePlan: framePlan,
    ffmpegArgs: ffmpegArgs, outputPaths: outputPaths, expandJobs: expandJobs, planLength: planLength, parseBatch: parseBatch, safeName: safeName
  };
});
