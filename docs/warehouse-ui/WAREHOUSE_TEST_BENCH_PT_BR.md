# Warehouse Plugin Test Bench — Guia em Português (PT-BR)

## 1. O que é o Warehouse Plugin Test Bench?

O **Warehouse Plugin Test Bench** (`tools/warehouse-plugin-test-bench/`) é um host nativo em **C++20** construído diretamente sobre o **Steinberg VST3 SDK (`v3.8.1_build_84`)** para validar o **binário real compilado `HYDRA.vst3`** antes dos testes manuais em DAWs (como REAPER, Cubase, Ableton Live, FL Studio e Studio One).

Ele foi projetado para ser **100% reutilizável** em todos os futuros plugins da **Warehouse Plugins**:
- **`src/`** contém o host genérico VST3, janelas nativas de GUI (Win32 no Windows x64 e X11 + `IRunLoop` no Linux x64), geradores de sinais sintéticos, exportador PNG/WAV sem normalização, medições de CPU/memória e geração de relatórios offline.
- **`profiles/hydra/`** contém apenas as expectativas específicas do **HYDRA Magnetic Tape Echo** (FUIDs, 39 parâmetros expostos, ID `29` proibido, 10 cenários de áudio e 19 capturas de tela determinísticas).

## 2. O que o Test Bench testa automaticamente?

1. **Carregamento Real do Binário `.vst3`:** Extrai o pacote final em uma pasta limpa e executa a partir de outro diretório de trabalho para garantir que fontes e recursos funcionem sem depender do repositório.
2. **Interface Gráfica Real (GUI):** Abre a `IPlugView` real em uma janela nativa (Win32 / X11+Xvfb), captura até **19 screenshots PNG** (`01_default_editor.png` até `19_scale_150.png`), verifica se a imagem não está em branco, confere a paleta da Warehouse e as 4 áreas do painel, simula cliques/arrastos/scroll/teclado, testa rejeição de redimensionamento pelo host, ciclos de abrir/fechar (`10` / `100` / `500`) e múltiplas janelas simultâneas.
3. **Estabilidade de Áudio:** Testa `44.1 / 48 / 88.2 / 96 / 176.4 / 192 kHz`, tamanhos de bloco de `1` a `4096` + blocos variáveis aleatórios + flush de `0` amostras, 9 sinais sintéticos e todos os 7 presets de fábrica + feedback extremo + Freeze + Bypass.
4. **Automação Densa:** Varre todos os 39 parâmetros automatizáveis, colisões no mesmo sample e rajadas com `> 256` e `> 1024` pontos por bloco (auditando o merge K-way da PR #77).
5. **Transporte, Estado e Render Offline:** Testa variações de BPM (`40..200`), retomada `Host -> Manual -> Host`, medição do tempo de eco por impulso, `kRealtime` vs `kOffline`, exportação de arquivos WAV 32-bit float **sem normalização**, ciclos de salvar/destruir/recriar/restaurar e resistência a estados corrompidos — sempre usando diretórios isolados para não tocar nos seus presets reais.
6. **Desempenho e Múltiplas Instâncias:** Mede média, mediana, P95, P99, P99.9, máximo, `%` do orçamento em tempo real, fator offline (`xRT`), RSS (MB) e escalabilidade de `1` até `32` instâncias.

## 3. Como executar no GitHub Actions (CI)

O workflow `.github/workflows/warehouse-plugin-test-bench.yml` roda automaticamente:
- **Profile A (`quick`):** em todo `push` e `pull_request`.
- **Profile B (`extended`)** e **Profile C (`soak`)**: manualmente via aba **Actions -> Warehouse Plugin Test Bench -> Run workflow** (incluindo opção de sanitizers `asan_ubsan` no Linux).

Ao final da execução, baixe os artefatos:
- `Warehouse-HYDRA-TestBench-Reports` — abra `report.html` no navegador (100% offline, com gráficos SVG e galeria de screenshots).
- `Warehouse-HYDRA-TestBench-Screenshots` — capturas PNG reais (Windows, Linux e diff entre plataformas).
- `Warehouse-HYDRA-TestBench-Audio` — arquivos `.wav` 32-bit float sem normalização para escuta crítica.
- `Warehouse-HYDRA-TestBench-Performance` — dados de benchmark em `report.json`.

## 4. Como rodar localmente (Windows ou Linux)

```bash
# Compilar o Test Bench
cmake -S tools/warehouse-plugin-test-bench -B build-bench -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DWAREHOUSE_VST3_SDK_DIR=/caminho/para/vst3sdk
cmake --build build-bench

# Executar no Linux (com Xvfb)
xvfb-run -a -s "-screen 0 1920x1200x24" \
  ./build-bench/warehouse-plugin-test-bench \
  --plugin /caminho/para/HYDRA.vst3 --profile hydra --mode extended --out ./saida-bench

# Executar no Windows
.\build-bench\warehouse-plugin-test-bench.exe `
  --plugin C:\caminho\para\HYDRA.vst3 --profile hydra --mode extended --out C:\temp\saida-bench
```

> **Nota importante:** O Test Bench maximiza a confiança automatizada antes da abertura em DAW, mas a validação manual final no REAPER e em outras DAWs comerciais continua obrigatória antes do lançamento público.
