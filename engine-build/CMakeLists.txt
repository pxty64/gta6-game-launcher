cmake_minimum_required(VERSION 3.22)
project(silexia_revc_wasm LANGUAGES C CXX)

# ═════════════════════════════════════════════════════════════════════════════
# Silexia Toolchain WASM — reVC (librw -> WebGL2 + OpenAL Soft -> Web Audio)
# Sin --preload-file: los archivos del juego se leen del VFS en OPFS (/gamefiles)
# ═════════════════════════════════════════════════════════════════════════════

if(NOT EMSCRIPTEN)
  message(FATAL_ERROR "Este CMakeLists requiere Emscripten (emcmake cmake ...). Usa engine-build/build-revc.mjs.")
endif()

set(REVC_SOURCE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/third_party/reVC" CACHE PATH "Ruta al repositorio reVC con submódulo librw")
set(SILEXIA_ENGINE_OUT "${CMAKE_CURRENT_SOURCE_DIR}/../public/engine" CACHE PATH "Carpeta destino de game.js + game.wasm")

if(NOT EXISTS "${REVC_SOURCE_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "No se encontró reVC en ${REVC_SOURCE_DIR}. Clona reVC (con --recursive para librw) o ejecuta node engine-build/build-revc.mjs.")
endif()

# Configuración obligatoria de librw (WebGL2) y audio (OpenAL Soft -> Web Audio)
set(LIBRW_PLATFORM "GL3" CACHE STRING "" FORCE)
set(LIBRW_GL3_GFXLIB "GLFW" CACHE STRING "" FORCE)
set(LIBRW_GL3_USE_GLES3 ON CACHE BOOL "" FORCE)
set(REVC_AUDIO "OAL" CACHE STRING "" FORCE)
set(WITH_OPUS OFF CACHE BOOL "" FORCE)
set(WITH_SANITIZERS OFF CACHE BOOL "" FORCE)

# Flags de compilación Emscripten (hilos + BigInt + WebGL2)
set(SILEXIA_EM_COMPILE_FLAGS
  -pthread
  -O3
  -sUSE_WEBGL2=1
  -sUSE_GLFW=3
  -sUSE_SDL=2
  -DWASM_OPFS_VFS=1
  -DRW_GL3
  -DLIBRW_GLES3
)

# Flags de enlazado exactas solicitadas (SIN --preload-file)
set(SILEXIA_EM_LINK_FLAGS
  -pthread
  "-sPTHREAD_POOL_SIZE=Math.min(navigator.hardwareConcurrency||4,8)"
  -sALLOW_MEMORY_GROWTH=1
  -sWASM_BIGINT=1
  -sINITIAL_MEMORY=536870912
  -sMAXIMUM_MEMORY=3221225472
  -sUSE_WEBGL2=1
  -sFULL_ES3=1
  -sMIN_WEBGL_VERSION=2
  -sMAX_WEBGL_VERSION=2
  -sUSE_GLFW=3
  -sUSE_SDL=2
  -lopenal
  -sMODULARIZE=1
  -sEXPORT_NAME=createSilexiaEngine
  -sENVIRONMENT=web,worker
  -sFORCE_FILESYSTEM=1
  "-sEXPORTED_RUNTIME_METHODS=[\"FS\",\"cwrap\",\"ccall\",\"UTF8ToString\"]"
  "--pre-js=${CMAKE_CURRENT_SOURCE_DIR}/opfs_vfs_pre.js"
)

add_compile_options(${SILEXIA_EM_COMPILE_FLAGS})
add_link_options(${SILEXIA_EM_LINK_FLAGS})

# Incluye el árbol de reVC (genera target reVC)
add_subdirectory("${REVC_SOURCE_DIR}" "${CMAKE_BINARY_DIR}/revc-build")

if(TARGET reVC)
  set_target_properties(reVC PROPERTIES
    OUTPUT_NAME "game"
    SUFFIX ".js"
    RUNTIME_OUTPUT_DIRECTORY "${SILEXIA_ENGINE_OUT}"
  )
endif()
