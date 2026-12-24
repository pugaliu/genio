---
name: voz-narracao
description: Criar, escolher, corrigir ou avaliar a voz e a narração dos vídeos do Gênio (vozes do Estúdio, texto falado, pronúncia, ritmo, volume). Use quando o pedido falar de voz robótica, narração ruim, pronúncia errada, voz nova, sotaque, velocidade, pausas ou volume da voz.
---

# Voz e narração no Gênio

Três coisas fazem a voz soar humana, nesta ordem: **o texto**, **a interpretação da voz** e **o tratamento do som**. Descubra qual falhou antes de mexer.

| O que o dono diz | Onde está o problema | Onde mexer |
|---|---|---|
| "parece robô", "sem emoção" | voz errada para o tom, ou texto escrito para ler e não para ouvir | trocar a voz no molde; `voiceCraftLines` em `lib/craft.ts` |
| "falou errado", número ou sigla estranhos | texto falado | `lib/speechText.ts` + um caso em `scripts/test-speech.ts` |
| "engoliu / inventou palavra" | geração | `worker/tts_studio.py` (GOOD_ERR, BAD_ERR, MAX_TAKES) |
| "abafada", "chiado", "volume diferente entre cenas" | tratamento | `VOICE_CHAIN` em `lib/voiceMaster.ts` |
| "sem pausa", "corrida" | pontuação do roteiro ou velocidade do molde | roteiro, `voiceRate`, campo `reveal` |

## Regras do texto (escrever para o ouvido)

1. Uma ideia por frase, 6 a 18 palavras; alterne médias e curtas. A palavra forte vai no fim.
2. Pontuação é direção: ponto fecha, vírgula respira, reticências seguram (raras). Sem travessão, parênteses ou ponto e vírgula.
3. Lista falada: diga quantos são, um item por frase, feche com uma conclusão.
4. Número, data, sigla e unidade por extenso no que é **falado**; na legenda fica o escrito. Quem converte é `speechTokens`, nunca o roteiro.
5. Uma mudança por vez: gere de novo, compare, só então mude outra coisa.

## Criar uma voz nova (nunca clonar pessoa real)

Nos comandos, `VOZ="$LOCALAPPDATA/Genio/voz"` e o Python é `$VOZ/venv/Scripts/python.exe`.

A voz nasce de uma **descrição**, nunca do áudio de alguém. Ordem da descrição, que não deve mudar entre vozes:
sotaque → sexo e idade → timbre → papel/emoção → ritmo → ênfase → qualidade da gravação. Adjetivo concreto ("grave, rouca, perto do microfone"), nunca "boa" ou "bonita".

1. Acrescente a voz em `scripts/voices/make-catalog.py` (o `refText` tem que ter o tom da voz) e rode-o.
2. `design.py <modelo VoiceDesign> $VOZ/novas 1,2,3,4,5 2 <id>`: gera e mede o sotaque; para com 2 tomadas brasileiras. O `refText` deve ser coloquial e cheio de "ti/di/te/de" ("minha gente, de repente, naquela noite…"): texto formal puxa para Portugal.
3. `accent.py` + `accent_check.py`: a mesma prova com o **narrador**. Aceite de 9 em 15 para cima. É aqui que a maioria cai.
4. `score.py` (erro de palavras) e `tract.py` (voz masculina que saiu feminina, ou o contrário).
5. `pick.py`: grava a escolhida em `assets/voices/<id>.wav`. Peça para o dono **ouvir**: nenhuma medida substitui o ouvido.

O modelo VoiceDesign (4,3 GB) só serve para criar vozes: `bash scripts/voices/download.sh Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign $VOZ/models/Qwen3-TTS-12Hz-1.7B-VoiceDesign`.

## Tratamento do som (vale para todas as vozes)

Corte de graves em 80 Hz → de-esser **antes** do compressor → compressão leve → presença perto de 3 kHz → volume igual em todas as cenas. Números em `lib/voiceMaster.ts`.

## Conferir antes de dizer que está pronto

`npm run test:speech`, uma narração de verdade pelo `worker/tts_studio.py` (olhe `erro=` e `tomada=`) e o ouvido do dono. Fontes e licenças: `docs/PESQUISA-VOZ.md`.
