# Pesquisa: vozes no nível do ElevenLabs, de graça e no PC (23/12/2026)

## Conclusão

O que as pessoas usam hoje para fugir da mensalidade do ElevenLabs são modelos de voz abertos rodando na própria placa de vídeo. Para o
Gênio foi escolhido o **Qwen3-TTS**: licença Apache-2.0 (pode monetizar), fala português, cria vozes a partir de uma **descrição** e
cabe na placa deste PC (8 GB). No teste publicado de português (MiniMax-MLS), errou 1,5% das palavras; o ElevenLabs, 1,3%.
Esse número mede se a fala sai certa, não se a voz é bonita.

| Opção | Por que sim / por que não |
|---|---|
| **Qwen3-TTS** (escolhido) | Apache-2.0, 10 idiomas, voz por descrição, placa de 8 GB |
| VoxCPM2 (reserva) | Apache-2.0, 30 idiomas, som em 48 kHz; pede uns 8 GB, no limite desta placa |
| Chatterbox | MIT, tem pacote brasileiro, mas precisa do áudio de uma pessoa como referência |
| OmniVoice (padrão do VoiceStudio) | pesos só para uso **não comercial**: não serve para canal monetizado |
| Fish Audio, Higgs, XTTS, F5 | licença com restrição comercial |
| Kokoro, Piper, edge-tts | já estavam no Gênio; leves, mas com pouca interpretação. Continuam como opção |

## O que entrou no Gênio

| Dica repetida nas fontes | Onde |
|---|---|
| Vozes criadas por descrição, sem copiar ninguém | `assets/voices/catalog.json`, `scripts/voices/` |
| Gerar, transcrever, comparar com o texto e regravar o que saiu errado | `worker/tts_studio.py` |
| Número, data, sigla e unidade por extenso antes de falar | `lib/speechText.ts` |
| Escrever para o ouvido; pontuação como direção | `voiceCraftLines` em `lib/craft.ts` |
| Pausa antes da revelação | `lib/reveal.ts` |
| Tratar a voz: graves, chiado, compressão, presença, volume igual | `lib/voiceMaster.ts` (todas as vozes) |

## A prova do sotaque (o maior problema encontrado)

O modelo fala português, mas puxa para o de **Portugal** nas vozes graves e formais, mesmo pedindo brasileiro na descrição: da primeira
leva de 26, só 7 leram à brasileira. O que resolveu:

- medir: em cada "ti/di/te/de", o reconhecedor de fonemas compara tch/dj (Brasil) com t/d (Portugal). Com vozes prontas na mesma frase, as
  3 do Brasil deram 14 a 16 e as 2 de Portugal, 0. O fonema final sozinho não serve: deu 0 até para as brasileiras;
- frase de referência coloquial ("minha gente", "de verdade", "de repente"). Descrever o sotaque em português não ajudou;
- gerar várias tomadas e só aceitar a que passa **também no narrador**: pelo menos 9 de 15.

Entraram **23 vozes**. Dante, Lívia e Sofia (suspense e conversa) ficaram de fora por não passarem. Em narrações completas, três vozes
(Heitor, Joaquim, Marina) acertaram 14 a 15 de 17. São medidas de máquina: quem decide se a voz é boa é o ouvido do dono.

Velocidade medida na RTX 3060 de 8 GB: 47 s de narração em 110 s, contando a carga dos modelos.

## Skills pesquisadas

Nenhuma foi instalada como veio: as boas dependem de chave paga. As regras úteis viraram a skill do projeto
`.claude/skills/voz-narracao/` e as instruções do roteiro, com as nossas palavras.

| Skill | Licença / custo | O que foi aproveitado |
|---|---|---|
| [openai/skills: speech](https://github.com/openai/skills) | Apache-2.0, exige chave paga | ordem fixa da direção de voz; mudar uma coisa por vez |
| curiositech: voice-audio-engineer | MIT | cadeia de tratamento e números |
| [eins78/agent-skills: text-to-speech](https://github.com/eins78/agent-skills) | MIT | reescrever → normalizar → interpretar; listas faladas |
| jarmen423: tts-script-writer | não confirmada; só a ideia | escrever para o ouvido |
| Agensi: prosody director | paga; só o resumo público | pausa antes de revelar |

## Fontes

- [QwenLM/Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) · [modelo VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) · [artigo com o teste de português](https://arxiv.org/html/2601.15621)
- [OpenBMB/VoxCPM](https://github.com/OpenBMB/VoxCPM) · [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2)
- [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox) · [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio)
- [Escolheria: alternativas grátis ao ElevenLabs](https://escolheria.com.br/alternativas-gratis-ao-elevenlabs-para-voz/) · [awesome-ai-voice](https://github.com/wildminder/awesome-ai-voice)
