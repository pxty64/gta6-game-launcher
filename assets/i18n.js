/* ==========================================================================
   SILEXIA STUDIO — Shared ES / EN Language Controller
   ========================================================================== */
(function () {
  const I18N = {
    es: {
      // Nav & Footer
      'nav.home': 'Inicio',
      'nav.gpu': 'GTX 1650+',
      'nav.howto': 'Cómo jugar',
      'nav.updates': 'Update Logs',
      'nav.verify': 'Verificar (No Virus)',
      'nav.download': 'Descargar',
      'footer.gofile': 'Descarga GoFile',
      'footer.note': 'No aloja archivos con derechos de autor del juego. Solo Launcher + Runtime.',

      // Index Hero
      'hero.badge': 'Release v1.3.1 Ultra · Optimizado desde GTX 1650 (4 GB VRAM)',
      'hero.title': 'SILEXIA <span class="text-brand">LAUNCHER</span>',
      'hero.lead': 'El lanzador todo-en-uno de <strong>Silexia Studio</strong> con motor <code>pxty64fix</code> v1.3.1 Ultra integrado, DirectX 12 Agility SDK y AMD FidelityFX FSR. Descarga un solo <code>.exe</code> portable, elige tu perfil y juega en ventana o pantalla completa sin tocar configuraciones técnicas.',
      'hero.cta.dl': 'Descargar Launcher (.exe)',
      'hero.cta.updates': 'Update Logs',
      'hero.cta.verify': 'Verificar No Virus',
      'hero.meta.os': 'Windows 10 / 11 (x64)',
      'hero.meta.size': '124.9 MB · Mirror oficial GoFile',
      'hero.meta.port': 'Sin instalación · Portable',

      // Stats
      'stat.1.lbl': '4 GB VRAM Compatible',
      'stat.2.lbl': 'Motor + SDKs Incluidos',
      'stat.3.val': 'PERFILES',
      'stat.3.lbl': 'Saves por Usuario',
      'stat.4.lbl': 'Integridad Verificable',

      // GPU section
      'gpu.eyebrow': 'Optimización Real · DX12 Wave32',
      'gpu.title': 'Gráficas <span class="text-brand">+GTX 1650</span> sin problema',
      'gpu.sub': 'Probado y ajustado directamente sobre hardware real de 4 GB VRAM. El motor gestiona el presupuesto de texturas, elimina los bloques negros de Ray Tracing en tarjetas sin BVH y aplica FSR inteligente automáticamente.',
      'gpu.c1.tier': 'Gama Entrada · 4 GB VRAM',
      'gpu.c1.pill': 'Verificado',
      'gpu.c1.desc': 'Perfil balanceado activado de fábrica para jugar estable sin tirones ni desbordamientos de VRAM.',
      'gpu.c1.s1': '1080p con AMD FSR 2/3 Balanceado',
      'gpu.c1.s2': 'Mip-skip adaptativo HD + 1550 MB seguros de VRAM',
      'gpu.c1.s3': 'GI Screen-Space SH + 0 piel negra ni zonas oscuras',
      'gpu.c1.s4': '16 GB RAM recomendados + SSD NVMe',

      'gpu.c2.tier': 'Gama Media · 6–12 GB VRAM',
      'gpu.c2.pill': 'Fluido',
      'gpu.c2.desc': 'Experiencia nítida en 1080p y 1440p con carga veloz de shaders y streaming continuo del mundo abierto.',
      'gpu.c2.s1': '1080p – 1440p FSR Calidad',
      'gpu.c2.s2': 'Pre-compilación de shaders desde el Launcher',
      'gpu.c2.s3': 'Cámara suave con ratón (<code>F2</code> captura / <code>ESC</code> suelta)',
      'gpu.c2.s4': 'Fullscreen sin bordes en un clic',

      'gpu.c3.tier': 'Gama Alta · 12–24 GB VRAM',
      'gpu.c3.pill': 'Ultra',
      'gpu.c3.desc': 'Máxima nitidez en 1440p y 4K aprovechando todo el ancho de banda NVMe y la cola de copia optimizada.',
      'gpu.c3.s1': 'Resolución nativa 1440p / 4K',
      'gpu.c3.s2': 'Streaming sin congelaciones al explorar',
      'gpu.c3.s3': 'HUD compacto opcional en Modo Dev (<code>F3</code>)',
      'gpu.c3.s4': 'Perfiles independientes para cada jugador',

      // Steps
      'steps.eyebrow': 'Directo al grano',
      'steps.title': 'Empieza en <span class="text-brand">3 pasos</span>',
      'steps.sub': 'Sin configuraciones manuales, sin consola de logs visible para el jugador normal.',
      'steps.s1.t': 'Descarga el Launcher',
      'steps.s1.p': 'Baja <code>Silexia-Launcher-Portable.exe</code> desde el enlace oficial de GoFile. Al abrirlo por primera vez, espera ~10 segundos mientras descomprime el motor interno automáticamente.',
      'steps.s2.t': 'Indica tu carpeta local',
      'steps.s2.p': 'Selecciona tu carpeta local con los archivos del juego (Xbox Series S/X) y escribe tu nombre de perfil para aislar tus partidas guardadas.',
      'steps.s3.t': 'Elige Fullscreen y Juega',
      'steps.s3.p': 'Escoge modo <strong>Ventana</strong> o <strong>Pantalla Completa</strong> y pulsa <strong>PLAY</strong>. El Launcher arranca en Modo Jugador limpio, sin ventanas ni textos de depuración.',

      // Features
      'feat.eyebrow': 'Arquitectura Silexia',
      'feat.title': 'Construido para <span class="text-brand">jugadores</span>',
      'feat.f1.t': 'Motor pxty64fix Empaquetado',
      'feat.f1.p': 'Incluye <code>pxty64fix.exe</code> v1.3.1 Ultra (ThinLTO), DirectX 12 Agility SDK y AMD FidelityFX SDK dentro de un único ejecutable portable de 124.9 MB.',
      'feat.f2.t': 'Perfiles y Saves Independientes',
      'feat.f2.p': 'Cada usuario mantiene sus partidas aisladas en <code>%LOCALAPPDATA%\\SilexiaStudio\\Granthegatas\\profiles\\</code> con acceso rápido a la carpeta de saves.',
      'feat.f3.t': 'Modo Jugador vs Modo Dev',
      'feat.f3.p': 'Por defecto inicia limpio sin logs ni overlay técnico. El panel Dev (telemetría, consola y ajustes avanzados) está protegido con contraseña.',
      'feat.f4.t': 'Cámara con Ratón &amp; Fix de Artefactos',
      'feat.f4.p': 'Control de cámara fluido con ratón (<code>F2</code> alterna captura), sombras Wave32 corregidas y eliminación total de bloques negros en personajes y barandillas.',

      // Trust banner
      'trust.title': 'Transparencia total · Verificación Anti-Virus',
      'trust.desc': 'Comprueba tú mismo que <code>Silexia-Launcher-Portable.exe</code> es 100% seguro: valida el hash SHA-256 sin subir ningún archivo a servidores externos o consulta directamente el informe en VirusTotal.',
      'trust.btn1': 'Abrir Verificador SHA-256',
      'trust.btn2': 'Ver Update Logs',

      // Modal
      'modal.badge': 'Release Oficial · v1.3.1 Ultra',
      'modal.title': 'Update Logs &amp; Descarga',
      'modal.h1': 'Novedades de v1.3.1 Ultra (pxty64fix + Launcher)',
      'modal.u1': '<strong>Fix definitivo pantalla negra 3D en Xbox Series S (NVIDIA Wave32):</strong> activa automáticamente AMD FidelityFX PC nativo (<strong>FSR 3.1.6</strong> en GTX/RTX y <strong>FSR 4.1.2</strong> en RDNA4) + fallback automático a TAAU Wave32, eliminando los 3 compute shaders caídos de consola.',
      'modal.u2': '<strong>Fix anti-crash (<code>0x887A0001</code> + <code>COMPILER_GUARD</code>):</strong> vistas <code>from_base</code> seguras, protección de copias <code>CopyResource/CopyTextureRegion</code>, atlas de piel nativo y recuperación frente a crashes del driver.',
      'modal.u3': '<strong>4 GB VRAM Ultra + <code>VICTORY_OUTPUT</code> + <code>RESIDENCY</code> + Preludio <code>ALIASING</code>:</strong> 720p nativo, control de 16 GB RAM, interiores iluminados al instante (<code>AMBIENT_SETTLE</code>), logs automáticos <code>pxty64fix_last.log</code> y compilación ThinLTO.',
      'modal.u4': '<strong>Modo Jugador limpio + Fullscreen + Ratón (<code>F2</code>) + HUD (<code>F3</code>):</strong> perfiles con saves independientes, detección automática de <code>VICTORY_FIDELITYFX_DIR</code> y PS5 bloqueado temporalmente.',
      'modal.h2': 'Qué necesitas para jugar',
      'modal.r1': 'Windows 10 / 11 (64-bit), GPU DirectX 12 (GTX 1650 4 GB o superior) y 16 GB de RAM.',
      'modal.r2': 'Tu propia carpeta local con los archivos del juego (no incluidos en el Launcher).',
      'modal.r3': 'Abrir <code>Silexia-Launcher-Portable.exe</code>, elegir tu carpeta y pulsar <strong>PLAY</strong>.',
      'modal.tip': '<strong>Nota al abrir el .exe:</strong> al ser un ejecutable portable comprimido de 124.9 MB, la primera vez tarda ~10 segundos en descomprimirse antes de mostrar la ventana. Si aparece Windows SmartScreen, pulsa <em>Más información &rarr; Ejecutar de todas formas</em> (puedes verificar el SHA-256 en <a href="verify.html" style="text-decoration:underline;color:#fff">verify.html</a>).',
      'modal.dl': 'Descargar en GoFile (124.9 MB)',
      'modal.all': 'Historial completo &rarr;',
      'modal.sha': 'Verificar SHA-256',

      // Updates page
      'upd.eyebrow': 'Registro oficial · silexia.studio',
      'upd.title': 'Update <span class="text-brand">Logs</span>',
      'upd.sub': 'Historial completo de mejoras del motor <code>pxty64fix</code> y del Launcher portable de Silexia Studio.',
      'upd.bar.sub': '124.9 MB · Todo-en-uno · Mirror oficial GoFile · SHA-256 verificable',
      'upd.bar.dl': 'Descargar en GoFile',
      'upd.bar.ver': 'Verificar No Virus',
      'upd.tag.cur': 'Actual',
      'upd.tag.core': 'Motor',
      'upd.tag.road': 'Roadmap',
      'upd.v131.1': '<strong>Fix definitivo pantalla negra 3D en Xbox Series S sobre NVIDIA Wave32 (GTX 1650+):</strong> el motor ahora auto-detecta <code>amd_fidelityfx_upscaler_dx12.dll</code> junto al binario o vía <code>VICTORY_FIDELITYFX_DIR</code> y reemplaza el upscaler FSR de consola (cuyos 3 compute shaders Wave64 fallaban en NVIDIA) por <strong>AMD FidelityFX PC nativo (FSR 3.1.6 / 4.1.2)</strong> verificado en hardware real.',
      'upd.v131.2': '<strong>Fallback automático Wave32 a TAAU (<code>PICKER=6</code>):</strong> si el usuario arranca Xbox Series S en una GPU Wave32 sin la DLL de PC presente, el cargador conmuta automáticamente al TAAU interno Wave32-safe en lugar de dejar el mundo 3D en negro.',
      'upd.v131.3': '<strong>Telemetría automática <code>pxty64fix_last.log</code> + Launcher sincronizado:</strong> el runtime escribe siempre el log de diagnóstico en el directorio de datos, y el Launcher inyecta automáticamente <code>VICTORY_FIDELITYFX_DIR</code> en el entorno de ejecución.',
      'upd.v130.1': '<strong>Fix definitivo de crash <code>0x887A0001</code> y protección total D3D12:</strong> clamp de vistas <code>from_base</code> (incluyendo <code>TEXTURE2DARRAY</code>), actualización automática <code>force_full_mips</code> del atlas de piel antes de <code>CopyTextureRegion</code>, guardas de límites en copias y <code>VICTORY_COMPILER_GUARD=1</code> contra crashes de <code>nvwgf2umx.dll</code>.',
      'upd.v130.2': '<strong>Resolución nativa <code>VICTORY_OUTPUT</code> + <code>VICTORY_RESIDENCY=1</code>:</strong> aplica la resolución real al backbuffer de GTA VI (recortando a la mitad la VRAM de Render Targets en 4 GB) y controla el uso de memoria en PCs de 16 GB RAM.',
      'upd.v130.3': '<strong>Subida de texturas en preludio + barrera <code>ALIASING</code>:</strong> corrige el orden de frames y parpadeos de texturas en bloque, más <code>release_tables()</code> y pool <code>SPARE_BATCH</code> para evitar fugas de VRAM.',
      'upd.v130.4': '<strong>Iluminación interior por reloj real (<code>VICTORY_AMBIENT_SETTLE=250,3</code>) + ThinLTO:</strong> al entrar en casas/interiores la luz se ajusta en milisegundos sin quedarse negra; compilado con <code>lto = "thin"</code> y HUD nativo oscuro (<code>F3</code> en Modo Dev).',
      'upd.v120.1': '<strong>Arquitectura Turbo Max (5×–10× FPS):</strong> nuevo pipeline multihilo con listas delgadas (<code>VICTORY_THIN=1</code>), relay etapa 2 en cola de copia, <code>CARD_STEPS=2</code>, <code>INDIRECT_BATCH=2</code> y precarga anticipada (<code>UPLOAD_AHEAD=1</code>).',
      'upd.v120.2': '<strong>Adiós piel negra y zonas oscuras en texturas altas:</strong> bakes síncronos de piel y decoración de personajes, reparación del prefiltro <code>CS_AlphTransmissionPrefilterMip</code> y suelo seguro de VRAM para que el 100% de las texturas carguen incluso en 4 GB.',
      'upd.v120.3': '<strong>Iluminación GI Screen-Space Radiance SH:</strong> reemplaza la luz plana en interiores por armónicos esféricos direccionales en tiempo real con eliminación de neblina interior (<code>VICTORY_AMBIENT_AIR=1.5</code>) y piso suave anti-negro.',
      'upd.v120.4': '<strong>Mip-Skip Adaptativo HD + Pool Dinámico 4 GB VRAM / 16 GB RAM:</strong> mantiene rostros, piel y UI en resolución nativa mientras comprime/escala dinámicamente texturas 2K–4K bajo presión de memoria y recupera render targets inactivos.',
      'upd.v120.5': '<strong>Parche comprimido NVMe de 7 chunks + Caché Delta:</strong> streaming comprimido por zonas con <code>zlib-rs</code> y overlay en caliente NVMe integrado en el único ejecutable portable de <code>124.7 MB</code>.',
      'upd.v110.1': '<strong>Launcher Todo-en-Uno portable:</strong> empaqueta la interfaz, <code>pxty64fix.exe</code>, DirectX 12 Agility SDK y AMD FidelityFX SDK en un único archivo ejecutable.',
      'upd.v110.2': '<strong>Modo Jugador vs Modo Dev:</strong> arranca limpio sin logs ni consolas técnicas por defecto. El panel Dev queda protegido mediante contraseña verificada por SHA-256.',
      'upd.v110.3': '<strong>Selector de Pantalla Completa / Ventana:</strong> alterna entre ventana y pantalla completa sin bordes (<code>VICTORY_FULLSCREEN=1</code>) directamente desde el Launcher.',
      'upd.v110.4': '<strong>Perfiles y Saves independientes por usuario:</strong> cada jugador guarda sus partidas de forma separada en <code>%LOCALAPPDATA%\\SilexiaStudio\\Granthegatas\\profiles\\&lt;usuario&gt;</code>.',
      'upd.v110.5': '<strong>Fix definitivo de bloques negros y piel oscura:</strong> corrige los artefactos 16×16 de Ray Tracing en GPUs sin BVH activo (GTX 1650 y similares) sin borrar tu caché de shaders.',
      'upd.v110.6': '<strong>Cámara con ratón (<code>F2</code>):</strong> soporte fluido de cámara con ratón; <code>F2</code> captura el cursor y <code>ESC</code> lo libera al instante.',
      'upd.v110.7': '<strong>Optimización +GTX 1650 (4 GB VRAM):</strong> sombras Wave32 limpias, presupuesto controlado de texturas (<code>1200 MB</code>), cola de copia optimizada y FSR balanceado sin congelaciones.',
      'upd.v102.1': '<strong>Sombras Wave32 en cascada:</strong> eliminación de los grandes cuadros negros en el suelo en tarjetas NVIDIA Turing / Ampere / Ada.',
      'upd.v102.2': '<strong>HUD rediseñado (<code>F3</code>):</strong> nuevo modo compacto de telemetría (<code>Compacto → Completo → Oculto</code>) para Modo Dev.',
      'upd.v102.3': '<strong>Pre-compilación de shaders integrada:</strong> botón dedicado dentro del Launcher para pre-calentar shaders antes de entrar a jugar.',
      'upd.v102.4': '<strong>Entorno PS5 bloqueado temporalmente:</strong> el enfoque actual prioriza la estabilidad y velocidad de la compilación Xbox Series S/X.',
      'upd.next.title': 'Próximamente',
      'upd.next.date': 'En desarrollo',
      'upd.next.1': '<strong>Actualizador delta automático</strong> para recibir nuevos parches del motor <code>pxty64fix</code> sin bajar todo el paquete.',
      'upd.next.2': '<strong>Perfiles gráficos rápidos</strong> (<code>GTX 1650 4 GB</code>, <code>RTX 3060/4060</code> y <code>Ultra 1440p/4K</code>) en un clic.',
      'upd.next.3': '<strong>Desbloqueo del módulo PlayStation 5</strong> cuando la estabilidad del emulador alcance el estándar del Launcher.',

      // Verify page
      'ver.eyebrow': 'Seguridad &amp; Integridad · silexia.studio',
      'ver.title': 'Verificar <span style="color:#6ef7b2">No Virus</span>',
      'ver.sub': 'Comprueba la huella criptográfica oficial de <code>Silexia-Launcher-Portable.exe</code> directamente en tu navegador o en VirusTotal.',
      'ver.c1.t': 'Huella Oficial · v1.3.1 Ultra (124.9 MB)',
      'ver.c1.d': 'Si descargas el archivo desde nuestro mirror oficial de GoFile, su hash debe coincidir carácter por carácter con el siguiente:',
      'ver.sha.lbl': 'SHA-256 Oficial',
      'ver.md5.lbl': 'MD5 Oficial (GoFile)',
      'ver.copy': 'Copiar SHA-256',
      'ver.copied': '¡Copiado!',
      'ver.vt1': 'Ver en VirusTotal (SHA-256)',
      'ver.vt2': 'Subir manualmente a VirusTotal',
      'ver.dl': 'Descargar oficial (GoFile)',
      'ver.c2.t': 'Comprobador Local Instantáneo (Sin subir archivos)',
      'ver.c2.d': 'Arrastra el archivo <code>Silexia-Launcher-Portable.exe</code> que descargaste. El cálculo SHA-256 se realiza 100% dentro de tu propio PC usando la API WebCrypto del navegador.',
      'ver.drop.t': 'Arrastra aquí Silexia-Launcher-Portable.exe',
      'ver.drop.s': 'o haz clic para seleccionar el archivo desde tu PC',
      'ver.c3.t': 'Verificar por PowerShell &amp; Qué contiene el .exe',
      'ver.c3.d': 'También puedes comprobar el hash en Windows sin usar ninguna web ejecutando este comando en PowerShell:',
      'ver.li1': '<strong>¿Por qué puede aparecer Windows SmartScreen?</strong> Los ejecutables indie independientes sin certificado comercial EV de pago muestran el aviso genérico «Windows protegió su PC» hasta acumular descargas globales. No significa que sea malware.',
      'ver.li2': '<strong>Contenido exacto del paquete:</strong> Interfaz del Launcher (Electron + React), motor nativo <code>pxty64fix.exe</code>, Microsoft DirectX 12 Agility SDK y AMD FidelityFX SDK (licencia MIT).',
      'ver.li3': '<strong>Sin telemetría ni procesos ocultos:</strong> no instala servicios en segundo plano, no pide permisos de administrador y no incluye archivos con derechos de autor del juego.',
      'ver.msg.busy': 'Calculando SHA-256 de {name} ({mb} MB)...',
      'ver.msg.ok': '<strong>✓ ARCHIVO AUTÉNTICO Y VERIFICADO</strong><br>El SHA-256 coincide exactamente con la build oficial v1.3.1 Ultra de Silexia Studio:<br><code style="color:#d6ffe9">{hex}</code>',
      'ver.msg.bad': '<strong>✕ EL HASH NO COINCIDE</strong><br>Este archivo ha sido modificado o no corresponde a la v1.3.1 Ultra oficial.<br>SHA-256 detectado: <code>{hex}</code>',
      'ver.msg.err': 'No se pudo leer el archivo en este navegador: '
    },

    en: {
      // Nav & Footer
      'nav.home': 'Home',
      'nav.gpu': 'GTX 1650+',
      'nav.howto': 'How to Play',
      'nav.updates': 'Update Logs',
      'nav.verify': 'Verify (No Virus)',
      'nav.download': 'Download',
      'footer.gofile': 'GoFile Mirror',
      'footer.note': 'Does not host copyrighted game files. Launcher + Runtime only.',

      // Index Hero
      'hero.badge': 'Release v1.3.1 Ultra · Optimized from GTX 1650 (4 GB VRAM)',
      'hero.title': 'SILEXIA <span class="text-brand">LAUNCHER</span>',
      'hero.lead': 'The all-in-one launcher by <strong>Silexia Studio</strong> with the built-in <code>pxty64fix</code> v1.3.1 Ultra runtime, DirectX 12 Agility SDK, and AMD FidelityFX FSR. Download one portable <code>.exe</code>, pick your profile, and play in windowed or fullscreen mode with zero technical setup.',
      'hero.cta.dl': 'Download Launcher (.exe)',
      'hero.cta.updates': 'Update Logs',
      'hero.cta.verify': 'Verify No Virus',
      'hero.meta.os': 'Windows 10 / 11 (x64)',
      'hero.meta.size': '124.9 MB · Official GoFile Mirror',
      'hero.meta.port': 'No Install · Portable',

      // Stats
      'stat.1.lbl': '4 GB VRAM Ready',
      'stat.2.lbl': 'Runtime + SDKs Bundled',
      'stat.3.val': 'PROFILES',
      'stat.3.lbl': 'Per-User Saves',
      'stat.4.lbl': 'Verifiable Integrity',

      // GPU section
      'gpu.eyebrow': 'Real Optimization · DX12 Wave32',
      'gpu.title': 'Runs smoothly on <span class="text-brand">GTX 1650+</span>',
      'gpu.sub': 'Tested and tuned directly on real 4 GB VRAM hardware. The runtime manages texture budgets, removes Ray Tracing black blocks on non-BVH GPUs, and enables smart FSR scaling automatically.',
      'gpu.c1.tier': 'Entry Tier · 4 GB VRAM',
      'gpu.c1.pill': 'Verified',
      'gpu.c1.desc': 'Balanced profile active out of the box for smooth, stutter-free gameplay without VRAM overflows.',
      'gpu.c1.s1': '1080p with AMD FSR 2/3 Balanced',
      'gpu.c1.s2': 'Adaptive HD mip-skip + safe 1550 MB VRAM budget',
      'gpu.c1.s3': 'Screen-Space SH GI + zero black skin or dark walls',
      'gpu.c1.s4': '16 GB RAM recommended + NVMe SSD',

      'gpu.c2.tier': 'Mid Tier · 6–12 GB VRAM',
      'gpu.c2.pill': 'Smooth',
      'gpu.c2.desc': 'Crisp 1080p and 1440p experience with fast shader compilation and seamless open-world streaming.',
      'gpu.c2.s1': '1080p – 1440p FSR Quality',
      'gpu.c2.s2': 'One-click shader pre-warming in Launcher',
      'gpu.c2.s3': 'Smooth mouse camera (<code>F2</code> capture / <code>ESC</code> release)',
      'gpu.c2.s4': 'One-click borderless Fullscreen',

      'gpu.c3.tier': 'High End · 12–24 GB VRAM',
      'gpu.c3.pill': 'Ultra',
      'gpu.c3.desc': 'Maximum sharpness at 1440p and 4K leveraging full NVMe bandwidth and optimized copy queues.',
      'gpu.c3.s1': 'Native 1440p / 4K resolution',
      'gpu.c3.s2': 'Freeze-free world exploration streaming',
      'gpu.c3.s3': 'Optional compact HUD in Dev Mode (<code>F3</code>)',
      'gpu.c3.s4': 'Isolated save profiles per player',

      // Steps
      'steps.eyebrow': 'Straight to the point',
      'steps.title': 'Start in <span class="text-brand">3 steps</span>',
      'steps.sub': 'No manual config editing and no technical debug logs shown to regular players.',
      'steps.s1.t': 'Download the Launcher',
      'steps.s1.p': 'Download <code>Silexia-Launcher-Portable.exe</code> from our official GoFile mirror. On first launch, allow ~10 seconds for the self-extracting runtime to unpack.',
      'steps.s2.t': 'Point to your local folder',
      'steps.s2.p': 'Select your local game directory (Xbox Series S/X) and enter your profile name to keep your save files isolated.',
      'steps.s3.t': 'Pick Fullscreen &amp; Play',
      'steps.s3.p': 'Choose <strong>Windowed</strong> or <strong>Fullscreen</strong> and click <strong>PLAY</strong>. The Launcher runs in clean Player Mode with zero debug clutter.',

      // Features
      'feat.eyebrow': 'Silexia Architecture',
      'feat.title': 'Built for <span class="text-brand">players</span>',
      'feat.f1.t': 'Bundled pxty64fix Runtime',
      'feat.f1.p': 'Packages <code>pxty64fix.exe</code> v1.3.1 Ultra (ThinLTO), DirectX 12 Agility SDK, and AMD FidelityFX SDK inside a single 124.9 MB portable executable.',
      'feat.f2.t': 'Per-User Profiles &amp; Saves',
      'feat.f2.p': 'Every player gets isolated saves under <code>%LOCALAPPDATA%\\SilexiaStudio\\Granthegatas\\profiles\\</code> with a quick Open Saves shortcut.',
      'feat.f3.t': 'Player Mode vs Dev Mode',
      'feat.f3.p': 'Starts completely clean without logs or overlays by default. Dev Mode (telemetry, console, advanced controls) is password-protected.',
      'feat.f4.t': 'Mouse Look &amp; Artifact Fixes',
      'feat.f4.p': 'Smooth mouse camera control (<code>F2</code> toggles cursor lock), fixed Wave32 cascade shadows, and zero black RT blocks on characters or railings.',

      // Trust banner
      'trust.title': 'Full Transparency · Anti-Virus Verification',
      'trust.desc': 'Verify for yourself that <code>Silexia-Launcher-Portable.exe</code> is 100% clean: check its SHA-256 locally in your browser without uploading anything, or inspect the VirusTotal report.',
      'trust.btn1': 'Open SHA-256 Verifier',
      'trust.btn2': 'View Update Logs',

      // Modal
      'modal.badge': 'Official Release · v1.3.1 Ultra',
      'modal.title': 'Update Logs &amp; Download',
      'modal.h1': 'What’s New in v1.3.1 Ultra (pxty64fix + Launcher)',
      'modal.u1': '<strong>Permanent Xbox Series S 3D Black-Screen Fix (NVIDIA Wave32):</strong> auto-loads native PC AMD FidelityFX (<strong>FSR 3.1.6</strong> on GTX/RTX, <strong>FSR 4.1.2</strong> on RDNA4) + automatic Wave32 TAAU fallback, eliminating the 3 dropped console FSR compute shaders.',
      'modal.u2': '<strong><code>0x887A0001</code> Anti-Crash + <code>COMPILER_GUARD</code>:</strong> safe <code>from_base</code> clamping, <code>CopyResource/CopyTextureRegion</code> bounds guards, native skin bake atlas, and GPU driver crash recovery.',
      'modal.u3': '<strong>4 GB VRAM Ultra + <code>VICTORY_OUTPUT</code> + <code>RESIDENCY</code> + Prelude <code>ALIASING</code>:</strong> true 720p backbuffer, 16 GB RAM residency limiter, instant lit interiors (<code>AMBIENT_SETTLE</code>), automatic <code>pxty64fix_last.log</code>, and ThinLTO builds.',
      'modal.u4': '<strong>Clean Player Mode + Fullscreen + Mouse Look (<code>F2</code>) + HUD (<code>F3</code>):</strong> isolated per-user saves, automatic <code>VICTORY_FIDELITYFX_DIR</code> wiring, and PS5 temporarily locked.',
      'modal.h2': 'What You Need to Play',
      'modal.r1': 'Windows 10 / 11 (64-bit), DirectX 12 GPU (GTX 1650 4 GB or higher), and 16 GB RAM.',
      'modal.r2': 'Your own local folder containing the game files (not bundled in the Launcher).',
      'modal.r3': 'Open <code>Silexia-Launcher-Portable.exe</code>, choose your folder, and press <strong>PLAY</strong>.',
      'modal.tip': '<strong>First-launch tip:</strong> because it is a compressed 124.9 MB portable executable, the first run takes ~10 seconds to unpack before the window opens. If Windows SmartScreen appears, click <em>More info &rarr; Run anyway</em> (you can verify the SHA-256 on <a href="verify.html" style="text-decoration:underline;color:#fff">verify.html</a>).',
      'modal.dl': 'Download on GoFile (124.9 MB)',
      'modal.all': 'Full changelog &rarr;',
      'modal.sha': 'Verify SHA-256',

      // Updates page
      'upd.eyebrow': 'Official Changelog · silexia.studio',
      'upd.title': 'Update <span class="text-brand">Logs</span>',
      'upd.sub': 'Full history of updates for the <code>pxty64fix</code> runtime and the Silexia Studio portable Launcher.',
      'upd.bar.sub': '124.9 MB · All-in-one · Official GoFile Mirror · Verifiable SHA-256',
      'upd.bar.dl': 'Download on GoFile',
      'upd.bar.ver': 'Verify No Virus',
      'upd.tag.cur': 'Current',
      'upd.tag.core': 'Runtime',
      'upd.tag.road': 'Roadmap',
      'upd.v131.1': '<strong>Permanent Xbox Series S 3D Black-Screen Fix on NVIDIA Wave32 (GTX 1650+):</strong> the runtime now auto-discovers <code>amd_fidelityfx_upscaler_dx12.dll</code> beside the binary or via <code>VICTORY_FIDELITYFX_DIR</code> and replaces the console FSR upscaler (whose 3 Wave64 compute shaders failed on NVIDIA) with native <strong>PC AMD FidelityFX (FSR 3.1.6 / 4.1.2)</strong> verified on real hardware.',
      'upd.v131.2': '<strong>Automatic Wave32 TAAU Fallback (<code>PICKER=6</code>):</strong> if Series S is launched on a Wave32 GPU without the PC FidelityFX DLL present, the loader automatically falls back to the Wave32-safe built-in TAAU instead of leaving the 3D scene black.',
      'upd.v131.3': '<strong>Automatic <code>pxty64fix_last.log</code> Telemetry + Synced Launcher:</strong> the runtime always mirrors diagnostics to the data directory, and the Launcher automatically exports <code>VICTORY_FIDELITYFX_DIR</code> on launch.',
      'upd.v130.1': '<strong>Permanent <code>0x887A0001</code> Fix &amp; Full D3D12 Armor:</strong> <code>from_base</code> view clamping (including <code>TEXTURE2DARRAY</code>), automatic <code>force_full_mips</code> skin-atlas upgrade before <code>CopyTextureRegion</code>, copy bounds guards, and <code>VICTORY_COMPILER_GUARD=1</code> catching <code>nvwgf2umx.dll</code> compiler crashes.',
      'upd.v130.2': '<strong>Native <code>VICTORY_OUTPUT</code> + <code>VICTORY_RESIDENCY=1</code>:</strong> applies true output resolution to GTA VI’s backbuffer (cutting Render Target VRAM in half on 4 GB GPUs) and keeps 16 GB RAM hosts within safe commit budgets.',
      'upd.v130.3': '<strong>Prelude Texture Uploads + <code>ALIASING</code> Barriers:</strong> fixes frame-order texture flickering on pooled heaps, plus immediate <code>release_tables()</code> and <code>SPARE_BATCH</code> pooling to eliminate VRAM leaks.',
      'upd.v130.4': '<strong>Wall-Clock Interior Lighting (<code>VICTORY_AMBIENT_SETTLE=250,3</code>) + ThinLTO:</strong> walking indoors adapts in milliseconds with zero black crush; compiled with <code>lto = "thin"</code> and native dark HUD (<code>F3</code> in Dev Mode).',
      'upd.v120.1': '<strong>Turbo Max Architecture (5×–10× FPS):</strong> new multithreaded pipeline with thin command lists (<code>VICTORY_THIN=1</code>), stage-2 copy-queue relay, <code>CARD_STEPS=2</code>, <code>INDIRECT_BATCH=2</code>, and lookahead uploads (<code>UPLOAD_AHEAD=1</code>).',
      'upd.v120.2': '<strong>No More Black Skin or Dark Zones on High Textures:</strong> synchronous ped decoration bakes, fixed <code>CS_AlphTransmissionPrefilterMip</code> shader, and guaranteed VRAM floor so 100% of textures load even on 4 GB GPUs.',
      'upd.v120.3': '<strong>Screen-Space Radiance SH Global Illumination:</strong> replaces flat interior lighting with real-time directional spherical harmonics GI, indoor haze removal (<code>VICTORY_AMBIENT_AIR=1.5</code>), and a soft anti-black interior floor.',
      'upd.v120.4': '<strong>Adaptive HD Mip-Skip + 4 GB VRAM / 16 GB RAM Dynamic Pool:</strong> keeps faces, skin, and UI at native resolution while dynamically scaling 2K–4K textures under VRAM pressure and reclaiming idle render targets.',
      'upd.v120.5': '<strong>Compressed 7-Chunk NVMe Patch + Delta Cache:</strong> zone-compressed <code>zlib-rs</code> texture streaming and lock-free NVMe hot-overlay bundled inside the single <code>124.7 MB</code> portable executable.',
      'upd.v110.1': '<strong>All-in-One Portable Launcher:</strong> bundles the UI, <code>pxty64fix.exe</code>, DirectX 12 Agility SDK, and AMD FidelityFX SDK in one executable.',
      'upd.v110.2': '<strong>Player Mode vs Dev Mode:</strong> starts clean without debug logs by default. Dev Mode is locked behind a SHA-256 verified password.',
      'upd.v110.3': '<strong>Fullscreen / Windowed Toggle:</strong> switch between windowed and borderless fullscreen (<code>VICTORY_FULLSCREEN=1</code>) right from the Launcher.',
      'upd.v110.4': '<strong>Isolated Per-User Profiles &amp; Saves:</strong> each player stores saves separately under <code>%LOCALAPPDATA%\\SilexiaStudio\\Granthegatas\\profiles\\&lt;user&gt;</code>.',
      'upd.v110.5': '<strong>Permanent fix for black blocks &amp; dark skin:</strong> resolves 16×16 RT tiling artifacts on GPUs without BVH (GTX 1650+) without wiping your shader cache.',
      'upd.v110.6': '<strong>Mouse Look Camera (<code>F2</code>):</strong> smooth mouse camera control; press <code>F2</code> to lock cursor and <code>ESC</code> to release instantly.',
      'upd.v110.7': '<strong>GTX 1650+ (4 GB VRAM) Tuning:</strong> clean Wave32 shadows, <code>1200 MB</code> texture cap, optimized copy queue, and freeze-free FSR Balanced.',
      'upd.v102.1': '<strong>Wave32 Cascaded Shadows:</strong> eliminated giant black ground shadow squares on NVIDIA Turing / Ampere / Ada GPUs.',
      'upd.v102.2': '<strong>Redesigned HUD (<code>F3</code>):</strong> new compact telemetry bar (<code>Compact → Full → Hidden</code>) for Dev Mode.',
      'upd.v102.3': '<strong>Built-in Shader Pre-warming:</strong> dedicated Launcher button to pre-compile shaders before playing.',
      'upd.v102.4': '<strong>PS5 temporarily locked:</strong> focused on maximizing Xbox Series S/X build stability and performance.',
      'upd.next.title': 'Coming Soon',
      'upd.next.date': 'In Development',
      'upd.next.1': '<strong>Automatic delta updater</strong> to deliver <code>pxty64fix</code> runtime patches without re-downloading the full package.',
      'upd.next.2': '<strong>One-click GPU presets</strong> (<code>GTX 1650 4 GB</code>, <code>RTX 3060/4060</code>, and <code>Ultra 1440p/4K</code>).',
      'upd.next.3': '<strong>PlayStation 5 module unlock</strong> once emulator stability meets Silexia Launcher standards.',

      // Verify page
      'ver.eyebrow': 'Security &amp; Integrity · silexia.studio',
      'ver.title': 'Verify <span style="color:#6ef7b2">No Virus</span>',
      'ver.sub': 'Check the official cryptographic fingerprint of <code>Silexia-Launcher-Portable.exe</code> locally in your browser or on VirusTotal.',
      'ver.c1.t': 'Official Fingerprint · v1.3.1 Ultra (124.9 MB)',
      'ver.c1.d': 'When downloaded from our official GoFile mirror, your file’s hash must match character for character:',
      'ver.sha.lbl': 'Official SHA-256',
      'ver.md5.lbl': 'Official MD5 (GoFile)',
      'ver.copy': 'Copy SHA-256',
      'ver.copied': 'Copied!',
      'ver.vt1': 'View on VirusTotal (SHA-256)',
      'ver.vt2': 'Upload Manually to VirusTotal',
      'ver.dl': 'Official Download (GoFile)',
      'ver.c2.t': 'Instant Local Verifier (Zero Uploads)',
      'ver.c2.d': 'Drop your downloaded <code>Silexia-Launcher-Portable.exe</code> below. SHA-256 hashing runs 100% locally on your PC via your browser’s WebCrypto API.',
      'ver.drop.t': 'Drop Silexia-Launcher-Portable.exe here',
      'ver.drop.s': 'or click to select the file from your PC',
      'ver.c3.t': 'Verify via PowerShell &amp; Exact Package Contents',
      'ver.c3.d': 'You can also verify the hash directly in Windows with zero websites by running this PowerShell command:',
      'ver.li1': '<strong>Why might Windows SmartScreen appear?</strong> Independent executables without an expensive commercial EV certificate display Windows’ generic "Windows protected your PC" prompt until global reputation builds up. It does not mean malware.',
      'ver.li2': '<strong>Exact package contents:</strong> Launcher UI (Electron + React), native <code>pxty64fix.exe</code> runtime, Microsoft DirectX 12 Agility SDK, and AMD FidelityFX SDK (MIT license).',
      'ver.li3': '<strong>Zero telemetry or hidden services:</strong> installs no background services, requires no admin rights, and contains zero copyrighted game files.',
      'ver.msg.busy': 'Calculating SHA-256 for {name} ({mb} MB)...',
      'ver.msg.ok': '<strong>✓ AUTHENTIC &amp; VERIFIED FILE</strong><br>The SHA-256 matches the official Silexia Studio v1.3.1 Ultra release:<br><code style="color:#d6ffe9">{hex}</code>',
      'ver.msg.bad': '<strong>✕ HASH MISMATCH</strong><br>This file was modified or is not the official v1.3.1 Ultra build.<br>Detected SHA-256: <code>{hex}</code>',
      'ver.msg.err': 'Could not read file in this browser: '
    }
  };

  function getLang() {
    const saved = localStorage.getItem('silexia_lang');
    if (saved === 'es' || saved === 'en') return saved;
    return (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es';
  }

  function applyLang(lang) {
    const dict = I18N[lang] || I18N.es;
    document.documentElement.lang = lang;
    localStorage.setItem('silexia_lang', lang);

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key] !== undefined) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (dict[key] !== undefined) el.innerHTML = dict[key];
    });
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-lang') === lang);
    });
  }

  window.SilexiaI18n = {
    t: (key) => {
      const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
      return (I18N[lang] && I18N[lang][key]) || I18N.es[key] || key;
    },
    set: applyLang
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang')));
    });
    applyLang(getLang());
  });
})();
