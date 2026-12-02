// English / Spanish strings. t('key', {var}) for UI text; L.* for names of game things.
// Table ORDER MUST MATCH core/src/data.rs (same as data.js).

const LANG_KEY = 'brassbait.lang';
const listeners = new Set();

function detect() {
  try { const s = localStorage.getItem(LANG_KEY); if (s === 'en' || s === 'es') return s; } catch (_) { /* private mode */ }
  return (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
}
export let lang = detect();
export function setLang(l) {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(LANG_KEY, l); } catch (_) { /* ignore */ }
  document.documentElement.lang = l;
  applyStatic();
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => listeners.add(f);

// ---------------------------------------------------------------- UI strings
const S = {
  en: {
    loading: 'Stoking the boilers…', loadingWasm: 'Waking the Rust boiler (WebAssembly)…', loadingWorld: 'Raising islands and polishing brass…',
    boom: 'The boiler exploded: {e}. Is core.wasm built? (see README)',
    hull: 'Hull', hold: '📦 Hold', day: 'Day {d}', calmNight: '🌙 Calm night', fair: '☀️ Fair weather',
    tAstern: 'ASTERN', tStop: 'STOP', tQ: '¼ AHEAD', tH: '½ AHEAD', tTQ: '¾ AHEAD', tFull: 'FULL AHEAD',
    tShortAstern: 'Astern', tShortStop: 'Stop', tShortFull: 'Full',
    titleMap: 'Map (M)', titleSettings: 'Settings', titleFull: 'Fullscreen', titleMenu: 'Menu (Esc)', titleCargo: 'Cargo hold (C)',
    enterPort: 'Enter Port', cast: 'Cast!', pressE: ' — press E', pressEFish: 'Press E to fish', stopToFish: 'Set STOP to fish',
    easeDock: 'Slow down to dock at {c}', sailPier: 'Sail up to the pier to dock at {c}', holdFull: 'Hold full — sell at a port',
    nothingBiting: 'Nothing is biting here right now.', needGear: 'These need better Fishing Gear — visit a Shipyard!',
    holdFullWarn: 'Your hold is full! Sell or dump some cargo.', wallet: '📦 A soggy wallet! +{n} coins',
    salvaged: '📦 Salvaged {n} × {g}!', caught: '{emo} {name} — {t} t. {quip}',
    wxStart: '{emo} {name} rolls in!', gossip: '📰 Dockside gossip: {w} over the {b}.', clears: '🌤️ The skies clear.',
    crunch: '💥 Crunch! Hull −{n}', sank: '🦩 You sank! The Pelican Salvage Co. towed you to {c} (fee {f}). Your fish swam off.',
    melt: '🧊💧 An ice block melted in the heatwave!', newDay: '📅 Day {d}', income: ' — counting houses earned {n} coins',
    nightFalls: '🌙 Night falls: different fish bite, and lanterns matter.', dawn: '☀️ Dawn breaks over the Brass Ocean.',
    edge: '🐉 Here be sea-dragons. Turn back, captain!', missionFail: '📜 Your contract with {npc} expired. Expect a strongly-worded letter.',
    errCoins: 'Not enough coins, captain.', errHold: 'The hold is full!', errStock: 'Out of stock here.', errDock: 'You need to be docked.',
    errSlots: 'You already juggle 3 contracts. Finish one first!', errCargo: 'You don\'t have the cargo for that yet.', errDest: 'Deliver it at {c}.',
    tabMarket: '🏪 Market', tabFish: '🐟 Fishmonger', tabContracts: '📜 Contracts', tabProps: '🏭 Properties', tabYard: '🔧 Shipyard',
    marketNote: 'Goods are cheapest where they\'re made and pay more the farther you haul them.',
    colGood: 'Good', colBuySell: 'Buy / Sell', colStock: 'Stock · Hold', madeHere: 'made here', inDemand: '🔥 in demand', perCrate: '{w} t / crate',
    buy1: 'Buy 1', buy5: 'Buy 5', sell1: 'Sell 1', sellAll: 'Sell all', sold: 'Sold {n} × {g}',
    soldFish: 'Sold {s} for {n} coins', mongerPays: 'The fishmonger pays {n} coins!', catchWorth: 'Catch worth here:', sellAllFish: 'Sell all fish',
    colFish: 'Fish', colValue: 'Value here', colPerTon: 'Per ton', sell: 'Sell', emptyFish: 'Your hold smells suspiciously fresh. Go catch something!',
    farBonus: '<b>Far-catch bonus</b> — fish sell for more the farther from their home waters:',
    warehouse: '🏚️ Warehouse:', empty: 'empty', loadHold: 'Load into hold', loaded: 'Loaded {n} crates',
    propsNote: 'Buy buildings in this port: free repairs, passive income, or factories that fill your warehouse with goods to sell in distant ports.',
    owned: '✓ Owned', buyFor: 'Buy · {n} 🪙', bought: '{b} purchased in {c}!',
    dryFree: 'Dry Dock: free', shipshape: 'Shipshape!', repairFree: 'Repair (free)', repairFor: 'Repair · {n} 🪙', patched: 'Patched up for free!', repaired: 'Repaired for {n} coins',
    now: 'Now', next: 'Next', maxed: '★ Maxed out', upgradeFor: 'Upgrade · {n} 🪙',
    cargoTitle: '📦 Cargo Hold', cargoSub: 'Tons are tons. Whales are very many tons.', crates: '{n} crates', dump1: '🗑 Dump 1', release: '🗑 Release',
    released: 'The {s} swims off, grateful.', cargoEmpty: 'Empty. Echoes nicely though.',
    mapTitle: '🗺️ Chart of the Brass Ocean', mapNote: 'North is up. The south ends in an ice wall; the pelicans refuse to go further.',
    settingsTitle: '⚙️ Engine Room', quality: 'Graphics quality', qualityNote: 'Auto picks based on your device. Applies on reload.',
    qAuto: 'Auto', qLow: 'Low', qMedium: 'Medium', qHigh: 'High', showFps: 'Show FPS', language: 'Language',
    sound: 'Sound', volume: 'Volume', controls: 'Controls',
    controlsTxt: 'W/S or ↑/↓: engine telegraph (steps) · X: stop<br>A/D or ←/→: rudder<br>Drag: orbit camera · Wheel/pinch: zoom<br>E / Space: fish or dock · F: cannon · C: cargo · M: map · Esc: menu<br>Touch: left thumb = rudder, right = camera, telegraph on the right',
    autosave: 'Progress autosaves in this browser.', resetTxt: 'Start a new voyage (erases your save)', resetBtn: 'Reset game', resetConfirm: 'Erase your save and start over?',
    mgBites: 'Something bites…', mgBig: 'Something BIG bites… {n}!', mgCrate: '📦 Hook the crate!', reel: 'REEL!', reelHint: '(Space / tap)',
    // menu
    menuContinue: '⚓ Continue', menuStart: '⚓ Set sail', menuNew: '🆕 New voyage', menuTutorial: '🎓 Tutorial', menuSettings: '⚙️ Settings',
    menuTag: 'A steampunk fishing & trading voyage across the Brass Ocean', menuFoot: 'Rust + WebAssembly + three.js · autosaves in this browser',
    paused: 'Paused',
    // tutorial
    tutTitle: 'Captain\'s training', tutSkip: 'Skip tutorial', tutNext: 'Got it', tutDone: 'Fair winds!', tutStep: 'Step {n}/{m}',
    tut0: 'Welcome aboard! Ships here use an <b>engine telegraph</b>. Press <b>W</b> (or tap <b>½</b> on the brass lever) to go ahead — the boat keeps going by itself.',
    tut1: 'Steer with <b>A / D</b> (or your left thumb). Sail about 60 m.',
    tut2: 'Drag the screen (right thumb on touch) to look around. Mouse wheel or pinch to zoom.',
    tut3: 'Follow the <b>golden arrow</b> to a <b>white ring</b> with a fish. Press <b>X</b> / tap <b>STOP</b>, then <b>E</b> or 🎣 to fish. Tap REEL when the needle is in the green!',
    tut4: 'Fresh fish! Follow the arrow to <b>{c}</b> and sail slowly up to the pier.',
    tut5: 'Press <b>E</b> / ⚓ to enter port, open the <b>🐟 Fishmonger</b> and sell. Tip: far-away ports pay much more!',
    tut6: 'Open the <b>📜 Contracts</b> tab. Locals pay handsomely for deliveries — accept one and the arrow will guide you.',
    tut7: 'You\'re a real captain now! Upgrade the boat at the <b>🔧 Shipyard</b>, buy factories in <b>🏭 Properties</b>, and watch out for weird weather. ☰ opens the menu anytime.',
    // contracts
    renown: 'Renown', contractsNote: 'Locals with errands. Deadlines are real; the rewards are generous.',
    active: 'Your contracts ({n}/3)', noActive: 'No contracts yet. Shake some hands!', offersHere: 'Notice board', noOffers: 'Nobody needs anything today. Come back tomorrow.',
    accept: 'Accept', deliver: 'Deliver', track: 'Track', tracking: '📍 Tracking', abandon: 'Abandon', abandoned: 'Contract torn up. {npc} sighs dramatically.',
    accepted: 'Contract accepted! The golden arrow points to {c}.', paid: '📜 Delivered! {npc} pays {n} coins. Renown +1',
    dueDay: 'due day {d}', daysLeft: '{n} days left', lastDay: 'last day!', reward: 'Reward',
    taskGoods: 'Deliver {q} × {emo} {item} to {c}', taskFish: 'Bring {q} t of {emo} {item} to {c}',
    haveCargo: 'In hold: {n}', fromCity: 'from {c}', mapTarget: 'Target',
    fire: 'Fire!', titleFire: 'Cannon (F)', reloading: 'Reloading…', cannonMiss: '💥 Boom! Nothing in range — the fish are impressed, though.',
    pushedShark: '💥 Direct hit! The shark swims off, sulking.', pushedPirate: '💥 Ka-BOOM! The pirates flee, shaking their tiny fists.',
    sharkBite: '🦈 CHOMP! A shark bit the hull and stole {t} t of fish!', sharkBite0: '🦈 CHOMP! A shark bit the hull!', pirateRaid: '🏴‍☠️ Pirates rammed you and plundered {n} coins!',
    warnShark: '🦈 Shark fin ahead! Press F or 💥 to fire the cannon.', warnPirate: '🏴‍☠️ Pirate steamer giving chase! Press F or 💥 to fire!',
  },
  es: {
    loading: 'Avivando las calderas…', loadingWasm: 'Despertando la caldera de Rust (WebAssembly)…', loadingWorld: 'Levantando islas y puliendo latón…',
    boom: 'La caldera explotó: {e}. ¿Está compilado core.wasm? (ver README)',
    hull: 'Casco', hold: '📦 Bodega', day: 'Día {d}', calmNight: '🌙 Noche tranquila', fair: '☀️ Buen tiempo',
    tAstern: 'ATRÁS', tStop: 'ALTO', tQ: '¼ AVANTE', tH: '½ AVANTE', tTQ: '¾ AVANTE', tFull: 'AVANTE TODA',
    tShortAstern: 'Atrás', tShortStop: 'Alto', tShortFull: 'Toda',
    titleMap: 'Mapa (M)', titleSettings: 'Ajustes', titleFull: 'Pantalla completa', titleMenu: 'Menú (Esc)', titleCargo: 'Bodega (C)',
    enterPort: 'Entrar a puerto', cast: '¡Lanzar!', pressE: ' — pulsa E', pressEFish: 'Pulsa E para pescar', stopToFish: 'Pon ALTO para pescar',
    easeDock: 'Frena para atracar en {c}', sailPier: 'Acércate al muelle para atracar en {c}', holdFull: 'Bodega llena — vende en un puerto',
    nothingBiting: 'Aquí no pica nada ahora mismo.', needGear: 'Necesitas mejores aparejos — ¡visita un astillero!',
    holdFullWarn: '¡Tu bodega está llena! Vende o tira algo de carga.', wallet: '📦 ¡Una cartera empapada! +{n} monedas',
    salvaged: '📦 ¡Rescataste {n} × {g}!', caught: '{emo} {name} — {t} t. {quip}',
    wxStart: '¡Llega {name} {emo}!', gossip: '📰 Rumores del muelle: {w} sobre {b}.', clears: '🌤️ El cielo se despeja.',
    crunch: '💥 ¡Crac! Casco −{n}', sank: '🦩 ¡Te hundiste! La Compañía de Rescate Pelícano te remolcó a {c} (tarifa {f}). Tus peces escaparon.',
    melt: '🧊💧 ¡Un bloque de hielo se derritió con el calor!', newDay: '📅 Día {d}', income: ' — las casas de cuentas ganaron {n} monedas',
    nightFalls: '🌙 Cae la noche: pican otros peces y los faroles importan.', dawn: '☀️ Amanece sobre el Océano de Latón.',
    edge: '🐉 Aquí hay dragones marinos. ¡Media vuelta, capitán!', missionFail: '📜 Tu contrato con {npc} venció. Espera una carta muy enfadada.',
    errCoins: 'No te alcanzan las monedas, capitán.', errHold: '¡La bodega está llena!', errStock: 'Sin existencias aquí.', errDock: 'Tienes que estar atracado.',
    errSlots: 'Ya llevas 3 contratos. ¡Termina uno primero!', errCargo: 'Todavía no tienes esa carga.', errDest: 'Entrégalo en {c}.',
    tabMarket: '🏪 Mercado', tabFish: '🐟 Pescadería', tabContracts: '📜 Contratos', tabProps: '🏭 Propiedades', tabYard: '🔧 Astillero',
    marketNote: 'Los bienes son más baratos donde se fabrican y se pagan mejor cuanto más lejos los lleves.',
    colGood: 'Bien', colBuySell: 'Compra / Venta', colStock: 'Stock · Bodega', madeHere: 'hecho aquí', inDemand: '🔥 muy buscado', perCrate: '{w} t / caja',
    buy1: 'Comprar 1', buy5: 'Comprar 5', sell1: 'Vender 1', sellAll: 'Vender todo', sold: 'Vendiste {n} × {g}',
    soldFish: 'Vendiste {s} por {n} monedas', mongerPays: '¡El pescadero paga {n} monedas!', catchWorth: 'Tu pesca vale aquí:', sellAllFish: 'Vender todo el pescado',
    colFish: 'Pez', colValue: 'Valor aquí', colPerTon: 'Por tonelada', sell: 'Vender', emptyFish: 'Tu bodega huele sospechosamente a limpio. ¡Ve a pescar algo!',
    farBonus: '<b>Bono de lejanía</b> — el pescado vale más cuanto más lejos de sus aguas:',
    warehouse: '🏚️ Almacén:', empty: 'vacío', loadHold: 'Cargar en bodega', loaded: 'Cargaste {n} cajas',
    propsNote: 'Compra edificios en este puerto: reparaciones gratis, ingresos pasivos o fábricas que llenan tu almacén con bienes para vender lejos.',
    owned: '✓ Tuyo', buyFor: 'Comprar · {n} 🪙', bought: '¡{b} comprado en {c}!',
    dryFree: 'Dique seco: gratis', shipshape: '¡Impecable!', repairFree: 'Reparar (gratis)', repairFor: 'Reparar · {n} 🪙', patched: '¡Reparado gratis!', repaired: 'Reparado por {n} monedas',
    now: 'Ahora', next: 'Siguiente', maxed: '★ Al máximo', upgradeFor: 'Mejorar · {n} 🪙',
    cargoTitle: '📦 Bodega', cargoSub: 'Las toneladas son toneladas. Las ballenas son muchísimas toneladas.', crates: '{n} cajas', dump1: '🗑 Tirar 1', release: '🗑 Liberar',
    released: '{s} se aleja nadando, agradecido.', cargoEmpty: 'Vacía. Al menos hace un eco bonito.',
    mapTitle: '🗺️ Carta del Océano de Latón', mapNote: 'El norte está arriba. Al sur hay un muro de hielo; los pelícanos se niegan a seguir.',
    settingsTitle: '⚙️ Sala de máquinas', quality: 'Calidad gráfica', qualityNote: 'Auto elige según tu dispositivo. Se aplica al recargar.',
    qAuto: 'Auto', qLow: 'Baja', qMedium: 'Media', qHigh: 'Alta', showFps: 'Mostrar FPS', language: 'Idioma',
    sound: 'Sonido', volume: 'Volumen', controls: 'Controles',
    controlsTxt: 'W/S o ↑/↓: telégrafo de máquinas (por pasos) · X: alto<br>A/D o ←/→: timón<br>Arrastrar: girar cámara · Rueda/pellizco: zoom<br>E / Espacio: pescar o atracar · F: cañón · C: bodega · M: mapa · Esc: menú<br>Táctil: pulgar izquierdo = timón, derecho = cámara, telégrafo a la derecha',
    autosave: 'El progreso se guarda solo en este navegador.', resetTxt: 'Empezar un viaje nuevo (borra tu partida)', resetBtn: 'Reiniciar', resetConfirm: '¿Borrar tu partida y empezar de cero?',
    mgBites: 'Algo pica…', mgBig: '¡Algo GRANDE pica… {n}!', mgCrate: '📦 ¡Engancha la caja!', reel: '¡TIRA!', reelHint: '(Espacio / toca)',
    menuContinue: '⚓ Continuar', menuStart: '⚓ Zarpar', menuNew: '🆕 Nuevo viaje', menuTutorial: '🎓 Tutorial', menuSettings: '⚙️ Ajustes',
    menuTag: 'Un viaje steampunk de pesca y comercio por el Océano de Latón', menuFoot: 'Rust + WebAssembly + three.js · se guarda solo en este navegador',
    paused: 'En pausa',
    tutTitle: 'Escuela de capitanes', tutSkip: 'Saltar tutorial', tutNext: 'Entendido', tutDone: '¡Buenos vientos!', tutStep: 'Paso {n}/{m}',
    tut0: '¡Bienvenido a bordo! Aquí los barcos usan un <b>telégrafo de máquinas</b>. Pulsa <b>W</b> (o toca <b>½</b> en la palanca de latón) para avanzar — el barco sigue solo.',
    tut1: 'Gira con <b>A / D</b> (o tu pulgar izquierdo). Navega unos 60 m.',
    tut2: 'Arrastra la pantalla (pulgar derecho en táctil) para mirar alrededor. Rueda del ratón o pellizco para el zoom.',
    tut3: 'Sigue la <b>flecha dorada</b> hasta un <b>anillo blanco</b> con un pez. Pulsa <b>X</b> / toca <b>ALTO</b>, luego <b>E</b> o 🎣 para pescar. ¡Toca TIRA cuando la aguja esté en lo verde!',
    tut4: '¡Pescado fresco! Sigue la flecha hasta <b>{c}</b> y acércate despacio al muelle.',
    tut5: 'Pulsa <b>E</b> / ⚓ para entrar a puerto, abre la <b>🐟 Pescadería</b> y vende. Consejo: ¡los puertos lejanos pagan mucho más!',
    tut6: 'Abre la pestaña <b>📜 Contratos</b>. Los lugareños pagan bien por entregas — acepta uno y la flecha te guiará.',
    tut7: '¡Ya eres todo un capitán! Mejora el barco en el <b>🔧 Astillero</b>, compra fábricas en <b>🏭 Propiedades</b> y cuidado con el clima raro. ☰ abre el menú cuando quieras.',
    renown: 'Renombre', contractsNote: 'Lugareños con encargos. Los plazos son reales; las recompensas, generosas.',
    active: 'Tus contratos ({n}/3)', noActive: 'Aún no tienes contratos. ¡Estrecha algunas manos!', offersHere: 'Tablón de anuncios', noOffers: 'Hoy nadie necesita nada. Vuelve mañana.',
    accept: 'Aceptar', deliver: 'Entregar', track: 'Seguir', tracking: '📍 Siguiendo', abandon: 'Abandonar', abandoned: 'Contrato roto. {npc} suspira dramáticamente.',
    accepted: '¡Contrato aceptado! La flecha dorada apunta a {c}.', paid: '📜 ¡Entregado! {npc} paga {n} monedas. Renombre +1',
    dueDay: 'vence el día {d}', daysLeft: 'quedan {n} días', lastDay: '¡último día!', reward: 'Recompensa',
    taskGoods: 'Entrega {q} × {emo} {item} en {c}', taskFish: 'Lleva {q} t de {emo} {item} a {c}',
    haveCargo: 'En bodega: {n}', fromCity: 'de {c}', mapTarget: 'Destino',
    fire: '¡Fuego!', titleFire: 'Cañón (F)', reloading: 'Recargando…', cannonMiss: '💥 ¡Bum! Nada al alcance — aunque los peces quedaron impresionados.',
    pushedShark: '💥 ¡Impacto directo! El tiburón se aleja enfurruñado.', pushedPirate: '💥 ¡Ka-BUM! Los piratas huyen agitando sus puñitos.',
    sharkBite: '🦈 ¡ÑAM! Un tiburón mordió el casco y se llevó {t} t de pescado.', sharkBite0: '🦈 ¡ÑAM! Un tiburón mordió el casco.', pirateRaid: '🏴‍☠️ ¡Los piratas te embistieron y saquearon {n} monedas!',
    warnShark: '🦈 ¡Aleta de tiburón a la vista! Pulsa F o 💥 para disparar el cañón.', warnPirate: '🏴‍☠️ ¡Un vapor pirata te persigue! ¡Pulsa F o 💥 para disparar!',
  },
};

export function t(key, vars) {
  let s = S[lang][key] ?? S.en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}

// ---------------------------------------------------------------- names of game things
const N = {
  en: {
    biomes: ['Polar Pumpfields', 'Cabbage Tundra', 'Coral Coast', 'Saffron Desert', 'Spice Jungle', 'Mangrove Mire', 'The Open Brine'],
    blurbs: [
      'Coral-stone alleys, brass domes and a clockwork parrot on every balcony.',
      'Teak workshops where the furniture is carved by steam-powered chisels.',
      'Wind-towers, coffee houses and oil derricks that hum lullabies.',
      'Mangrove mills spinning cotton so fast the tigers wear scarves.',
      'Every chimney smells of cardamom. The ducks are made of rubber. Mostly.',
      'Coal, cabbage and canned soup at the bottom of the world.',
      'A brass observatory on the ice, staffed by very serious penguins.',
    ],
    goods: ['Spices', 'Textiles', 'Teak Furniture', 'Coffee', 'Tea', 'Coal', 'Ice Blocks', 'Clockwork Parrots', 'Canned Food', 'Rubber Ducks', 'Dates', 'Steam Oil'],
    species: ['Grumpy Cod', 'Sleepy Sardines', 'Disco Mackerel', 'Sandy Flounder', 'Piranha Pal', 'Mud Catfish', 'Ice Pike', 'Pufferfish', 'Golden Tuna', 'Old Boot', 'Bog Eel', 'Snow Crab', 'Narwhal', 'Whale', 'Giant Squid', 'Confused Frog'],
    quips: [
      'It looks personally offended.', 'They didn\'t even wake up.', 'Still dancing in the bucket.', 'Both eyes are judging you.',
      'Friendly! Do not test that.', 'Whiskers like a retired admiral.', 'Cold-blooded. Literally.', 'Puffed up with pride.',
      'Shiny! Worth a fortune somewhere far away.', 'Size 11. No foot, thankfully.', 'Slippery, sparky and slightly smug.', 'Pinched you twice. Worth it.',
      'The unicorn of the sea is now in your hold. Somehow.', 'You caught a WHALE. It\'s… it\'s in the boat now.', 'Eight arms, two tentacles, zero chill.', 'It fell from the sky and is still processing.',
    ],
    weather: ['Clear skies', 'Monsoon Rain', 'Cyclone', 'Snowfall', 'Blizzard', 'Aurora Madness', 'Gear Hail', 'Sandstorm', 'Heatwave', 'Duck Downpour', 'Frog Rain', 'Factory Smog', 'Great Tea Spill'],
    wnotes: { 5: 'Compasses spin, narwhals party.', 6: 'An airship factory sneezed.', 8: 'Ice Blocks are melting!', 9: 'The duck factory exploded again.', 10: 'Confused frogs in every net.', 12: 'A clipper spilled its tea. Currents are fast!' },
    upg: ['Boiler & Paddles', 'Cargo Hold', 'Hull Plating', 'Lanterns', 'Fishing Gear'],
    upgStat: ['Top speed', 'Capacity', 'Hull', 'Night sight', 'Gear'],
    upgLv: [
      ['Wheezy kettle', 'Twin boilers', 'Copper turbine', 'Triple-expansion', 'Experimental aether drive'],
      ['Two crates & a dream', 'Extra crates', 'Reinforced hold', 'Shipping container', 'Twin containers'],
      ['Weathered teak', 'Iron plates', 'Riveted steel', 'Copper sheathing', 'Gilded brass (and a duck)'],
      ['Candle in a jar', 'Gas lamps', 'Brass searchlight', 'Arc lamp array', 'Tesla beacon'],
      ['Bent rod', 'Crab pots & eel traps (eels, crabs)', 'Harpoon cannon (narwhals)', 'Steam crane (whales, squid)', 'Clockwork reel (easier catches)'],
    ],
    bld: ['Dry Dock', 'Counting House', 'Textile Mill', 'Furniture Workshop', 'Cannery', 'Clockwork Foundry'],
    bldDesc: [
      'Free hull repairs at this port, forever.', 'Passive income: +160 coins per day.', 'Weaves 5 crates of Textiles per day into your warehouse.',
      'Carves 3 crates of Teak Furniture per day.', 'Packs 6 crates of Canned Food per day.', 'Winds up 2.5 crates of Clockwork Parrots per day.',
    ],
    misses: [
      'It got away and took your dignity with it.', 'The fish winked at you. Then left.', 'You reeled in… a strong sense of regret.',
      'Close! The fish files a complaint.', 'Snap! That one\'s telling all its friends.',
    ],
    salvage: 'Floating salvage',
    npcTitles: ['Harbourmaster', 'Merchant', 'Chef', 'Inventor'],
    // contract dialogue: {item} {q} {c} {d}
    sayGoodsHere: [
      'I need {q} crates of {item}. Don\'t ask why. Especially don\'t ask my wife.',
      'My {item} supply ran out and I am NOT handling it well. Bring {q} crates?',
      'The Guild Gala is on day {d}. Without {q} crates of {item} I\'m finished!',
      'A fortune teller said {item} would change my life. Bring {q} crates, quick.',
    ],
    sayGoodsAway: [
      'My cousin in {c} keeps writing about {item}. Take {q} crates to shut him up.',
      'Deliver {q} crates of {item} to {c}. Discreetly. Wear a hat.',
      'There\'s a bet in {c}: nobody can deliver {q} crates of {item} by day {d}. Prove them wrong!',
      'The mayor of {c} ordered {item}. I forgot. Please fix my life: {q} crates.',
    ],
    sayFish: [
      'Tonight\'s special is {item} and I have none. {q} t, please. Fresh-ish.',
      'My cat stopped speaking to me. Only {q} t of {item} will fix this.',
      'For science! I need {q} t of {item}. Alive, dead, I am not picky.',
      'The Admiral\'s banquet demands {q} t of {item}. The Admiral does not like waiting.',
    ],
  },
  es: {
    biomes: ['Bombeos Polares', 'Tundra de Repollos', 'Costa de Coral', 'Desierto de Azafrán', 'Selva de Especias', 'Ciénaga de Manglares', 'Salmuera Abierta'],
    blurbs: [
      'Callejones de piedra coralina, cúpulas de latón y un loro de cuerda en cada balcón.',
      'Talleres de teca donde los muebles se tallan con cinceles a vapor.',
      'Torres de viento, cafeterías y torres petroleras que tararean nanas.',
      'Molinos en el manglar que hilan algodón tan rápido que los tigres usan bufanda.',
      'Cada chimenea huele a cardamomo. Los patos son de goma. Casi todos.',
      'Carbón, repollos y sopa enlatada en el fondo del mundo.',
      'Un observatorio de latón sobre el hielo, atendido por pingüinos muy serios.',
    ],
    goods: ['Especias', 'Textiles', 'Muebles de teca', 'Café', 'Té', 'Carbón', 'Bloques de hielo', 'Loros de cuerda', 'Conservas', 'Patos de goma', 'Dátiles', 'Aceite de vapor'],
    species: ['Bacalao Gruñón', 'Sardinas Dormilonas', 'Caballa Disco', 'Lenguado Arenoso', 'Piraña Amigable', 'Bagre de Barro', 'Lucio de Hielo', 'Pez Globo', 'Atún Dorado', 'Bota Vieja', 'Anguila de Pantano', 'Cangrejo de Nieve', 'Narval', 'Ballena', 'Calamar Gigante', 'Rana Confundida'],
    quips: [
      'Parece ofendido personalmente.', 'Ni se despertaron.', 'Sigue bailando en el cubo.', 'Ambos ojos te juzgan.',
      '¡Amigable! No lo pongas a prueba.', 'Bigotes de almirante jubilado.', 'De sangre fría. Literalmente.', 'Inflado de orgullo.',
      '¡Brilla! Vale una fortuna en algún lugar lejano.', 'Talla 44. Sin pie, por suerte.', 'Resbaladiza, chispeante y algo presumida.', 'Te pellizcó dos veces. Valió la pena.',
      'El unicornio del mar ya está en tu bodega. De algún modo.', 'Pescaste una BALLENA. Está… está en el barco.', 'Ocho brazos, dos tentáculos, cero calma.', 'Cayó del cielo y sigue procesándolo.',
    ],
    weather: ['Cielo despejado', 'Lluvia monzónica', 'Ciclón', 'Nevada', 'Ventisca', 'Locura Boreal', 'Granizo de Engranajes', 'Tormenta de arena', 'Ola de calor', 'Diluvio de Patos', 'Lluvia de Ranas', 'Smog Fabril', 'Gran Derrame de Té'],
    wnotes: { 5: 'Las brújulas giran, los narvales festejan.', 6: 'Estornudó una fábrica de dirigibles.', 8: '¡Los bloques de hielo se derriten!', 9: 'La fábrica de patos explotó otra vez.', 10: 'Ranas confundidas en cada red.', 12: 'Un clíper derramó su té. ¡Las corrientes van rápido!' },
    upg: ['Caldera y Palas', 'Bodega', 'Blindaje del casco', 'Faroles', 'Aparejos de pesca'],
    upgStat: ['Velocidad máx.', 'Capacidad', 'Casco', 'Visión nocturna', 'Aparejos'],
    upgLv: [
      ['Tetera asmática', 'Calderas gemelas', 'Turbina de cobre', 'Triple expansión', 'Motor de éter experimental'],
      ['Dos cajas y un sueño', 'Cajas extra', 'Bodega reforzada', 'Contenedor', 'Contenedores gemelos'],
      ['Teca curtida', 'Placas de hierro', 'Acero remachado', 'Forro de cobre', 'Latón dorado (y un pato)'],
      ['Vela en un frasco', 'Lámparas de gas', 'Reflector de latón', 'Batería de arcos voltaicos', 'Faro Tesla'],
      ['Caña torcida', 'Nasas y trampas (anguilas, cangrejos)', 'Cañón arpón (narvales)', 'Grúa de vapor (ballenas, calamares)', 'Carrete de cuerda (capturas más fáciles)'],
    ],
    bld: ['Dique seco', 'Casa de cuentas', 'Hilandería', 'Taller de muebles', 'Conservera', 'Fundición de cuerda'],
    bldDesc: [
      'Reparaciones gratis del casco en este puerto, para siempre.', 'Ingreso pasivo: +160 monedas al día.', 'Teje 5 cajas de Textiles al día en tu almacén.',
      'Talla 3 cajas de Muebles de teca al día.', 'Envasa 6 cajas de Conservas al día.', 'Da cuerda a 2,5 cajas de Loros de cuerda al día.',
    ],
    misses: [
      'Se escapó y se llevó tu dignidad.', 'El pez te guiñó un ojo. Y se fue.', 'Recogiste… una profunda sensación de arrepentimiento.',
      '¡Casi! El pez presenta una queja.', '¡Zas! Ese se lo va a contar a todos sus amigos.',
    ],
    salvage: 'Restos flotantes',
    npcTitles: ['Capitán de puerto', 'Mercader', 'Cocinero', 'Inventora'],
    sayGoodsHere: [
      'Necesito {q} cajas de {item}. No preguntes por qué. Y menos a mi esposa.',
      'Se me acabó el {item} y NO lo estoy llevando bien. ¿Me traes {q} cajas?',
      'La Gala del Gremio es el día {d}. ¡Sin {q} cajas de {item} estoy acabado!',
      'Una adivina dijo que {item} cambiaría mi vida. Trae {q} cajas, rápido.',
    ],
    sayGoodsAway: [
      'Mi primo de {c} no para de escribir sobre {item}. Llévale {q} cajas para que se calle.',
      'Entrega {q} cajas de {item} en {c}. Con discreción. Ponte un sombrero.',
      'En {c} apostaron a que nadie entrega {q} cajas de {item} antes del día {d}. ¡Demuéstrales que no!',
      'El alcalde de {c} pidió {item}. Se me olvidó. Arregla mi vida: {q} cajas.',
    ],
    sayFish: [
      'El plato del día es {item} y no tengo nada. {q} t, por favor. Más o menos fresco.',
      'Mi gato dejó de hablarme. Solo {q} t de {item} lo arreglarán.',
      '¡Por la ciencia! Necesito {q} t de {item}. Vivo o muerto, no soy exigente.',
      'El banquete del Almirante exige {q} t de {item}. Al Almirante no le gusta esperar.',
    ],
  },
};
// NPCs: 4 per port (index = city*4 + npc). Names are names; titles come from npcTitles.
export const NPCS = [
  ['Auntie Zuri', '👵'], ['Sinbad Sprocket', '🧔'], ['Chef Mahari', '👨‍🍳'], ['Dr. Kito Cogsworth', '👩‍🔬'],
  ['Harbourmaster Juma', '🧑‍✈️'], ['Baraka Teakwood', '👳'], ['Mama Neema', '👩‍🍳'], ['Professor Tinkerbaobab', '🧑‍🔬'],
  ['Sheikha Dunebrass', '🧕'], ['Old Rashid', '👴'], ['Chef Saffronio', '🧑‍🍳'], ['Miss Zahra Valves', '👩‍🔧'],
  ['Captain Mangrovia', '🧑‍✈️'], ['Babu Spindle', '🧔‍♂️'], ['Didi Curry', '👩‍🍳'], ['Engineer Tiger-Tim', '🐯'],
  ['Admiral Peppercorn', '🎖️'], ['Madame Cardamom', '💃'], ['Chef Duckworth', '🦆'], ['Lady Rubberby', '👩‍🔬'],
  ['Skipper Cabbagehead', '🥬'], ['Coal-Baron Grimsby', '🎩'], ['Soup Sister Olga', '🍲'], ['Dr. Frostbolt', '🧑‍🔬'],
  ['Commodore Waddles', '🐧'], ['Pip the Penguin', '🐧'], ['Chef Pingu-Pierre', '🐧'], ['Professor Aurora', '🧝'],
];

const cur = () => N[lang];
export const L = {
  biome: (i) => cur().biomes[i],
  blurb: (i) => cur().blurbs[i],
  good: (i) => cur().goods[i],
  species: (i) => (i === 16 ? cur().salvage : cur().species[i]),
  quip: (i) => cur().quips[i],
  weather: (i) => cur().weather[i],
  wnote: (i) => cur().wnotes[i] || '',
  upg: (i) => cur().upg[i],
  upgStat: (i) => cur().upgStat[i],
  upgLv: (i, l) => cur().upgLv[i][l],
  bld: (i) => cur().bld[i],
  bldDesc: (i) => cur().bldDesc[i],
  miss: () => { const m = cur().misses; return m[(Math.random() * m.length) | 0]; },
  npc: (city, k) => NPCS[city * 4 + k][0],
  npcEmo: (city, k) => NPCS[city * 4 + k][1],
  npcTitle: (k) => cur().npcTitles[k],
  /** stable funny request line for a contract */
  say(m, cityName, goodsOrFishName) {
    const pool = m.kind === 1 ? cur().sayFish : m.dest === m.origin ? cur().sayGoodsHere : cur().sayGoodsAway;
    const pick = pool[(m.origin * 7 + m.npc * 3 + m.item) % pool.length];
    return pick.replace('{item}', goodsOrFishName).replace('{q}', m.kind === 1 ? m.qty.toFixed(1) : m.qty).replace('{c}', cityName).replace('{d}', m.deadline);
  },
};

/** translate static HTML: data-i18n="key" (textContent), data-i18n-title="key" */
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}
document.documentElement.lang = lang;
