/* =========================================================
   AVEXPRESS · Carga rápida de imágenes (entrega 40)

   En cada campo para adjuntar imágenes agrega un recuadro donde se puede:
     - PEGAR una captura con Ctrl+V (sin guardarla antes en el equipo),
     - ARRASTRAR y soltar una imagen (o un PDF, si el campo los acepta).
   El botón de siempre para elegir archivos sigue igual, y se pueden
   combinar los tres hasta el máximo del campo.

   Lo pegado o arrastrado se COMPRIME en el navegador (JPEG, lado mayor
   1600 px) y se coloca en el MISMO campo de archivo de siempre, que avisa a
   la pantalla como si se hubiera elegido con el botón. Así lo revisan las
   mismas validaciones y lo guarda la misma función: ningún Js.html ni el
   servidor cambian.

   No se activa en:
     - el módulo del Piloto (no carga este archivo),
     - los logotipos (Clientes y Configuración) ni la foto del QR de Bodega,
     - campos con data-avx-sin-pegado, ocultos (hidden) o con "capture"
       (cámara del celular),
     - pantallas táctiles sin mouse (en el celular no hay Ctrl+V).

   Se carga solo desde JsMensajes.js. No hay que tocar Apps Script.
   ========================================================= */

(function() {
  'use strict';

  if (window.AVX_CARGA_RAPIDA) return;

  var CFG = {
    ladoMaximo: 1600,
    calidad: 0.82,
    maximoMultiple: 4,
    excluidos: ['inputLogo', 'archivoLogo', 'fotoQR']
  };

  var ESTADOS = [];          // { input, zona, minis, ultimos: [File] }
  var ARMADA = null;         // zona que eligió el usuario con un clic
  var PROPIO = false;        // el "change" lo disparamos nosotros

  /* ---------------------------------------------------------
     ¿Qué campos se mejoran?
     --------------------------------------------------------- */

  function aceptaImagenes(input) {
    var acc = String(input.getAttribute('accept') || '').toLowerCase();
    return acc.indexOf('image') > -1;
  }

  function esCandidato(input) {
    if (!input || input.type !== 'file' || input.disabled) return false;
    if (input.getAttribute('data-avx-pegado')) return false;
    if (input.hasAttribute('data-avx-sin-pegado')) return false;
    if (input.hasAttribute('capture')) return false;
    if (input.hidden) return false;            // campos con su propio diseño (botón aparte)
    if (CFG.excluidos.indexOf(input.id) > -1) return false;
    return aceptaImagenes(input);
  }

  function hayMouse() {
    try {
      if (!window.matchMedia) return true;
      return window.matchMedia('(any-pointer: fine)').matches || !window.matchMedia('(pointer: coarse)').matches;
    } catch (e) { return true; }
  }

  function maximoDe(input) {
    var n = Number(input.getAttribute('data-avx-max'));
    if (n > 0) return n;
    return input.multiple ? CFG.maximoMultiple : 1;
  }

  function aceptaTipo(input, tipo) {
    var acc = String(input.getAttribute('accept') || '').toLowerCase().split(',').map(function(x) { return x.trim(); });
    tipo = String(tipo || '').toLowerCase();
    return acc.some(function(a) {
      if (!a) return false;
      if (a === tipo) return true;
      if (a.slice(-2) === '/*') return tipo.indexOf(a.slice(0, -1)) === 0;
      if (a === '.pdf') return tipo === 'application/pdf';
      if (a === '.jpg' || a === '.jpeg') return tipo === 'image/jpeg';
      if (a === '.png') return tipo === 'image/png';
      return false;
    });
  }

  /* ---------------------------------------------------------
     Estilos (una vez)
     --------------------------------------------------------- */

  function ponerEstilos() {
    if (document.getElementById('avxCargaRapidaCss')) return;
    var css =
      '.avx-pegar{border:2px dashed #94a3b8;border-radius:.6rem;background:#f8fafc;padding:.65rem .8rem;' +
        'text-align:center;color:#475569;cursor:pointer;margin-bottom:.4rem;outline:none;transition:background .15s,border-color .15s}' +
      '.avx-pegar:hover{border-color:#64748b}' +
      '.avx-pegar.armada,.avx-pegar:focus{border-color:#198754;background:#f0fdf4;color:#166534}' +
      '.avx-pegar.arrastre{border-color:#0d6efd;background:#eff6ff;color:#1d4ed8}' +
      '.avx-pegar .avx-pegar-t{font-weight:600;font-size:.88rem}' +
      '.avx-pegar .avx-pegar-s{font-size:.75rem;opacity:.85}' +
      '.avx-pegar kbd{display:inline-block;border:1px solid #cbd5e1;border-bottom-width:3px;border-radius:.3rem;' +
        'padding:0 .3rem;background:#fff;color:#0f172a;font-size:.72rem;font-family:ui-monospace,monospace;box-shadow:none}' +
      '.avx-minis{display:flex;flex-wrap:wrap;gap:.45rem;margin:.1rem 0 .45rem}' +
      '.avx-minis:empty{display:none}' +
      '.avx-mini{position:relative;width:96px;border:1px solid #e5e7eb;border-radius:.45rem;overflow:hidden;background:#fff}' +
      '.avx-mini img{display:block;width:96px;height:72px;object-fit:cover}' +
      '.avx-mini .avx-mini-doc{height:72px;display:grid;place-items:center;font-size:1.6rem;background:#f8fafc}' +
      '.avx-mini .avx-mini-p{font-size:.64rem;padding:.15rem .3rem;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-top:1px solid #f1f5f9}' +
      '.avx-mini .avx-mini-x{position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;border:0;padding:0;' +
        'background:rgba(0,0,0,.65);color:#fff;font-size:.72rem;line-height:20px;cursor:pointer}' +
      '.avx-pegar-aviso{position:fixed;top:16px;right:16px;z-index:200000;max-width:22rem;padding:.5rem .85rem;border-radius:.5rem;' +
        'color:#fff;font-size:.85rem;box-shadow:0 6px 20px rgba(0,0,0,.25);font-family:system-ui,Segoe UI,Arial,sans-serif}' +
      '.avx-pegar-aviso.ok{background:#198754}.avx-pegar-aviso.mal{background:#b45309}';

    var s = document.createElement('style');
    s.id = 'avxCargaRapidaCss';
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------------------------------------------------------
     Aviso breve (no usa SweetAlert: no interrumpe al usuario)
     --------------------------------------------------------- */

  var temporizadorAviso = null;

  function aviso(texto, malo) {
    var el = document.getElementById('avxPegarAviso');
    if (!el) {
      el = document.createElement('div');
      el.id = 'avxPegarAviso';
      document.body.appendChild(el);
    }
    el.className = 'avx-pegar-aviso ' + (malo ? 'mal' : 'ok');
    el.textContent = texto;
    el.style.display = 'block';
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(function() { el.style.display = 'none'; }, malo ? 4500 : 2600);
  }

  function kb(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  /* ---------------------------------------------------------
     Compresión (JPEG)
     --------------------------------------------------------- */

  function cargarImagen(archivo) {
    return new Promise(function(resolver, rechazar) {
      var url = URL.createObjectURL(archivo);
      var img = new Image();
      img.onload = function() { resolver({ img: img, url: url }); };
      img.onerror = function() { URL.revokeObjectURL(url); rechazar(new Error('imagen')); };
      img.src = url;
    });
  }

  function nombreBase(archivo) {
    var n = String(archivo && archivo.name || '').replace(/\.[^.]+$/, '');
    if (!n || n === 'image' || n === 'blob') {
      var d = new Date();
      var dos = function(x) { return (x < 10 ? '0' : '') + x; };
      n = 'captura-' + d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + '-' +
        dos(d.getHours()) + dos(d.getMinutes()) + dos(d.getSeconds());
    }
    return n;
  }

  /** Devuelve un File JPEG reducido; si no conviene, el original. */
  function comprimir(archivo) {
    if (!archivo || String(archivo.type).indexOf('image/') !== 0) return Promise.resolve(archivo);

    return cargarImagen(archivo).then(function(x) {
      var img = x.img;
      var escala = Math.min(1, CFG.ladoMaximo / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || 1) * escala));
      c.height = Math.max(1, Math.round((img.naturalHeight || 1) * escala));

      var ctx = c.getContext('2d');
      // Fondo blanco: una captura PNG transparente quedaría negra en JPEG.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(x.url);

      return new Promise(function(resolver) {
        c.toBlob(function(blob) {
          if (!blob) { resolver(archivo); return; }
          // Un JPEG pequeño que ya venía bien no se agranda.
          if (archivo.type === 'image/jpeg' && blob.size >= archivo.size) { resolver(archivo); return; }
          var f;
          try { f = new File([blob], nombreBase(archivo) + '.jpg', { type: 'image/jpeg', lastModified: Date.now() }); }
          catch (e) { blob.name = nombreBase(archivo) + '.jpg'; f = blob; }
          f.__avxOriginal = archivo.size;
          resolver(f);
        }, 'image/jpeg', CFG.calidad);
      });
    }).catch(function() { return archivo; });
  }

  /* ---------------------------------------------------------
     Poner archivos en el campo de siempre
     --------------------------------------------------------- */

  function listaDe(input) { return Array.prototype.slice.call(input.files || []); }

  function firma(lista) {
    return lista.map(function(f) { return f.name + ':' + f.size + ':' + f.lastModified; }).join('|');
  }

  function colocar(estado, lista) {
    var dt;
    try { dt = new DataTransfer(); } catch (e) { return false; }
    lista.forEach(function(f) { dt.items.add(f); });

    PROPIO = true;
    try {
      estado.input.files = dt.files;
      estado.input.dispatchEvent(new Event('input', { bubbles: true }));
      estado.input.dispatchEvent(new Event('change', { bubbles: true }));
    } finally {
      PROPIO = false;
    }

    // La pantalla pudo rechazarlos (tipo, tamaño): se muestra lo que quedó.
    setTimeout(function() { pintar(estado); }, 0);
    return true;
  }

  function agregar(estado, archivos, origen) {
    var input = estado.input;
    var max = maximoDe(input);

    // Las imágenes se convierten a JPEG; lo demás (un PDF) solo si el campo lo acepta.
    var validos = archivos.filter(function(f) {
      return f && (String(f.type).indexOf('image/') === 0 || aceptaTipo(input, f.type));
    });
    if (!validos.length) {
      aviso('Ese archivo no se puede adjuntar aquí.', true);
      return Promise.resolve();
    }

    return Promise.all(validos.map(comprimir)).then(function(listos) {
      listos = listos.filter(function(f) { return aceptaTipo(input, f.type); });
      if (!listos.length) { aviso('Ese tipo de archivo no se acepta aquí.', true); return; }

      var actuales = max > 1 ? listaDe(input) : [];
      var espacio = max - actuales.length;

      if (max > 1 && espacio <= 0) {
        aviso('Ya tiene ' + max + ' imágenes. Quite una para agregar otra.', true);
        return;
      }

      var quedan = listos.slice(0, max > 1 ? espacio : 1);
      colocar(estado, actuales.concat(quedan));

      var f = quedan[0];
      var varias = quedan.length > 1;
      var verbo = origen === 'soltar'
        ? (varias ? 'Imágenes agregadas' : 'Imagen agregada')
        : (varias ? 'Imágenes pegadas' : 'Imagen pegada');
      if (String(f.type).indexOf('image/') !== 0) verbo = varias ? 'Archivos agregados' : 'Archivo agregado';

      aviso(verbo + (varias ? ' (' + quedan.length + ')' : '') +
        (f.__avxOriginal && f.__avxOriginal > f.size ? ' · ' + kb(f.__avxOriginal) + ' → ' + kb(f.size) : ' · ' + kb(f.size)) +
        (listos.length > quedan.length ? ' · se ignoraron ' + (listos.length - quedan.length) + ' (máximo ' + max + ')' : ''),
        listos.length > quedan.length);
    });
  }

  function quitar(estado, indice) {
    var lista = listaDe(estado.input);
    lista.splice(indice, 1);
    colocar(estado, lista);
  }

  /* ---------------------------------------------------------
     Recuadro y miniaturas
     --------------------------------------------------------- */

  function textoZona(estado) {
    var input = estado.input;
    var max = maximoDe(input);
    var n = listaDe(input).length;
    var pdf = aceptaTipo(input, 'application/pdf');

    var t;
    if (max > 1) {
      t = n >= max
        ? 'Ya tiene ' + max + ' imágenes'
        : (n ? 'Pegue otra con <kbd>Ctrl</kbd> + <kbd>V</kbd> (puede agregar ' + (max - n) + ' más)'
             : 'Pegue aquí la captura con <kbd>Ctrl</kbd> + <kbd>V</kbd>');
    } else {
      t = n ? 'Pegue con <kbd>Ctrl</kbd> + <kbd>V</kbd> para reemplazarla'
            : 'Pegue aquí la imagen con <kbd>Ctrl</kbd> + <kbd>V</kbd>';
    }

    var s = 'o arrástrela a este recuadro' + (pdf ? ' (un PDF también)' : '') +
      ' · también puede elegir el archivo abajo' + (max > 1 ? ' · máx. ' + max : '');

    return '<div class="avx-pegar-t">📋 ' + t + '</div><div class="avx-pegar-s">' + s + '</div>';
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pintar(estado) {
    var lista = listaDe(estado.input);
    estado.ultimos = lista;
    estado.firma = firma(lista);
    estado.zona.innerHTML = textoZona(estado);

    (estado.urls || []).forEach(function(u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    estado.urls = [];

    estado.minis.innerHTML = '';
    lista.forEach(function(f, i) {
      var caja = document.createElement('div');
      caja.className = 'avx-mini';

      var vista;
      if (String(f.type).indexOf('image/') === 0) {
        var u = URL.createObjectURL(f);
        estado.urls.push(u);
        vista = '<img alt="" src="' + u + '">';
      } else {
        vista = '<div class="avx-mini-doc">📄</div>';
      }

      caja.innerHTML = vista +
        '<button type="button" class="avx-mini-x" title="Quitar" aria-label="Quitar">✕</button>' +
        '<div class="avx-mini-p" title="' + esc(f.name) + '">' + esc(f.name) + ' · ' + kb(f.size) + '</div>';

      caja.querySelector('.avx-mini-x').addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        quitar(estado, i);
      });

      estado.minis.appendChild(caja);
    });
  }

  function armar(zona) {
    if (ARMADA && ARMADA !== zona) ARMADA.classList.remove('armada');
    ARMADA = zona;
    if (zona) zona.classList.add('armada');
  }

  function mejorar(input) {
    if (!esCandidato(input) || !input.parentNode) return;
    input.setAttribute('data-avx-pegado', '1');

    var zona = document.createElement('div');
    zona.className = 'avx-pegar';
    zona.tabIndex = 0;
    zona.setAttribute('role', 'button');
    zona.setAttribute('data-avx-para', input.id || '');

    var minis = document.createElement('div');
    minis.className = 'avx-minis';

    input.parentNode.insertBefore(zona, input);
    input.parentNode.insertBefore(minis, input);

    var estado = { input: input, zona: zona, minis: minis, ultimos: [], firma: '' };
    zona.__avxEstado = estado;
    ESTADOS.push(estado);

    zona.addEventListener('click', function() { armar(zona); zona.focus(); });
    zona.addEventListener('focus', function() { armar(zona); });

    zona.addEventListener('dragenter', function(e) { e.preventDefault(); zona.classList.add('arrastre'); });
    zona.addEventListener('dragover', function(e) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      zona.classList.add('arrastre');
    });
    zona.addEventListener('dragleave', function() { zona.classList.remove('arrastre'); });
    zona.addEventListener('drop', function(e) {
      e.preventDefault();
      zona.classList.remove('arrastre');
      armar(zona);
      var archivos = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []);
      if (archivos.length) agregar(estado, archivos, 'soltar');
    });

    pintar(estado);
  }

  function revisar(raiz) {
    if (!hayMouse()) return;
    var lista = [];
    if (raiz && raiz.nodeType === 1 && raiz.matches && raiz.matches('input[type="file"]')) lista.push(raiz);
    if (raiz && raiz.querySelectorAll) {
      lista = lista.concat(Array.prototype.slice.call(raiz.querySelectorAll('input[type="file"]')));
    }
    lista.forEach(mejorar);
  }

  /* Quita del registro los campos que la pantalla volvió a dibujar. */
  function limpiar() {
    ESTADOS = ESTADOS.filter(function(e) {
      var vivo = document.documentElement.contains(e.input);
      if (!vivo) {
        (e.urls || []).forEach(function(u) { try { URL.revokeObjectURL(u); } catch (x) {} });
        if (ARMADA === e.zona) ARMADA = null;
      }
      return vivo;
    });
  }

  function visible(el) {
    return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  }

  /* ---------------------------------------------------------
     Pegar (Ctrl+V)
     --------------------------------------------------------- */

  function archivosDelPortapapeles(e) {
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return [];

    var lista = [];
    var items = cd.items ? Array.prototype.slice.call(cd.items) : [];

    items.forEach(function(it) {
      if (it.kind === 'file') {
        var f = it.getAsFile();
        if (f) lista.push(f);
      }
    });

    if (!lista.length && cd.files && cd.files.length) lista = Array.prototype.slice.call(cd.files);

    return lista.filter(function(f) {
      var t = String(f.type || '').toLowerCase();
      return t.indexOf('image/') === 0 || t === 'application/pdf';
    });
  }

  /** ¿A qué recuadro va lo pegado? */
  function destino() {
    limpiar();

    if (ARMADA && visible(ARMADA) && ARMADA.__avxEstado && document.documentElement.contains(ARMADA)) {
      return ARMADA.__avxEstado;
    }

    var visibles = ESTADOS.filter(function(e) { return visible(e.zona); });

    // Con una ventana (modal) abierta, solo cuentan los recuadros de esa ventana.
    var modales = Array.prototype.slice.call(document.querySelectorAll('.modal.show'));
    var modal = modales[modales.length - 1];
    if (modal) visibles = visibles.filter(function(e) { return modal.contains(e.zona); });

    if (visibles.length === 1) return visibles[0];

    // Si el cursor está en un formulario con un solo recuadro, va ahí.
    var activo = document.activeElement;
    if (activo && visibles.length > 1) {
      var cerca = visibles.filter(function(e) {
        var cont = activo.closest && activo.closest('form, .card, .modal-body, .tab-pane');
        return cont && cont.contains(e.zona);
      });
      if (cerca.length === 1) return cerca[0];
      return { ambiguo: true };
    }

    return visibles.length ? { ambiguo: true } : null;
  }

  function alPegar(e) {
    if (!ESTADOS.length) return;
    var archivos = archivosDelPortapapeles(e);
    if (!archivos.length) return;          // texto: el pegado normal sigue igual

    var d = destino();
    if (!d) return;

    e.preventDefault();

    if (d.ambiguo) {
      aviso('Haga clic en el recuadro donde va la imagen y vuelva a pegar (Ctrl+V).', true);
      return;
    }

    armar(d.zona);
    agregar(d, archivos, 'pegar');
  }

  /* ---------------------------------------------------------
     Elegir con el botón de siempre: en los campos de varias
     imágenes se SUMAN a las que ya hay (pegadas o elegidas).
     --------------------------------------------------------- */

  function alCambiarCaptura(e) {
    if (PROPIO) return;
    var input = e.target;
    if (!input || input.type !== 'file' || !input.getAttribute('data-avx-pegado')) return;

    var estado = ESTADOS.filter(function(x) { return x.input === input; })[0];
    if (!estado) return;

    if (input.multiple && estado.ultimos.length) {
      var nuevos = listaDe(input);
      if (nuevos.length) {
        var max = maximoDe(input);
        var juntos = estado.ultimos.concat(nuevos);
        if (juntos.length > max) {
          aviso('Máximo ' + max + ' imágenes: se tomaron las primeras.', true);
          juntos = juntos.slice(0, max);
        }
        try {
          var dt = new DataTransfer();
          juntos.forEach(function(f) { dt.items.add(f); });
          input.files = dt.files;
        } catch (x) {}
      }
    }

    setTimeout(function() { pintar(estado); }, 0);
  }

  /* La pantalla a veces vacía el campo por su cuenta (al guardar o cancelar). */
  function sincronizar() {
    limpiar();
    ESTADOS.forEach(function(e) {
      if (firma(listaDe(e.input)) !== e.firma) pintar(e);
    });
  }

  /* ---------------------------------------------------------
     Arranque
     --------------------------------------------------------- */

  function iniciar() {
    if (!window.DataTransfer || !document.body) return;
    ponerEstilos();
    revisar(document.body);

    try {
      new MutationObserver(function(cambios) {
        cambios.forEach(function(c) {
          Array.prototype.forEach.call(c.addedNodes || [], function(n) { if (n.nodeType === 1) revisar(n); });
        });
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}

    document.addEventListener('paste', alPegar, true);
    document.addEventListener('change', alCambiarCaptura, true);

    // Soltar fuera del recuadro no abre la imagen en lugar de la aplicación.
    document.addEventListener('dragover', function(e) {
      if (ESTADOS.length && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') > -1) e.preventDefault();
    });
    document.addEventListener('drop', function(e) {
      if (ESTADOS.length && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length &&
          !(e.target.closest && e.target.closest('.avx-pegar, input[type="file"]'))) {
        e.preventDefault();
        aviso('Suelte la imagen sobre el recuadro punteado.', true);
      }
    });

    document.addEventListener('mousedown', function(e) {
      if (ARMADA && !(e.target.closest && e.target.closest('.avx-pegar, .avx-minis'))) {
        // Un clic en otra parte de la misma ventana no desarma: así se puede escribir y luego pegar.
        var modal = ARMADA.closest('.modal');
        if (!modal || !modal.contains(e.target)) armar(null);
      }
    });

    setInterval(sincronizar, 700);
  }

  window.AVX_CARGA_RAPIDA = { version: '1.0', configuracion: CFG, revisar: revisar, comprimir: comprimir };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
