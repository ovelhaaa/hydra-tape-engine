# Backends de áudio Hydra Live

| Ambiente PlatformIO | Hardware | Seleção |
| --- | --- | --- |
| `esp32-s3-hydra-live-pcm` | ADC PCM1808 + DAC PCM5102 | `HYDRA_AUDIO_CODEC=0` |
| `esp32-s3-hydra-live-wm8978` | Codec WM8978G em I²S slave, controle I²C | `HYDRA_AUDIO_CODEC=1` |

Os dois builds usam 44.100 Hz estéreo, 128 frames por bloco, I²S Philips com slots de 32 bits e ADC de 24 bits alinhado ao MSB. A mesma tarefa de áudio recebe Float32 L/R. O PCM5102 recebe as palavras PCM32 existentes. O WM8978 consome os 24 bits superiores dessas palavras. Para captura, o firmware descarta os oito bits inferiores e interpreta os 24 superiores como inteiro com sinal. O ESP32-S3 é mestre com MCLK de 11,2896 MHz, BCLK de 2,8224 MHz e WS de 44,1 kHz nominais. Use `identity` para identificar a imagem e consultar a taxa configurada no driver.

Os ambientes usam o pacote pioarduino 55.03.36 e herdam as mesmas flags Live.

```text
HYDRA_PHASE72_CLASSIC_FEEDBACK_ROUTING=1
HYDRA_DSP_REFORM_F2_VARIANT=2
HYDRA_DSP_REFORM_F3_VARIANT=0
HYDRA_DSP_REFORM_F4_TRANSITIONS=1
HYDRA_DSP_REFORM_F5_TIMING_VARIANT=1
```

## Compilar e gravar

```sh
pio run -e esp32-s3-hydra-live-pcm
pio run -e esp32-s3-hydra-live-wm8978
```

Após conferir a instalação elétrica do hardware escolhido, grave um dos ambientes. Os mesmos comandos permitem voltar ao PCM após reconectar o ADC/DAC original.

```sh
pio run -e esp32-s3-hydra-live-pcm -t upload
pio run -e esp32-s3-hydra-live-wm8978 -t upload
```

O pacote do Actions traz subpastas `pcm` e `wm8978` com BIN, ELF, mapa quando gerado, bootloader, partições, manifesto com consumo de RAM/Flash e SHA-256. As imagens de aplicação são endereçadas pela tabela de partições do build. Para uma placa vazia, use o comando PlatformIO acima para gravar o conjunto com os offsets da plataforma.

## Diagnóstico serial

| Comando | Verificação |
| --- | --- |
| `identity` | Commit, SHA da fonte, identidade do ELF, backend, flags, pinos e clocks nominais |
| `hw silence`, `hw tone`, `hw left`, `hw right` | Silêncio ou tom de 440 Hz a −20 dBFS para conferir o DAC e a posição L/R |
| `hw monitor` | ADC diretamente ao DAC, ganho 0,25, com bypass da cadeia musical |
| `adc` | Pico, RMS, DC e contagem near-FS por canal, erros e leituras curtas. Use uma rota de diagnóstico ou `src 2`. |
| `audiohealth` | Palavras PCM do bloco e resultado do envio I²S |
| `perf`, `bench` | Custo do bloco de áudio e margens de prazo |
| `hw normal`, `src 2` | Volta ao processamento musical com fonte ADC |

No WM8978, consulte `codec status` antes de selecionar a entrada e remover o mute. O estado inicial é **entrada OFF e saída em mute**. O OLED em 0x3C e o codec em 0x1A usam um único `Wire.begin`, a 100 kHz, com timeout de 25 ms. Um mutex serializa as operações do OLED com as sequências de controle do codec. O I²C roda fora da tarefa de áudio. Uma falha de escrita no codec fecha a saída digital e dispara uma tentativa de desligamento analógico. Uma falha de inicialização impede a criação da tarefa de áudio e mantém `identity` e `codec status` disponíveis.

## Comparação física

1. Confira a pinagem e alimentação de cada conjunto. Registre a revisão da placa e o `identity` de cada firmware. [PCM1808 + PCM5102](HYDRA_PCM1808_PCM5102_WIRING.md) · [WM8978G](HYDRA_WM8978G_WIRING.md)
2. Em cada montagem, meça MCLK/BCLK/WS e capture DAT/SDB ou DIN/DOUT. Confirme o atraso de um BCLK entre WS e o MSB, canal esquerdo quando WS está baixo, 32 clocks por slot e 24 bits válidos. Use uma entrada conhecida, com polaridade positiva e negativa em cada canal, para verificar sinal, alinhamento, canais e padding. Compare os valores com `adc`.
3. Comece pelo DAC com `hw silence`, depois `hw tone`, `hw left` e `hw right`. Em seguida valide o ADC com um sinal de linha baixo, `adc` e `hw monitor`. No WM8978, verifique também mute/unmute, as trocas de perfil, o OLED sob carga e o comportamento com o codec ausente.
4. Em `hw normal` e `src 2`, calibre o gerador ou buffer para produzir níveis comparáveis em Float32, use o mesmo preset e compare com nível de escuta igualado externamente. Rode `perf` e `bench` nas duas montagens. Registre eventuais underruns, pops, diferenças de nível ou ruído e a escuta A/B.

**READY_FOR_PHYSICAL_VALIDATION** identifica o firmware após os gates de software. A pinagem/alimentação da unidade e o ensaio de áudio permanecem **PENDING_MODULE_POWER_VERIFICATION** e **PENDING_PHYSICAL_AUDIO_TEST**.
