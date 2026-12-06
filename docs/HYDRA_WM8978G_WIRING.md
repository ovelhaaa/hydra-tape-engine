# WM8978G / PZ-WM8978 — conexão e inspeção da placa azul

O mapeamento abaixo usa a serigrafia da placa descrita. Antes de ligar, confirme o caminho de cada pino pelo esquema da sua revisão ou por inspeção e continuidade com a placa desenergizada. Os números do chip são os do [datasheet Wolfson WM8978 Rev. 4.5](https://www.mouser.com/datasheet/2/76/WM8978_v4.5-1141768.pdf).

| Header | ESP32-S3 N16R8 | Função esperada |
| --- | --- | --- |
| DAT | GPIO17 | DACDAT (10), ESP32 → codec |
| MCK | GPIO14 | MCLK (11), ESP32 → codec |
| SCK | GPIO15 | BCLK (8), ESP32 → codec |
| SDB | GPIO18 | ADCDAT (9), codec → ESP32 |
| FSA | GPIO16 | LRC (7) / WS, ESP32 → codec |
| SDA | GPIO1 | SDIN (17), controle I²C, compartilhado com OLED |
| SCL | GPIO2 | SCLK (16), controle I²C, compartilhado com OLED |
| GND | GND | Terra comum |
| 3.3 | A determinar pela placa | Confirmar se é entrada, saída de regulador ou acesso ao rail |
| 5V | A determinar pela placa | Confirmar se é a entrada do regulador e quais circuitos alimenta |

## Alimentação e barramento

1. Oriente o conector pela serigrafia e identifique o CI, reguladores, terras e capacitores. Trace `5V` e `3.3` até os pinos ou componentes que alimentam. Confirme os pinos de alimentação do chip AVDD (31), DBVDD (14), DCVDD (13) e SPKVDD (26) e a ligação de MODE para o protocolo de dois fios.
2. Verifique se os pull-ups de SDA e SCL terminam no rail digital de 3,3 V. Com OLED e codec ligados em paralelo, meça a resistência equivalente à alimentação com o conjunto desligado. Calcule a corrente de sink e confira a subida no osciloscópio a 100 kHz. O OLED deve responder em 0x3C e o WM8978 em 0x1A de 7 bits.
3. Use uma fonte com limitação de corrente na entrada de alimentação que a inspeção confirmou. Faça a primeira energização com dados, clocks e carga analógica desconectados. Meça os rails do chip, o nível ocioso de SDA/SCL e, depois da inicialização, a estabilização de VMID. Segundo o datasheet, DCVDD e DBVDD operam entre 1,71 e 3,6 V e AVDD entre 2,5 e 3,6 V. O fabricante recomenda SPKVDD igual a AVDD no modo sem boost. Esses valores se referem aos pinos do chip. Ligue os dois pinos de alimentação apenas se o circuito revisado exigir ambos. Mantenha 5 V longe dos GPIOs.
4. Confirme orientação/direção dos sinais digitais antes de conectar o ESP32. Capture as transações com analisador lógico, incluindo probe, reset e os dois bytes de cada registrador de 9 bits. `codec status` indica ACK da inicialização e os últimos comandos com ACK no shadow map. A leitura física dos registradores não está disponível por esse barramento. A taxa reportada pelo ESP32 descreve a sua programação. Meça os clocks no header.

## Entradas e saídas

O firmware habilita somente **LOUT1/ROUT1** (volume inicial −18 dB) após estabilizar VMID, mantendo mute por software e no codec até `codec unmute`. Confirme se o conector de saída da unidade chega a LOUT1/ROUT1 e se o retorno é GND real ou referência de meia alimentação. Verifique acoplamento, DC e carga com instrumento de medição antes de usar fones ou conectar a entrada aterrada de outro equipamento. Os estágios LOUT2/ROUT2 para alto-falante e OUT3/OUT4 ficam desligados. CLI `codec shutdown` coloca o codec em mute e desliga os estágios internos antes de cortar a energia. Reinicie para reativá-lo.

A disponibilidade, a posição dos conectores e o roteamento do microfone integrado na revisão do usuário estão pendentes. Trace os capacitores de acoplamento e as resistências de polarização até o codec. No microfone, confirme o par de pinos utilizado, se a entrada é single-ended ou diferencial e se o resistor de polarização liga a MICBIAS ou a outra fonte. Em LINE, injete um sinal baixo em cada canal confirmado e verifique a correspondência pelo comando `adc`. Use o modo correspondente somente após essa identificação.

| Comando | Rota selecionada no chip |
| --- | --- |
| `codec input line aux` | AUXL/AUXR para ADC estéreo, −9 dB. Microfone e MICBIAS desligados. |
| `codec input line l2r2` | L2/R2 para ADC estéreo, −9 dB. Microfone e MICBIAS desligados. |
| `codec input mic left` | LIP/LIN no PGA esquerdo, +6 dB. Uma cápsula mono duplicada para L/R ao processar e no monitor. |
| `codec input mic right` | RIP/RIN no PGA direito, +6 dB. Uma cápsula mono duplicada para L/R ao processar e no monitor. |
| `codec input mic left bias` / `codec input mic right bias` | Mesma rota MIC, com MICBIAS ativo para circuito que usa essa polarização. |
| `codec input off` | ADCs, PGA, boost de entrada e MICBIAS desligados. |

O relatório `adc` mede os canais físicos antes da duplicação mono. Até a topologia da unidade ser confirmada, o boot mantém a entrada OFF. Use uma rota LINE no ensaio com instrumento se a inspeção confirmar que a entrada está disponível. ALC, noise gate, limiter, 3D e filtro passa-altas do ADC ficam desligados. O EQ permanece plano. Para guitarra passiva, use um buffer Hi-Z externo com acoplamento e headroom adequados ao nível de linha do codec.

O teste físico deve confirmar o mapa, alimentação, clocks, integridade PCM24, rotas analógicas e ausência de pops nas condições reais. Veja a [sequência de ensaio e rollback](HYDRA_AUDIO_BACKENDS.md).
