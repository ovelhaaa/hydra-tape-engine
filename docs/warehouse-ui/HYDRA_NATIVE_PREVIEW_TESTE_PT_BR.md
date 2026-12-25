# Guia de Teste — HYDRA Native Preview (Windows x64)

**Fabricante:** Warehouse Plugins  
**Produto:** HYDRA Magnetic Tape Echo (HT-300)  
**Versão da Prévia:** `0.2.1` (Milestone M2.1)  
**Artefato para Download:** `Warehouse-HYDRA-NativePreview-Windows-x64.zip`

---

## 1. O que é esta prévia (e o que ela ainda NÃO faz)

Esta aplicação é uma **prévia gráfica nativa para Windows x64** do futuro plugin VST3 **HYDRA Magnetic Tape Echo**.

Ela renderiza a mesma interface aprovada da versão Web, mas compilada diretamente para **C++20 nativo (via GeaStack)** e desenhada com **VSTGUI 4.15.1 (Direct2D / DirectWrite)** — sem navegador, sem Electron e sem WebView.

> **Importante:** Nesta etapa (M2.1), o motor de áudio DSP **ainda não está conectado** a esta janela. Não haverá som ao girar os controles. O objetivo deste teste é validar a experiência visual, tipografia, fluidez mecânica dos rolos, responsividade dos controles e comportamento em monitores Windows/HiDPI antes da integração VST3.

---

## 2. Como baixar e abrir no Windows

1. Acesse a aba **Actions** do repositório no GitHub e abra a execução mais recente do workflow **"HYDRA Native Preview & Visual Parity CI"**.
2. Na seção **Artifacts**, baixe **`Warehouse-HYDRA-NativePreview-Windows-x64`** (que contém `Warehouse-HYDRA-NativePreview-Windows-x64.zip` e o arquivo `.sha256`).
3. **Extraia TODO o conteúdo do ZIP** para uma pasta comum do seu computador (por exemplo: `Documentos\HYDRA Preview` ou até uma pasta com acentos como `Área de Trabalho\HYDRA Prévia`).
   - **Não** execute o `.exe` de dentro do visualizador do ZIP sem extrair antes.
   - Mantenha a pasta `Resources\Fonts` sempre ao lado de `HydraNativePreview.exe`.
4. Dê um duplo clique em **`HydraNativePreview.exe`**.

### Aviso do Windows SmartScreen (esperado nesta fase)
Como esta prévia interna ainda não possui certificado comercial de assinatura de código (Authenticode), o Windows Defender SmartScreen pode exibir uma tela azul dizendo *"O Windows protegeu o computador"*:
1. Clique em **"Mais informações"** (*More info*).
2. Clique em **"Executar assim mesmo"** (*Run anyway*).

Não é necessário instalar VC++ Redistributable nem instalar fontes manualmente no Windows — tudo já está embutido no pacote portátil.

---

## 3. Roteiro Rápido de Avaliação (5 a 10 minutos)

Por favor, teste os pontos abaixo e anote qualquer detalhe visual ou comportamental:

1. **Abertura e tamanho da janela:**
   - A janela abriu centralizada e coube confortavelmente na sua tela (inclusive em notebooks 1366×768 ou com escala 125% / 150% do Windows)?
   - O título da janela aparece como **`Warehouse Plugins — HYDRA`**?
2. **Identidade visual e fontes:**
   - O logotipo **WAREHOUSE** (com a porta aberta vermelha), o wordmark **HYDRA**, o emblema e a placa **HT-300** estão nítidos e bem alinhados?
   - As fontes (**Barlow** nos títulos/rótulos e **IBM Plex Mono** nos valores numéricos/BPM) parecem nítidas ou há algum texto borrado, cortado ou substituído por Arial/Segoe UI?
3. **Transporte mecânico de fita:**
   - Os rolos de alumínio giram suavemente e sem engasgos?
   - Os roletes guia, capstan e pinch roller acompanham o movimento sem saltos?
   - Ao clicar em **BYPASS** ou **FREEZE**, o movimento da fita para imediatamente?
4. **Knobs (controles rotativos):**
   - Arraste verticalmente (para cima/baixo) em **TIME**, **FEEDBACK**, **MIX**, **TONE** e **OUTPUT**. A sensação é suave e responsiva?
   - Segure **`Shift`** enquanto arrasta: o ajuste fino funciona bem?
   - Dê **duplo clique** em um knob: ele volta instantaneamente para o valor padrão sem "pular" logo em seguida?
   - Use a **roda do mouse** sobre um knob: rolar para cima aumenta o valor e para baixo diminui?
5. **Cabeçotes, Presets e Abas:**
   - Clique nos 3 cabeçotes de reprodução (**H1**, **H2**, **H3**), em **PING-PONG**, **SYNC**, **TAP**, **ECHO** e **BYPASS**. Os LEDs e estados visuais respondem imediatamente?
   - Navegue pelos **7 presets de fábrica** usando as setas `<` e `>` na barra superior.
   - Alterne entre as **5 abas** do painel inferior direito (**MOD**, **TAPE**, **REV**, **WARP**, **SPRING**) e manipule os controles de cada aba.
6. **Redimensionamento e múltiplos monitores (se tiver):**
   - Redimensione a janela puxando pelas bordas (menor ~75% e maior ~150%/200%). A interface escala mantendo proporção e nitidez?
   - Se usar dois monitores com escalas diferentes (ex.: 100% e 150%), arraste a janela de um monitor para o outro e observe se o tamanho e o clique do mouse continuam precisos.
7. **Fechamento limpo:**
   - Feche a janela pelo `X` ou `Alt+F4`. O programa encerra imediatamente sem travar ou deixar processo aberto no Gerenciador de Tarefas?

---

## 4. Como enviar seu feedback

Ao reportar suas impressões (no PR ou issue do repositório), se possível informe:

- **Sistema:** Versão do Windows (ex.: Windows 11 23H2 / Windows 10), resolução do monitor e escala do Windows (100%, 125%, 150%, 200%).
- **Impressão geral:** Comparando com a versão Web (`?view=warehouse`), o visual nativo está fiel?
- **Bugs ou incômodos:** Qualquer corte de texto, alinhamento estranho, travamento ou comportamento inesperado de mouse/redimensionamento (prints de tela ajudam muito!).

### Coleta opcional de diagnóstico técnico (se algo falhar)
Se a janela não abrir ou fechar sozinha, execute no PowerShell dentro da pasta extraída:

```powershell
.\HydraNativePreview.exe --auto-close-ms 3000 --diag-report .\diag.json --screenshot .\captura.png
```

Envie o arquivo `diag.json` gerado junto com o relato.
