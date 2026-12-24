// Passo da compilação do Next (turbopack.rules em next.config.ts): esconde "node:fs" e "node:path" do rastreador de arquivos.
// Sem isto ele segue os caminhos montados no código e carrega a pasta data/ inteira (vídeos de gigabytes) na memória.
module.exports = function hideNodeFs(source) {
  return source.replace(/^import (\w+) from "node:(fs|path)";/gm, 'const $1 = process.getBuiltinModule("node:$2");');
};
