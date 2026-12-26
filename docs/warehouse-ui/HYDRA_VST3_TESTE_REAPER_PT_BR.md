# Guia Prático de Teste — HYDRA VST3 no REAPER (Windows x64)

**Fabricante:** Warehouse Plugins  
**Plugin:** HYDRA — Magnetic Tape Echo (`0.3.0-alpha`)  
**Formato:** VST3 Estéreo (`Fx | Delay`)  
**Requisitos:** Windows 10 ou 11 (64-bit) e REAPER x64 (v6 ou v7). Não é necessário instalar Visual C++ Redistributable adicional (CRT estático `/MT` embutido).

---

## 1. Como baixar o pacote do GitHub Actions

1. Acesse o repositório `ovelhaaa/hydra-tape-engine` no GitHub e abra a aba **Actions**.
2. No menu lateral esquerdo, clique no workflow **HYDRA VST3 Plugin**.
3. Abra a execução mais recente (com status verde na branch/PR de M3.0).
4. Role até a seção **Artifacts** e baixe:
   - **`Warehouse-HYDRA-VST3-Windows-x64`** (contém `Warehouse-HYDRA-VST3-Windows-x64.zip` e o arquivo `.sha256`).
5. *(Opcional)* Confira a integridade SHA-256 no PowerShell:
   ```powershell
   Get-FileHash .\Warehouse-HYDRA-VST3-Windows-x64.zip -Algorithm SHA256
   Get-Content .\Warehouse-HYDRA-VST3-Windows-x64.zip.sha256
   ```

---

## 2. Instalação da pasta `HYDRA.vst3`

1. Extraia o arquivo `Warehouse-HYDRA-VST3-Windows-x64.zip` em uma pasta temporária.
2. Dentro dela, localize a pasta completa **`HYDRA.vst3`** (ela contém `Contents\x86_64-win\HYDRA.vst3` e `Contents\Resources\Fonts\...`).
3. **Copie a pasta inteira `HYDRA.vst3`** para o diretório padrão de VST3 do Windows:
   ```text
   C:\Program Files\Common Files\VST3\HYDRA.vst3
   ```
   > **Importante:** Copie a **pasta `HYDRA.vst3` completa** (não apenas o arquivo binário interno), para que as fontes embutidas (`Barlow` e `IBM Plex Mono`) sejam carregadas corretamente pela interface.

---

## 3. Escanear e abrir o HYDRA no REAPER

1. Abra o **REAPER (x64)**.
2. Vá em **Options -> Preferences -> Plug-ins -> VST** (`Ctrl+P`).
3. Clique em **Re-scan -> Re-scan VST paths for new/modified plug-ins** (ou **Clear cache and re-scan** caso tenha instalado uma versão anterior).
4. Crie uma pista estéreo (`Ctrl+T`) e adicione um áudio de teste (guitarra limpa, sintetizador, bateria ou um loop estéreo).
5. Clique no botão **FX** da pista, filtre por **`HYDRA`** e insira:
   - **`VST3: HYDRA (Warehouse Plugins)`**

### O que observar imediatamente ao abrir:
- A interface gráfica nativa abre em `1200 x 760` (sem borrão, fontes `Barlow` e `IBM Plex Mono` nítidas, carretéis metálicos e fita visíveis).
- **Echo Active** já vem ligado por padrão (`Init Studio Tape`, `500 ms`, cabeça `H3`), então o eco de fita já responde ao áudio assim que você der Play.

---

## 4. Roteiro de Testes Sonoros e Funcionais

Execute cada etapa abaixo e anote qualquer clique, travamento, ruído inesperado ou divergência visual:

### A. Eco, Cabeças de Reprodução e Estéreo
1. Dê Play no áudio e ajuste **Delay Time**, **Feedback**, **Echo Level** e **Texture Mix**.
2. Alterne as cabeças **H1 / H2 / H3** (e combinações como `H1+H2+H3`). Verifique se os LEDs âmbar acendem e se os tempos de repetição mudam musicalmente.
3. Ative **Ping-Pong Stereo** e confirme o alternamento esquerda/direita nos fones ou monitores.
4. Ative **Tape Freeze** com áudio na fita e confirme a sustentação contínua; clique em **CLEAR BUFFER** e confirme que o buffer limpa imediatamente mantendo os parâmetros atuais.

### B. Fita Magnética, Reverse, Warp e Spring Reverb
1. Na aba **Tape**, teste **Drive**, **Tone**, **Tape Age**, **Tape Speed**, **Wow**, **Flutter**, **Dropout**, **Head Bump**, **Azimuth**, **Hiss** e **Guitar Focus**.
2. Na aba **Reverse**, ligue **Reverse**, alterne **Rhythmic / Free / Legacy**, mude a divisão (`1/4`, `1/8`, `1/8.`, `1/4T`, etc.) e teste **Smear**.
3. Na aba **Warp**, ligue **Warp**, altere **Warp Mode** (`2-Tap Smooth`, `1-Tap Smooth`, `1-Tap Raw`, `2-Tap Raw`), **Speed**, **Grain**, **Stereo** e **Warp Feedback**.
4. Na aba **Spring**, ligue **Spring Reverb** e ajuste **Decay**, **Damping** e **Mix**.
5. Navegue pelos **7 presets de fábrica** no cabeçalho (`Init Studio Tape` até `Spring Chamber Tails`) e verifique se o som e os controles mudam de forma imediata e limpa.

### C. Sincronia de Tempo (Host BPM & Tap Tempo)
1. Com **Tempo Source = Host / Manual**, mude o BPM do projeto no REAPER (ex.: `90 BPM` -> `132 BPM`) e confirme que o visor de BPM do HYDRA acompanha o transporte do REAPER (e que `Musical Head Sync` / `Reverse Rhythmic` sincronizam ao andamento).
2. Mude **Tempo Source** para **Tap Tempo** e clique ritmicamente no botão **TAP** na interface; confirme que o andamento calculado assume o controle.

### D. Bypass Sem Cliques
1. Com eco e feedback altos tocando, ligue e desligue o **Bypass do REAPER** (checkbox no topo da janela de FX) e o botão de **Bypass** da interface.
2. Confirme que a transição ocorre em crossfade suave (~10 ms), sem estalos, e que em bypass o sinal sai 100% seco.

### E. Automação no REAPER
1. Na janela de FX do HYDRA, clique em **Param -> FX parameter list -> Show track envelope** para `Delay Time`, `Echo Feedback`, `Tape Tone` e `Active Heads`.
2. Desenhe curvas de automação na timeline ou coloque a pista em modo **Write/Touch**, arraste knobs na interface durante a reprodução e depois dê Play em modo **Read**.
3. **Teste de segurança de gesto:** Comece a arrastar um knob e feche a janela do plugin antes de soltar o mouse (`Alt+F4` ou `Esc`). Reabra e verifique se a automação não ficou presa em modo de edição.

### F. Salvar e Reabrir Projeto (`.rpp`)
1. Escolha um preset (por exemplo `Dub Tri-Head Echo`), altere 3 ou 4 controles manualmente e salve o projeto no REAPER (`Ctrl+S`).
2. Feche completamente o REAPER e abra o projeto salvo novamente.
3. Confirme que **todos os parâmetros**, o estado do **Bypass**, o **Tempo Source** e o som resultante foram restaurados exatamente como salvos.

### G. Múltiplas Instâncias e Redimensionamento / HiDPI
1. Crie uma **segunda pista** e insira outra instância de **HYDRA** com um preset diferente (ex.: `Reverse Rhythmic 1/4`).
2. Abra as **duas janelas ao mesmo tempo** lado a lado.
3. Redimensione uma das janelas pela borda (entre `720 px` e `2400 px` de largura) e confirme que a proporção é preservada e a nitidez continua alta (especialmente em telas 125% / 150% / 200% DPI).
4. **Feche a primeira janela** mantendo a segunda aberta e confirme que as fontes da segunda janela permanecem intactas e que os dois plugins continuam processando áudio de forma totalmente independente.

### H. Sincronia de Tempo M3.1 (120 BPM Inicial & Host -> Tap -> Host)
1. Com o projeto do REAPER exatamente em **`120.0 BPM`** e `Tempo Source = Host / Manual`, carregue um preset com andamento diferente (ex.: `110 BPM`) e confirme que o HYDRA assume imediatamente **`120 BPM`** no transporte e nas divisões musicais (`Musical Head Sync` / `Reverse Rhythmic`).
2. Troque para **`Tap Tempo`**, clique ritmicamente em **TAP** (ex.: ~145 BPM) e confirme que o andamento tocado assume.
3. Volte para **`Host / Manual`** mantendo o REAPER em `120.0 BPM` e confirme que o HYDRA retoma imediatamente **`120.0 BPM`** sem precisar alterar o BPM do projeto.

### I. Comparação A/B e Undo/Redo (64 Operações)
1. Ajuste o som no slot **A**, clique em **`A>B`** para copiar para o slot **B**, troque para **B** e faça uma variação bem diferente (ex.: mais feedback e reverse ligado).
2. Alterne entre **`A`** e **`B`** ouvindo o áudio em tempo real; confirme que o marcador de modificação (`A*` / `B*`) e o som trocam instantaneamente sem cliques.
3. Arraste um knob continuamente, pressione **`Ctrl+Z`** (ou clique em **`UNDO`**) e confirme que o arraste inteiro é desfeito em **1 único passo**; pressione **`Ctrl+Y`** / **`Ctrl+Shift+Z`** (ou **`REDO`**) para refazer.
4. Pressione **Barra de Espaço** fora de campos de texto e confirme que o **Play/Stop do REAPER** funciona normalmente (o plugin não rouba a barra de espaço da DAW).
5. Salve o projeto `.rpp`, reabra e confirme que **ambos os slots A e B** foram restaurados exatamente como salvos.

### J. Mix Lock e Tempo Lock
1. Ajuste **MIX** para `80%` e **BPM** para `135`, clique nos cadeados **MIX LOCK** e **TEMPO LOCK** (eles devem acender em âmbar).
2. Troque de preset usando `<` / `>` ou o Preset Browser; confirme que **MIX (`80%`)** e os controles de **Tempo** permanecem preservados enquanto o restante do preset muda.
3. Com os cadeados ainda ligados, gire manualmente o knob **MIX** e confirme que ajustes manuais continuam 100% liberados.

### K. Gerenciador de Presets de Usuário (Navegador Compacto + JSON)
1. Clique no visor central do nome do preset no cabeçalho para abrir o **Preset Browser**.
2. Teste o campo de busca (ex.: digite `Dub` ou `Reverse`) e clique em um preset para carregar.
3. Clique em **SAVE AS**, digite um nome de preset (ex.: `Meu Eco Studio`) e confirme com **Enter**; verifique se o arquivo `.json` foi criado em `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`.
4. Teste **RENAME**, **EXPORT** (salvar `.json` em outra pasta), **IMPORT** (importar um `.json` exportado do Web app ou do próprio VST3) e **DELETE** (verifique a confirmação inline dentro do navegador, sem janela modal travando a DAW).
5. Confirme que os **7 presets de fábrica** permanecem somente leitura (não podem ser renomeados nem apagados).

### L. Entrada Numérica Inline
1. Clique diretamente no valor exibido abaixo do knob **TIME** (ex.: `500 ms`), digite **`0.75s`** ou **`375 ms`** (também suporta vírgula como **`1,25 s`**) e pressione **Enter**; confirme que o knob salta para o valor exato (`750 ms` / `375 ms`).
2. Abra novamente, digite texto inválido (`abc`) ou pressione **Esc** / clique fora e confirme que o valor anterior permanece intacto.

### M. Escala de Interface (`75%..150%`) e Preferências
1. Clique no botão de engrenagem (**Settings**) no cabeçalho e alterne entre **`75%`**, **`90%`**, **`100%`**, **`110%`**, **`125%`** e **`150%`**.
2. Confirme que a janela no REAPER redimensiona proporcionalmente com nitidez, fecha/reabre mantendo a escala escolhida e persiste em `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json`.

---

## 5. Como reportar problemas ou crashes

Se encontrar qualquer defeito durante os testes no REAPER, abra uma issue ou responda com:
1. Versão do Windows (ex.: Windows 11 24H2) e escala de tela DPI (`100%`, `125%`, `150%`, `200%`).
2. Versão do REAPER, interface de áudio (ASIO/WASAPI), taxa de amostragem (`44.1 / 48 / 96 kHz`) e tamanho de buffer (`64 / 128 / 256 / 512`).
3. Passo exato que reproduziu o comportamento (preset, controle, automação ou operação de projeto).
4. Captura de tela (se visual) ou trecho do log do Windows Event Viewer em caso de crash.
