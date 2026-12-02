let datosJuego = null;
const estado = {
  personajeId: "mensajera",
  puntos: 0,
  misionesCompletadas: [],
  escenaActual: null,
  pos: { x: 240, y: 260 },
  teclas: {},
  modoEditor: false,
  poligonoEditor: []
};

const el = {
  hud: document.getElementById("hud"),
  hudPersonaje: document.getElementById("hud-personaje"),
  hudTitulo: document.getElementById("hud-titulo"),
  hudPuntos: document.getElementById("hud-puntos"),
  btnVolverCentral: document.getElementById("btn-volver-central"),
  vistaSeleccion: document.getElementById("vista-seleccion"),
  vistaCentral: document.getElementById("vista-central"),
  vistaEscenario: document.getElementById("vista-escenario"),
  vistaFinal: document.getElementById("vista-final"),
  lienzoCentral: document.getElementById("lienzo-central"),
  lienzoEscenario: document.getElementById("lienzo-escenario"),
  capaEntidades: document.getElementById("capa-entidades"),
  capaDebug: document.getElementById("capa-debug"),
  jugador: document.getElementById("jugador"),
  modal: document.getElementById("modal-overlay"),
  modalTitulo: document.getElementById("modal-titulo"),
  modalCuerpo: document.getElementById("modal-cuerpo"),
  modalOpciones: document.getElementById("modal-opciones"),
  btnCerrarModal: document.getElementById("btn-cerrar-modal")
};

// Persistencia de progreso
function guardarProgreso() {
  localStorage.setItem("guerraReforma_progreso", JSON.stringify({
    puntos: estado.puntos,
    misionesCompletadas: estado.misionesCompletadas
  }));
}

function cargarProgresoGuardado() {
  const guardado = localStorage.getItem("guerraReforma_progreso");
  if (guardado) {
    const datos = JSON.parse(guardado);
    estado.puntos = datos.puntos || 0;
    estado.misionesCompletadas = datos.misionesCompletadas || [];
    el.hudPuntos.textContent = estado.puntos;
  }
}

// 1. Cargar JSON e iniciar selector
fetch("data.json")
  .then(res => res.json())
  .then(data => {
    datosJuego = data;
    cargarProgresoGuardado();
    renderizarSelectorPersonajes();
  });

function renderizarSelectorPersonajes() {
  const grid = document.getElementById("grid-personajes");
  grid.innerHTML = "";
  Object.entries(datosJuego.personajesJugables).forEach(([id, info]) => {
    const card = document.createElement("div");
    card.className = "card-personaje";
    card.innerHTML = `<img src="${info.sprite}" alt="${info.nombre}"><h3>${info.nombre}</h3>`;
    card.onclick = () => {
      estado.personajeId = id;
      el.hudPersonaje.textContent = info.nombre;
      el.hud.classList.remove("oculto");
      abrirMapaCentral();
    };
    grid.appendChild(card);
  });
}

// 2. Mapa Central (Hub estilo Candy Crush)
function abrirMapaCentral() {
  estado.escenaActual = null;
  estado.modoEditor = false;
  el.capaDebug.classList.add("oculto");
  el.btnVolverCentral.classList.add("oculto");

  const totalMisiones = datosJuego.mapaCentral.pines.length;
  if (estado.misionesCompletadas.length >= totalMisiones) {
    mostrarVista("vista-final");
    el.hudTitulo.textContent = "Campaña Completada";
    document.getElementById("texto-puntaje-final").textContent = estado.puntos;
    return;
  }

  mostrarVista("vista-central");
  el.hudTitulo.textContent = "Mapa General de Campaña";
  el.lienzoCentral.style.backgroundImage = `url('${datosJuego.mapaCentral.fondo}')`;
  el.lienzoCentral.innerHTML = "";

  datosJuego.mapaCentral.pines.forEach((pin, idx) => {
    const desbloqueada = idx === 0 || estado.misionesCompletadas.includes(datosJuego.mapaCentral.pines[idx - 1].misionId);
    const completada = estado.misionesCompletadas.includes(pin.misionId);

    const btn = document.createElement("button");
    btn.className = `pin-mapa ${!desbloqueada ? "pin-bloqueado" : ""} ${completada ? "pin-completado" : ""}`;
    btn.style.left = `${(pin.x / datosJuego.configuracion.anchoBase) * 100}%`;
    btn.style.top = `${(pin.y / datosJuego.configuracion.altoBase) * 100}%`;
    btn.textContent = completada ? `✓ ${pin.titulo}` : desbloqueada ? `★ ${pin.titulo}` : `🔒 ${pin.titulo}`;

    if (desbloqueada && datosJuego.escenas[pin.misionId]) {
      btn.onclick = () => cargarEscena(pin.misionId);
    }
    el.lienzoCentral.appendChild(btn);
  });
}

el.btnVolverCentral.onclick = () => abrirMapaCentral();

// 3. Motor Único de Escena
function cargarEscena(escenaId) {
  const escena = datosJuego.escenas[escenaId];
  estado.escenaActual = escena;
  mostrarVista("vista-escenario");
  el.btnVolverCentral.classList.remove("oculto");
  el.hudTitulo.textContent = escena.titulo;
  el.lienzoEscenario.style.backgroundImage = `url('${escena.fondo}')`;
  el.capaEntidades.innerHTML = "";

  // Configurar jugador elegido
  const spriteJugador = datosJuego.personajesJugables[estado.personajeId].sprite;
  el.jugador.style.backgroundImage = `url('${spriteJugador}')`;
  estado.pos = { ...escena.inicio };
  actualizarTransformJugador(0);

  // Dibujar NPCs históricos y grupos platicando
  escena.personajesHistoricos.forEach(npc => {
    const img = document.createElement("img");
    img.src = npc.sprite;
    img.title = npc.nombre;
    img.className = `npc-entidad anim-${npc.animacion || "respirar"}`;
    img.style.left = `${(npc.x / 1280) * 100}%`;
    img.style.top = `${(npc.y / 720) * 100}%`;
    img.style.width = npc.id.startsWith("grupo") ? "115px" : "60px";
    el.capaEntidades.appendChild(img);
  });

  // Dibujar Pines de Diálogo
  escena.dialogos.forEach(dlg => {
    crearPinEscenario(dlg.x, dlg.y, `📜 ${dlg.titulo}`, () => {
      abrirModal(dlg.titulo, dlg.texto, []);
    });
  });

  // Dibujar Pines de Preguntas
  escena.preguntas.forEach(preg => {
    crearPinEscenario(preg.x, preg.y, "❗ Entregar Despacho", () => {
      abrirPregunta(preg, escena);
    });
  });

  // Si la misión ya había sido completada antes, mostrar la carreta de inmediato
  if (estado.misionesCompletadas.includes(escena.id)) {
    mostrarCarretaRegreso(escena);
  }

  dibujarDebugPoligonos();
}

function crearPinEscenario(x, y, etiqueta, accion) {
  const btn = document.createElement("button");
  btn.className = "pin-mapa";
  btn.style.left = `${(x / 1280) * 100}%`;
  btn.style.top = `${(y / 720) * 100}%`;
  btn.textContent = etiqueta;
  btn.onclick = accion;
  el.capaEntidades.appendChild(btn);
}

function abrirPregunta(preg, escena) {
  const botones = preg.opciones.map(op => ({
    texto: op.texto,
    accion: () => {
      if (op.correcta) {
        estado.puntos += preg.puntosAcierto;
        if (!estado.misionesCompletadas.includes(escena.id)) {
          estado.misionesCompletadas.push(escena.id);
        }
        guardarProgreso();
        mostrarCarretaRegreso(escena);
        abrirModal(`¡Correcto! +${preg.puntosAcierto} pts (${preg.insignia})`, preg.feedbackCorrecto, []);
      } else {
        estado.puntos += preg.puntosError;
        guardarProgreso();
        abrirModal(`Incorrecto (${preg.puntosError} pts)`, preg.feedbackIncorrecto, []);
      }
      el.hudPuntos.textContent = estado.puntos;
    }
  }));
  abrirModal("Despacho Oficial", preg.enunciado, botones);
}

function mostrarCarretaRegreso(escena) {
  if (!escena.carretaRegreso || document.getElementById("btn-carreta")) return;
  const carreta = document.createElement("img");
  carreta.id = "btn-carreta";
  carreta.src = escena.carretaRegreso.sprite;
  carreta.title = "Regresar al Mapa Central";
  carreta.className = "carreta-btn";
  carreta.style.left = `${(escena.carretaRegreso.x / 1280) * 100}%`;
  carreta.style.top = `${(escena.carretaRegreso.y / 720) * 100}%`;
  carreta.onclick = abrirMapaCentral;
  el.capaEntidades.appendChild(carreta);
}

// 4. Movimiento con flechas + Colisión por Polígono
window.addEventListener("keydown", e => {
  estado.teclas[e.key] = true;
  if (e.key.toLowerCase() === "m" && estado.escenaActual) {
    estado.modoEditor = !estado.modoEditor;
    el.capaDebug.classList.toggle("oculto", !estado.modoEditor);
    estado.poligonoEditor = [];
    dibujarDebugPoligonos();
  }
});
window.addEventListener("keyup", e => { estado.teclas[e.key] = false; });

function bucleJuego() {
  if (estado.escenaActual && el.modal.classList.contains("oculto")) {
    const vel = datosJuego.configuracion.velocidad;
    let dx = 0, dy = 0, vistaSprite = null;

    if (estado.teclas["ArrowDown"]) { dy += vel; vistaSprite = 0; }
    if (estado.teclas["ArrowUp"]) { dy -= vel; vistaSprite = 1; }
    if (estado.teclas["ArrowLeft"]) { dx -= vel; vistaSprite = 2; }
    if (estado.teclas["ArrowRight"]) { dx += vel; vistaSprite = 3; }

    if (dx !== 0 || dy !== 0) {
      el.jugador.classList.add("caminando");
      const nx = estado.pos.x + dx;
      const ny = estado.pos.y + dy;

      if (esPuntoCaminable(nx, ny, estado.escenaActual.zonaCaminable)) {
        estado.pos.x = nx;
        estado.pos.y = ny;
      }
      actualizarTransformJugador(vistaSprite);
    } else {
      el.jugador.classList.remove("caminando");
    }
  }
  requestAnimationFrame(bucleJuego);
}
requestAnimationFrame(bucleJuego);

function actualizarTransformJugador(indiceVista) {
  const prof = estado.escenaActual.profundidad;
  const t = Math.max(0, Math.min(1, (estado.pos.y - prof.yMin) / (prof.yMax - prof.yMin)));
  const escala = prof.escalaMin + t * (prof.escalaMax - prof.escalaMin);

  el.jugador.style.left = `${(estado.pos.x / 1280) * 100}%`;
  el.jugador.style.top = `${(estado.pos.y / 720) * 100}%`;
  el.jugador.style.transform = `translate(-50%, -100%) scale(${escala.toFixed(3)})`;

  if (indiceVista !== null) {
    el.jugador.style.backgroundPosition = `${indiceVista * 33.333}% 0%`;
  }
}

// Algoritmo Ray-Casting para validar zonaCaminable
function esPuntoCaminable(x, y, poligonos) {
  if (!poligonos || poligonos.length === 0) return true;
  return poligonos.some(poli => {
    let dentro = false;
    for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
      const xi = poli[i].x, yi = poli[i].y;
      const xj = poli[j].x, yj = poli[j].y;
      const intersecta = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (intersecta) dentro = !dentro;
    }
    return dentro;
  });
}

// 5. Trazador Visual de Zona Caminable (Tecla M)
el.capaDebug.addEventListener("click", e => {
  if (!estado.modoEditor) return;
  const rect = el.capaDebug.getBoundingClientRect();
  const x = Math.round(((e.clientX - rect.left) / rect.width) * 1280);
  const y = Math.round(((e.clientY - rect.top) / rect.height) * 720);
  estado.poligonoEditor.push({ x, y });
  dibujarDebugPoligonos();

  const jsonListo = JSON.stringify(estado.poligonoEditor);
  navigator.clipboard?.writeText(jsonListo);
  console.log("Polígono copiado al portapapeles:", jsonListo);
});

function dibujarDebugPoligonos() {
  if (!estado.escenaActual) return;
  const poligonos = [...estado.escenaActual.zonaCaminable];
  if (estado.poligonoEditor.length > 0) poligonos.push(estado.poligonoEditor);

  el.capaDebug.innerHTML = poligonos.map(poli => {
    const pts = poli.map(p => `${p.x},${p.y}`).join(" ");
    return `<polygon points="${pts}" fill="rgba(46, 204, 113, 0.3)" stroke="#2ecc71" stroke-width="3" />`;
  }).join("");
}

// Utilidades de Vista y Modal
function mostrarVista(idVista) {
  ["vista-seleccion", "vista-central", "vista-escenario", "vista-final"].forEach(id => {
    document.getElementById(id).classList.toggle("oculto", id !== idVista);
  });
}

function abrirModal(titulo, cuerpo, botones) {
  el.modalTitulo.textContent = titulo;
  el.modalCuerpo.textContent = cuerpo;
  el.modalOpciones.innerHTML = "";
  el.btnCerrarModal.classList.toggle("oculto", botones.length > 0);

  botones.forEach(b => {
    const btn = document.createElement("button");
    btn.className = "btn-opcion";
    btn.textContent = b.texto;
    btn.onclick = b.accion;
    el.modalOpciones.appendChild(btn);
  });
  el.modal.classList.remove("oculto");
}

el.btnCerrarModal.onclick = () => el.modal.classList.add("oculto");

document.getElementById("btn-reiniciar").onclick = () => {
  localStorage.removeItem("guerraReforma_progreso");
  location.reload();
};