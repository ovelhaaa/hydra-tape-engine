#pragma once

#define HYDRA_AUDIO_CODEC_PCM 0
#define HYDRA_AUDIO_CODEC_WM8978 1

#ifndef HYDRA_AUDIO_CODEC
#define HYDRA_AUDIO_CODEC HYDRA_AUDIO_CODEC_PCM
#endif

#if HYDRA_AUDIO_CODEC != HYDRA_AUDIO_CODEC_PCM && HYDRA_AUDIO_CODEC != HYDRA_AUDIO_CODEC_WM8978
#error Invalid HYDRA_AUDIO_CODEC
#endif

#define HYDRA_AUDIO_HAS_WM8978 (HYDRA_AUDIO_CODEC == HYDRA_AUDIO_CODEC_WM8978)
#if HYDRA_AUDIO_HAS_WM8978 && !HYDRA_AUDIO_HWTEST
#error WM8978 requires the Live I2S transport and PCM24 conversion
#endif

namespace hydra { namespace hardware {
constexpr int controlSda = 1;
constexpr int controlScl = 2;
constexpr unsigned controlClock = 100000;
constexpr unsigned controlTimeoutMs = 25;
constexpr const char* backendName = HYDRA_AUDIO_HAS_WM8978 ? "WM8978" : "PCM1808+PCM5102";
}}
