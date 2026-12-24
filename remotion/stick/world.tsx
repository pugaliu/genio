// Biblioteca do palitinho — o mundo: monta a cena (cenário + personagens + objetos + efeitos + câmera) a partir
// do "stick" da cena, a cena do narrador, o relógio (HUD) e a placa das cenas de texto.
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { useCurrentFrame, useVideoConfig } from "../clock";
import { fitFont, useLayout } from "../common";
import type { RenderScene, StickScene, VideoProps } from "../types";
import { BANG, GROUND, H, HAND, HEAD_R, INK, W, ZINK, sin, type Body, type Time } from "./core";
import { heroPose } from "./actions";
import { BoilFilter, Drawings } from "./drawings";
import { blendBody, enterFrom, heroBody, sinceHit, walkSpeed, zombieBody } from "./motion";
import { HANDS_BUSY, ToolBack, ToolFront } from "./tools";
import { Figure, faceFor, type Face } from "./figure";
import { Backpack, Bat, Bush, Car, Crate, Flashlight, HandItem } from "./objects";
import { Backdrop, isIndoor } from "./settings";
import { PlaceBackdrop, placeDark, PlaceFront, placeAir, placeHasCars, placeIndoor } from "./places";
import { FallingThings, SecondMoon, SkyEyes } from "./odd";
import { SKY } from "./sky";
import { HeadAccessory, Scarecrow, ThreatFigure, heroLook } from "./characters";
import { Ambient, Bubble, Burst, Confetti, DustKick, FlashbackOverlay, Rain } from "./effects";
import { ActionEffect, CustomCharacter, CustomObject, customPose, pieceOf } from "./custom";
import type { ObjetoPiece } from "./pieces";
import { solve } from "./core";
import { cartoonAmount, squashAt, squashBody } from "./cartoon";
import { EASE, spring } from "../ease";
import { NoirDefs, noirDrawings, NoirLight, NoirRain, NoirVignette } from "./noir";
import { InkFigure, InkHead } from "./cine/ink";
import { CineDefs, CineLight, CineVignette, FootShadow } from "./cine/light";
import { defaultWear, type CinePalette } from "./cine/look";

const Zed: React.FC<{ b: Body; dir: number; t: number; pal?: CinePalette; opacity?: number }> = ({ b, dir, t, pal, opacity }) =>
  pal ? <InkFigure b={b} dir={dir} face="zumbi" look={null} wear={{ outfit: "camisa", color: "verde" }} t={t} pal={pal} dim={0.25} headFill="#4f6b4a" /> : <Figure b={b} dir={dir} color={ZINK} headFill="#9fc495" face="zumbi" t={t} opacity={opacity} />;

export const DEFAULT_STICK: StickScene = { setting: "rua", action: "parado", time: "manha", zombies: 0, props: [], mood: "calmo" };

export const StickWorld: React.FC<{ scene: RenderScene; s: StickScene; dyn?: number; noir?: boolean; /** direção de cinema (stick/cine): plano geral ou médio e quanto dele já passou (0 a 1) */ cine?: { pal: CinePalette; medium: boolean; k: number } }> = ({ scene, s: s0, dyn = 0, noir = false, cine }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const t = frame / fps;
  const dur = scene.durationInFrames / fps;
  // peças novas da biblioteca (Fase 24): cenário, ação, ameaça, companheiro e objetos criados pelo Claude
  const customSetting = pieceOf(s0.pieces, s0.extra?.setting, "cenario");
  const customAction = pieceOf(s0.pieces, s0.extra?.action, "acao");
  const customThreat = pieceOf(s0.pieces, s0.extra?.threat, "personagem");
  const companion = pieceOf(s0.pieces, s0.extra?.companion, "personagem");
  const customProps = (s0.extra?.props ?? []).map((id) => pieceOf(s0.pieces, id, "objeto")).filter((p): p is ObjetoPiece => !!p);
  // a ação nova usa o deslocamento de uma ação pronta (parado/andar/correr) e as próprias poses
  const s: StickScene = customAction ? { ...s0, action: customAction.move === "correr" ? "correr" : customAction.move === "andar" ? "andar" : "parado" } : s0;
  // lugar com variação (remotion/stick/places); a peça de cenário criada pelo Claude tem preferência
  const place = customSetting ? null : (s.backdrop ?? null);
  const air = place ? placeAir(place, s.setting) : s.setting;
  const outdoor = place ? !placeIndoor(place) : !isIndoor(s.setting, customSetting);
  const darkPlace = !!place && placeDark(place);
  const threat = s.threat ?? "zumbi";
  const running = s.action === "correr" || s.action === "fugir";
  const driving = s.action === "dirigir";
  const night = s.time === "noite";

  // posição do boneco
  // Quem anda vai na velocidade do próprio passo (o pé não escorrega): atravessa a tela e, se a cena for longa,
  // o cenário passa a correr junto (ao ar livre) ou o boneco para e respira (lugar fechado).
  let heroX = 860;
  let scroll = driving ? 30 * 30 * t : 0; // o chão anda 1,2 × scroll (settings/index.tsx)
  let mt = t; // tempo do movimento
  let arrived = 0; // 0 = andando, 1 = parado no fim do caminho
  const step = customAction ? 0 : walkSpeed(s.action);
  if (running) {
    heroX = 1020;
    mt = t * 1.35;
    scroll = (step || 410) * 1.35 * t / 1.2;
  } else if (step) {
    const rate = s.action === "andar" || s.action === "marchar" ? 1.12 : 1;
    const v = step * rate;
    const total = v * dur;
    const x0 = Math.max(460, 860 - total / 2);
    const room = 1250 - x0;
    mt = t * rate;
    if (total <= room || !outdoor) {
      heroX = x0 + Math.min(room, v * t);
      arrived = Math.max(0, Math.min(1, (v * t - room) / (v * 0.35) + 1));
    } else {
      heroX = x0 + (room * t) / dur;
      scroll = ((v - room / dur) * t) / 1.2;
    }
  } else if (customAction?.move === "andar") heroX = interpolate(t, [0, dur], [460, 1250]);
  else if (s.action === "esconder" || s.action === "espiar") heroX = 760;
  else if (s.action === "barricar") heroX = outdoor ? 860 : 1120;
  const dir = 1;
  const placeX = heroX; // lugar da ação (o corpo pode balançar em volta)
  let body = customAction ? solve(customPose(customAction, t), heroX, dir) : heroBody(s.action, mt, heroX, dir);
  if (arrived > 0) body = blendBody(body, heroBody("parado", t, heroX, dir), arrived);
  if (!step) body = enterFrom(s0.from, body, t, heroX, dir);
  // preparação e impacto de desenho animado (agacha antes de pular, estica no ar, amassa ao pousar)
  if (dyn > 0 && !step && !driving) body = squashBody(body, squashAt(s.action, t, (q) => (customAction ? solve(customPose(customAction, Math.max(0, q)), heroX, dir) : heroBody(s.action, Math.max(0, q), heroX, dir)), cartoonAmount(dyn, s.mood)), heroX);
  // deitado: na cama (quarto/hospital) ou no chão; "acordar" levanta da cama até ficar em pé ao lado
  const bed = place && !["quarto", "hospital"].includes(place.place) ? null : s.setting === "quarto" ? { x: 450, y: GROUND - 170 } : s.setting === "hospital" ? { x: 470, y: GROUND - 150 } : null;
  let rot = 0;
  let lieDx = 0;
  let lieDy = 0;
  if (s.action === "dormir" || (s.action === "acordar" && bed)) {
    if (bed) heroX = s.action === "acordar" ? 760 : bed.x;
    body = solve(heroPose("parado", t), heroX, dir, GROUND);
    const k = s.action === "acordar" ? interpolate(t, [0.6, Math.min(3.2, dur * 0.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
    const restX = bed ? bed.x : heroX;
    const restY = bed ? bed.y - 14 : GROUND - 16;
    rot = -90 * (1 - k);
    lieDx = (restX - body.hip[0]) * (1 - k);
    lieDy = (restY - body.hip[1]) * (1 - k);
  }
  // estranhezas da cena (2ª parte do mundo estranho): entram com mola depois que o espectador já viu o normal
  const odd = new Set((s.odd ?? []).slice(0, 2));
  const oddIn = spring(t - 0.35);
  const heroScale = odd.has("gigante") ? 1 + 0.95 * oddIn : odd.has("minusculo") ? 1 - 0.62 * Math.min(1, oddIn) : 1;
  const floatY = odd.has("nas_alturas") && outdoor ? -90 + sin(t * 1.3) * 22 : odd.has("flutuando") ? -(120 * Math.min(1, t / 1.6) + sin(t * 1.4) * 16) : 0;
  if (odd.has("cabeca_solta") && !rot) body = { ...body, head: [body.head[0] + sin(t * 1.3) * 10, body.head[1] - 78 * oddIn - sin(t * 2.1) * 10] };
  const flip = odd.has("cabeca_para_baixo") ? 180 * interpolate(t, [0.35, 1.25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.travel }) : 0;
  const hue = odd.has("cores_trocadas") && !noir ? interpolate(t, [0.2, 1.2], [0, 165], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) + sin(t) * 12 : 0;
  // nas alturas: o cenário desce e ele paira
  const high = odd.has("nas_alturas") && outdoor ? interpolate(t, [0, 0.9], [330, 560], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter }) : 0;
  const inHero = (p: [number, number]): [number, number] => [placeX + (p[0] - placeX) * heroScale, GROUND + (p[1] - GROUND) * heroScale + floatY];
  // golpe do taco (as batidas vêm do movimento capturado)
  const hit = customAction ? null : sinceHit(s.action, t);

  // zumbis (dentro de casa, só aparecem "dentro" quando a ação é com eles; senão, lá fora, pela janela)
  const zombiesOutside = !outdoor && !["lutar", "esconder", "espiar", "fugir", "correr", "procurar", "cair"].includes(s.action);
  const nz = zombiesOutside ? 0 : Math.max(0, Math.min(6, Math.round(s.zombies)));
  const nzWindow = zombiesOutside ? Math.max(0, Math.min(6, Math.round(s.zombies))) : 0;
  const zombies = Array.from({ length: nz }, (_, i) => {
    const depth = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.86 : 0.93;
    let zx: number;
    const attacking = s.action === "lutar" && i === 0;
    if (running) zx = heroX - 420 - i * 180 + sin(t * 2 + i) * 30 - interpolate(t, [0, dur], [0, 120]);
    else if (s.action === "lutar") zx = i === 0 ? heroX + 300 + (hit !== null && hit < 0.3 ? 40 * (1 - hit / 0.3) : 0) : heroX + 470 + i * 160;
    else if (s.action === "esconder" || s.action === "espiar") zx = interpolate(t, [0, dur], [1700 + i * 160, 1080 + i * 160]);
    else if (s.action === "dirigir") zx = 1900 + i * 200 - 900 * t;
    else zx = Math.max(heroX + 320 + i * 150, 1780 + i * 170 - t * 55);
    return { zx, depth, attacking, phase: i * 1.7 };
  });

  // câmera: aproxima devagar; treme no pânico
  // movimento (Fase 24): a câmera chega mais perto no começo e assenta, passeia devagar, balança na corrida
  const k = Math.max(0, Math.min(3, dyn)) / 3;
  const zoom = cine ? (cine.medium ? (vertical ? 1.42 : 1.86) : 1.02) * (1 + 0.055 * cine.k) :
    interpolate(frame, [0, scene.durationInFrames], [1, 1.07 + 0.05 * k]) +
    (k ? interpolate(frame, [0, 20], [0.07 * k, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter }) : 0);
  const shake = s.mood === "panico" || s.action === "assustado" ? [sin(frame * 1.9) * 7, sin(frame * 2.3) * 5] : [0, 0];
  const drift = k ? [sin(t * 0.45 + scene.index) * 14 * k, (running ? Math.abs(sin(t * 13)) * 6 : sin(t * 0.6) * 4) * k] : [0, 0];
  const tilt = k ? sin(t * 0.33 + scene.index * 1.3) * 0.5 * k : 0;
  const focusX = rot ? heroX : body.hip[0];
  const camera = `translate(${focusX} ${GROUND - 200}) scale(${zoom})${tilt ? ` rotate(${tilt.toFixed(3)})` : ""} translate(${-focusX + shake[0] + drift[0]} ${-(GROUND - 200) + shake[1] + drift[1]})`;

  const cover = s.action === "esconder" || s.action === "espiar";
  const coverX = heroX + 150;
  const drawings = noir ? noirDrawings(s0.drawings ?? []) : (s0.drawings ?? []);
  const back = cine ? "url(#cine-back)" : noir ? "url(#noir-back)" : undefined; // visual noir: cenário em cinza chapado…
  const cut = noir ? "url(#noir-cut)" : undefined; // …e personagens recortados com borda branca
  const busy = !customAction && HANDS_BUSY.includes(s.action);
  const handDrawing = (!busy || (!!cine && s.action === "carregar" && !customAction)) && !rot && drawings.some((d) => d.place === "mao");
  const lookBack = s.action === "fugir" && sin(t * 1.7) > 0.45;
  const has = (p: string) => s.props.includes(p as never);
  const handProp = customProps.find((p) => p.place === "mao") ?? null;
  const holding = handProp || handDrawing ? null : s.action === "barricar" ? "martelo" : s.action === "comer" ? "comida" : s.action === "procurar" && has("mapa") ? "mapa" : has("radio") && s.action === "falar" ? "radio" : has("garrafa") && s.action === "parado" ? "garrafa" : null;
  const showBat = has("taco") && !handProp && !handDrawing && !rot && !busy;
  const showLight = has("lanterna") && !handDrawing && !busy && !rot && !holding && !showBat;

  // batida do taco
  const pow = (s.action === "lutar" || s.action === "chutar") && hit !== null ? interpolate(hit, [0, 0.07, 0.24], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;

  // vertical: janela de ~860 px do mundo que segue o boneco (o céu continua para cima)
  const VW = 880;
  const VH = (VW * 1920) / 1080;
  const lying = (s.action === "dormir" || s.action === "acordar") && bed;
  const camX = Math.max(VW / 2, Math.min(W - VW / 2, lying ? bed.x + 120 : (rot ? heroX : body.hip[0]) + (running ? -120 : 60)));
  const viewBox = vertical ? `${camX - VW / 2} ${H + 70 - VH} ${VW} ${VH}` : `0 0 ${W} ${H}`;
  const viewMin = vertical ? camX - VW / 2 + 24 : 40;
  const viewMax = vertical ? camX + VW / 2 - 24 : W - 40;
  const say = s.say?.trim() ?? "";
  // de tinta (direção de cinema) ou o boneco de traço de sempre
  const person = (b: Body, face: Face, o: { look?: string; wear?: StickScene["wear"]; t?: number; dir?: number; look2?: number; dim?: number; seed?: number; halo?: boolean }) =>
    cine ? (
      <InkFigure b={b} dir={o.dir ?? dir} look2={o.look2} face={face} look={heroLook(o.look)} wear={o.wear ?? defaultWear(heroLook(o.look), cine.pal)} t={o.t ?? t} pal={cine.pal} dim={o.dim} seed={o.seed ?? 0} />
    ) : (
      <Figure b={b} dir={o.dir ?? dir} look2={o.look2} face={face} look={heroLook(o.look)} t={o.t ?? t} halo={o.halo} />
    );
  // quem mais está na cena (direção de cinema): o parceiro, de frente para ele, e os figurantes ao fundo
  const still = !!cine && !running && !driving && !rot && !scroll;
  const onLeft = busy || drawings.some((d) => d.place === "chao") || heroX > 1250;
  const partnerX = heroX + (onLeft ? -250 : 260);
  const partnerDir = onLeft ? 1 : -1;
  const sayAppear = interpolate(frame, [12, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <svg width="100%" height="100%" viewBox={viewBox} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, filter: [s.mood === "triste" ? "saturate(0.6)" : "", hue ? `hue-rotate(${hue.toFixed(1)}deg)` : ""].join(" ").trim() || undefined }}>
      {noir && <NoirDefs time={s.time} />}
      {cine && <CineDefs pal={cine.pal} time={s.time} />}
      {drawings.length > 0 && (
        <defs>
          <BoilFilter t={t} />
        </defs>
      )}
      <g transform={flip ? `rotate(${flip.toFixed(2)} ${vertical ? camX : W / 2} ${vertical ? H + 70 - VH / 2 : H / 2}) ${camera}` : camera}>
        <g filter={back}>
        {high > 0 && <rect x={-W} y={-1400} width={W * 3} height={2400} fill={SKY[s.time][0]} />}
        <g transform={high ? `translate(${W / 2} ${GROUND + high * 0.35}) scale(0.62) translate(${-W / 2} ${-GROUND})` : undefined}>
          {place ? <PlaceBackdrop b={place} time={s.time} f={frame} scroll={scroll} needWindow={!outdoor && (nzWindow > 0 || s.action === "barricar")} bed={!!bed} /> : <Backdrop setting={s.setting} time={s.time} f={frame} scroll={scroll} custom={customSetting} />}
        </g>
        {odd.has("duas_luas") && outdoor && <SecondMoon x={(viewMin + viewMax) / 2 - (viewMax - viewMin) * 0.22} y={vertical ? 40 : 230} t={t} />}
        {odd.has("olhos_no_ceu") && <SkyEyes min={viewMin} max={viewMax} top={vertical ? -330 : 60} vertical={vertical} t={t} hx={inHero(body.head)[0]} />}
        {customProps
          .filter((p) => p.place === "fundo" || p.place === "ceu")
          .map((p, i) => (p.place === "ceu" ? <CustomObject key={p.id} piece={p} x={1400 - i * 420} y={300} t={t} night={night} /> : <CustomObject key={p.id} piece={p} x={1560 - i * 320} y={GROUND - 50} s={0.75} t={t} night={night} />))}
        </g>
        {noir && <NoirLight x={rot ? heroX : body.hip[0]} outdoor={outdoor} t={t} body={rot || driving || floatY ? null : body} dir={dir} />}
        {cine && <CineLight x={rot ? heroX : body.hip[0]} cone={!outdoor || night} t={t} />}
        <g filter={drawings.some((d) => d.place === "ceu" || d.place === "fundo") ? cut : undefined}>
        <Drawings list={drawings} place="ceu" t={t} baseX={0} scroll={scroll} morning={s.time === "manha" || s.time === "amanhecer"} />
        <Drawings list={drawings} place="fundo" t={t} baseX={0} scroll={scroll} />
        </g>
        {k > 0 && air && !((noir || cine) && outdoor) && <Ambient setting={air} outdoor={outdoor} night={night} f={frame} amount={k} layer="back" />}
        {/* zumbis lá fora, vistos pela janela */}
        {nzWindow > 0 && (
          <g filter={back}>
            <defs>
              <clipPath id="winclip">
                <rect x={1245} y={175} width={450} height={330} />
              </clipPath>
            </defs>
            <g clipPath="url(#winclip)">
              {Array.from({ length: nzWindow }, (_, i) => {
                const zx = 1270 + ((i * 97 + t * (14 + i * 3)) % 430);
                return (
                  <g key={`zw${i}`} transform={`translate(${zx} 540) scale(0.42) translate(${-zx} ${-GROUND})`}>
                    {threat === "zumbi" && !customThreat ? (
                      <Zed b={zombieBody(t, i * 1.3, false, zx, i % 2 ? 1 : -1)} dir={i % 2 ? 1 : -1} t={t} pal={cine?.pal} />
                    ) : (
                      customThreat ? <CustomCharacter piece={customThreat} x={zx} ground={GROUND} t={t} phase={i * 1.3} depth={1} dir={i % 2 ? 1 : -1} night={night} /> : <ThreatFigure kind={threat} x={zx} ground={GROUND} t={t} phase={i * 1.3} depth={1} dir={i % 2 ? 1 : -1} />
                    )}
                  </g>
                );
              })}
            </g>
            {s.action === "barricar" && <Burst x={1470} y={150} text="BAM!" k={interpolate((t % 1.1) / 1.1, [0.1, 0.2, 0.45], [0, 0.55, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color="#c8ffa8" />}
          </g>
        )}
        <g filter={cut}>
        {/* carro (cenário ou dirigindo) */}
        {has("carro") && !driving && outdoor && <Car x={running ? 1500 - (scroll % 2600) : 1450} wreck={s.mood !== "triunfo"} color="#c0504d" />}
        {/* zumbis atrás */}
        {zombies
          .filter((z) => z.depth < 1)
          .map((z, i) => (
            <g key={`zb${i}`} transform={`translate(${z.zx} ${GROUND}) scale(${z.depth}) translate(${-z.zx} ${-GROUND - 40})`}>
              {threat === "zumbi" && !customThreat ? (
                <Zed b={zombieBody(t, z.phase, z.attacking, z.zx, -1)} dir={-1} t={t} pal={cine?.pal} opacity={0.9} />
              ) : (
                customThreat ? <CustomCharacter piece={customThreat} x={z.zx} ground={GROUND + 40} t={t} phase={z.phase} depth={1} dir={-1} night={night} /> : <ThreatFigure kind={threat} x={z.zx} ground={GROUND + 40} t={t} phase={z.phase} depth={1} dir={-1} />
              )}
            </g>
          ))}
        {/* objetos novos no chão e o companheiro (peças da biblioteca) */}
        {customProps
          .filter((p) => p.place === "chao")
          .map((p, i) => (
            <CustomObject key={p.id} piece={p} x={heroX + (heroX > 1300 ? -260 - i * 170 : 260 + i * 170)} y={GROUND} t={t} night={night} />
          ))}
        <g transform={floatY ? `translate(0 ${(floatY * 0.7 + sin(t * 1.9) * 14).toFixed(1)})` : undefined}>
        <Drawings list={drawings} place="chao" t={t} baseX={vertical && !running && !scroll ? (busy ? body.hip[0] - 370 : step ? viewMax - 330 : placeX + 150) : step ? 1330 : placeX + (busy ? 420 : 190)} scroll={running || (step && scroll) ? scroll : 0} />
        </g>
        {odd.has("clones") && !driving && !rot &&
          [-330, 300, -190, 170, -480, 460].map((dx, i) => {
            const pop = spring(t - 0.35 - i * 0.2);
            const cs = 0.9 - Math.floor(i / 2) * 0.06;
            return pop > 0 && (
              <g key={`cl${i}`} transform={`translate(${placeX + dx} ${GROUND - 26 - (i % 3) * 14}) scale(${cs * pop}) translate(${-placeX} ${-GROUND})`}>
                {person(body, faceFor(s.action, s.mood), { look: s.look, wear: s.wear, t: t + i * 0.7, seed: i + 1, halo: ((night && outdoor) || darkPlace) && !noir })}
              </g>
            );
          })}
        {still &&
          Array.from({ length: Math.max(0, Math.min(8, s.crowd ?? 0)) }, (_, i) => {
            const looks = ["mulher", "bone", "idoso", "homem", "menina", "chapeu"] as const;
            const wearOf = ["laranja", "roxo", "cinza", "turquesa", "amarelo", "marrom", "verde", "azul"] as const;
            const x = heroX + [-170, 180, -330, 350, -490, 520, -640, 670][i] + (i % 3) * 14;
            const look = looks[(i + scene.index) % looks.length];
            const d = x > heroX ? -1 : 1;
            return (
              <g key={`cr${i}`} transform={`translate(${x} ${GROUND - 34 - (i % 2) * 12}) scale(${0.84 - (i % 2) * 0.05}) translate(${-x} ${-GROUND})`}>
                <FootShadow x={x} />
                {person(heroBody("parado", t + i * 1.9, x, d), "neutro", { look, wear: { outfit: (["camisa", "moletom", "xadrez", "casaco"] as const)[i % 4], color: wearOf[(i + scene.index) % 8] }, dir: d, dim: 0.34, seed: i + 3 })}
              </g>
            );
          })}
        {still && s.partner && (
          <g>
            <FootShadow x={partnerX} />
            {person(heroBody(s.partner.action ?? "parado", t + 0.8, partnerX, partnerDir), faceFor(s.partner.action ?? "parado", s.mood), { look: s.partner.look, wear: s.partner.wear, dir: partnerDir, seed: 5 })}
          </g>
        )}
        {cine && !driving && !rot && !floatY && <FootShadow x={body.hip[0]} />}
        {companion && <CustomCharacter piece={companion} x={heroX > 700 ? heroX - 250 : heroX + 260} ground={GROUND} t={t} phase={0.7} depth={0.95} dir={1} night={night} />}
        <g transform={heroScale !== 1 || floatY ? `translate(${placeX} ${(GROUND + floatY).toFixed(1)}) rotate(${floatY ? (sin(t * 0.9) * 7).toFixed(2) : 0}) scale(${heroScale.toFixed(4)}) translate(${-placeX} ${-GROUND})` : undefined}>
        {!rot && !customAction && <ToolBack action={s.action} b={body} x={placeX} t={t} paper={!!cine && !/escola|universidade/.test(place?.place ?? s.setting)} old={place?.old} />}
        {k > 0 && running && <DustKick x={body.lf[0]} y={GROUND} t={t} />}
        {/* boneco */}
        {driving ? (
          <g>
            <Car x={900} color="#3f7fd9" wheelSpin={frame * 25} />
            {cine ? (
              <g transform={`translate(930 ${GROUND - 245})`}>
                <InkHead face={faceFor(s.action, s.mood)} look={heroLook(s.look)} wear={s.wear ?? defaultWear(heroLook(s.look), cine.pal)} t={t} pal={cine.pal} />
              </g>
            ) : (
              <>
                <circle cx={930} cy={GROUND - 245} r={HEAD_R} fill="#fff" stroke={INK} strokeWidth={7} />
                <HeadAccessory hx={930} hy={GROUND - 245} dir={1} look={heroLook(s.look)} r={HEAD_R} />
                <circle cx={942} cy={GROUND - 250} r={4.5} fill={INK} />
                <circle cx={962} cy={GROUND - 250} r={4.5} fill={INK} />
              </>
            )}
          </g>
        ) : (
          <g
            transform={
              rot ? `translate(${lieDx} ${lieDy}) rotate(${rot} ${body.hip[0]} ${body.hip[1]})` : undefined
            }
          >
            {has("mochila") && <Backpack b={body} dir={dir} />}
            {person(body, customAction ? customAction.face : faceFor(s.action, s.mood), { look: s.look, wear: s.wear, look2: lookBack ? -1 : undefined, seed: scene.index, halo: ((night && outdoor) || darkPlace) && !noir })}
            {showBat && <Bat b={body} />}
            {showLight && <Flashlight b={body} dir={dir} night={night || s.setting === "abrigo"} />}
            {holding && <HandItem b={body} kind={holding} />}
            {handProp && <CustomObject piece={handProp} x={body.rh[0]} y={body.rh[1]} t={t} night={night} />}
            {handDrawing && <Drawings list={busy ? drawings.map((d) => ({ ...d, at: undefined })) : drawings} place="mao" t={t} baseX={0} scroll={0} body={body} dir={dir} />}
            {!rot && !customAction && <ToolFront action={s.action} held={handDrawing} old={place?.old} b={body} dir={dir} x={placeX} t={t} />}
          </g>
        )}
        </g>
        {odd.has("chuva_de_coisas") && <FallingThings min={viewMin} max={viewMax} top={vertical ? -420 : -80} t={t} drawings={drawings} />}
        {s.action === "barricar" && (
          <g stroke={INK} strokeWidth={6}>
            {[0, 1, 2].map((i) => {
              const k = interpolate(t, [i * 1.2 + 0.3, i * 1.2 + 0.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              const bx = outdoor ? heroX + 170 : 1240;
              const byy = outdoor ? GROUND - 330 + i * 90 : 200 + i * 110;
              return <rect key={i} x={bx - 20} y={byy} width={outdoor ? 260 : 500} height={46} fill="#b98a52" transform={`rotate(${(i - 1) * 7} ${bx + 120} ${byy})`} opacity={k} />;
            })}
          </g>
        )}
        {cover && (["floresta", "praia", "milharal", "fazenda"].includes(s.setting) ? <Bush x={coverX} /> : outdoor && (!place || placeHasCars(place)) ? <Car x={coverX + 60} wreck color="#8a8f99" /> : <Crate x={coverX} />)}
        {/* zumbis na frente */}
        {zombies
          .filter((z) => z.depth === 1)
          .map((z, i) => (
            threat === "zumbi" && !customThreat ? (
              <Zed key={`zf${i}`} b={zombieBody(t, z.phase, z.attacking, z.zx, -1)} dir={-1} t={t} pal={cine?.pal} />
            ) : (
              customThreat ? <CustomCharacter key={`zf${i}`} piece={customThreat} x={z.zx} ground={GROUND} t={t} phase={z.phase} depth={1} dir={-1} night={night} /> : <ThreatFigure key={`zf${i}`} kind={threat} x={z.zx} ground={GROUND} t={t} phase={z.phase} depth={1} dir={-1} />
            )
          ))}
        {/* efeitos */}
        {pow > 0 && !cine && <Burst x={heroX + 220} y={GROUND - (s.action === "chutar" ? 190 : 330)} text="POW!" k={pow} />}
        {s.action === "assustado" && !cine && <Burst x={body.head[0] - 120} y={body.head[1] - 40} text="!" k={interpolate(frame, [4, 12], [0, 0.7], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color={noir ? "#f1eee6" : "#ff6b6b"} />}
        {s.action === "barricar" && <Burst x={heroX + 120} y={GROUND - 420} text="TOC!" k={interpolate((t % 0.5) / 0.5, [0.55, 0.65, 0.95], [0, 0.6, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color="#fff3b0" />}
        {s.action === "pensar" && !cine && (
          <g>
            <circle cx={body.head[0] + 70} cy={body.head[1] - 70} r={12} fill="#fff" stroke={INK} strokeWidth={4} />
            <circle cx={body.head[0] + 100} cy={body.head[1] - 120} r={44} fill="#fff" stroke={INK} strokeWidth={5} />
            <text x={body.head[0] + 100} y={body.head[1] - 102} textAnchor="middle" fontFamily={BANG} fontSize={58} fill={INK}>
              ?
            </text>
          </g>
        )}
        {s.action === "dormir" &&
          [0, 1, 2].map((i) => {
            const k = ((t + i * 0.7) % 2.1) / 2.1;
            return (
              <text key={i} x={(bed ? bed.x - 170 : heroX - 150) + k * 60} y={(bed ? bed.y : GROUND) - 70 - k * 160} fontFamily={BANG} fontSize={40 + k * 30} fill={INK} opacity={1 - k}>
                Z
              </text>
            );
          })}
        {s.action === "cair" && !customAction && t > 0.8 && t < 1.8 && (
          <g fill="rgba(160,140,120,0.6)">
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={body.hip[0] - 150 + i * 70} cy={GROUND - 20} r={interpolate(t, [0.8, 1.8], [10, 40]) - i * 4} />
            ))}
          </g>
        )}
        {customAction && !rot && <ActionEffect kind={customAction.effect} x={body.head[0]} y={body.head[1]} t={t} />}
        {say && !rot && !driving && !flip && <Bubble x={inHero(body.head)[0]} y={inHero([body.head[0], body.head[1] - HEAD_R])[1]} text={say} appear={sayAppear} minX={viewMin} maxX={viewMax} />}
        </g>
      </g>
      {place && (
        <g filter={back}>
          <PlaceFront b={place} f={frame} scroll={scroll} weather={!((noir || cine) && (place.weather === "chuva" || place.weather === "tempestade"))} />
        </g>
      )}
      {k > 0 && air && !noir && !cine && <Ambient setting={air} outdoor={outdoor} night={night} f={frame} amount={k} layer="front" />}
      {cine ? outdoor && (place?.weather === "chuva" || place?.weather === "tempestade" || s.mood === "triste") && <NoirRain f={frame} tall={vertical} /> : noir ? outdoor && (place?.weather === "chuva" || place?.weather === "tempestade" || s.time === "noite" || s.mood === "triste" || s.mood === "tenso") && <NoirRain f={frame} tall={vertical} /> : s.mood === "triste" && (!place || (outdoor && !place.weather)) && <Rain f={frame} />}
      {!noir && !(cine && cine.pal.id !== "torto") && (s.mood === "triunfo" || s.action === "comemorar") && <Confetti f={frame} />}
      {/* vinheta */}
      <defs>
        <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.6" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor={noir ? "rgba(0,0,0,0)" : s.mood === "panico" ? `rgba(140,0,0,${0.45 + sin(frame / 4) * 0.12})` : s.mood === "tenso" ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.28)"} />
        </radialGradient>
      </defs>
      {cine ? <CineVignette pal={cine.pal} x={heroX} strong={s.mood === "panico" || s.mood === "tenso"} /> : <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#vig)" />}
      {noir && <NoirVignette x={rot ? heroX : body.hip[0]} panic={s.mood === "panico" || s.mood === "tenso"} />}
    </svg>
  );
};

const TIME_LABEL: Record<Time, string> = { amanhecer: "AMANHECER", manha: "MANHÃ", tarde: "TARDE", entardecer: "FIM DE TARDE", noite: "NOITE" };

const Hud: React.FC<{ s: StickScene; dyn?: number }> = ({ s, dyn = 0 }) => {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const night = s.time === "noite";
  // movimento (Fase 24): o relógio desce de cima com um quique
  const drop = dyn > 0 ? interpolate(frame, [2, 10, 14, 18], [-150, 10, -4, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  return (
    <div
      style={{
        ...(drop ? { transform: `translateY(${drop.toFixed(2)}px)` } : {}),
        position: "absolute",
        left: vertical ? 40 : 48,
        top: vertical ? 120 : 40,
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "10px 22px 8px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.92)",
        border: `5px solid ${INK}`,
        fontFamily: BANG,
        fontSize: 40,
        color: INK,
        letterSpacing: 2,
        boxShadow: "0 6px 0 rgba(0,0,0,0.25)",
      }}
    >
      <span style={{ fontSize: 36 }}>{night ? "🌙" : "☀️"}</span>
      {s.label ? `${s.label.toUpperCase()}${s.clock ? ` · ${s.clock}` : ""}` : s.clock ? s.clock : TIME_LABEL[s.time]}
    </div>
  );
};

/** Outros tipos de cena (texto) no estilo palitinho: placa de madeira sobre um cenário calmo. */
const Sign: React.FC<{ scene: RenderScene; dyn?: number }> = ({ scene, dyn = 0 }) => {
  const frame = useCurrentFrame();
  const v = scene.visual;
  // movimento (Fase 24): a placa cai balançando e fica oscilando de leve
  const swing = dyn > 0 ? interpolate(frame, [0, 8, 14, 20], [-14, 4, -3, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) + Math.sin(frame / 14) * 0.8 : 0;
  const fall = dyn > 0 ? interpolate(frame, [0, 8, 12, 16], [-700, 20, -8, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const text = v.heading || v.quoteText || v.statValue || scene.chapterTitle;
  const sub = v.items?.join(" • ") || v.statLabel || (v.quoteAuthor ? `— ${v.quoteAuthor}` : "");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#c8955a", border: `8px solid ${INK}`, borderRadius: 18, padding: "40px 70px", maxWidth: "80%", transform: dyn > 0 ? `translateY(${fall.toFixed(2)}px) rotate(${(-2 + swing).toFixed(3)}deg)` : "rotate(-2deg)", boxShadow: "0 14px 0 rgba(0,0,0,0.3)" }}>
        <div style={{ fontFamily: BANG, fontSize: fitFont(text, 120, 60, 18), color: INK, textAlign: "center", letterSpacing: 2 }}>{text}</div>
        {sub && <div style={{ fontFamily: HAND, fontSize: 48, color: INK, textAlign: "center", marginTop: 10 }}>{sub}</div>}
      </div>
    </AbsoluteFill>
  );
};

/** Cena do NARRADOR: o Espantalho no milharal, falando com o público (boca mexe enquanto há narração). */
const NarratorScene: React.FC<{ scene: RenderScene; s: StickScene; dyn?: number }> = ({ scene, s, dyn = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const t = frame / fps;
  const talking = frame < scene.speechFrames;
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1, 1.08]);
  const time = s.time === "manha" || s.time === "tarde" ? "entardecer" : s.time;
  return (
    <svg width="100%" height="100%" viewBox={vertical ? `520 ${H + 70 - 1564} 880 1564` : `0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
      <g transform={`translate(960 ${GROUND - 300}) scale(${zoom}) translate(-960 ${-(GROUND - 300)})`}>
        {s.backdrop ? <PlaceBackdrop b={s.backdrop} time={time} f={frame} scroll={0} /> : <Backdrop setting="milharal" time={time} f={frame} scroll={0} />}
        <Scarecrow x={960} ground={GROUND - 20} scale={1.05} t={t} talking={talking} crows={2} />
        {Array.from({ length: 3 }, (_, i) => (
          <g key={i} transform={`translate(${((frame * (2 + i) + i * 600) % 2400) - 200} ${160 + i * 70})`}>
            <path d={`M-20 0 q 10 ${-10 - Math.sin(t * 12 + i) * 8} 20 0 q 10 ${-10 - Math.sin(t * 12 + i) * 8} 20 0`} stroke="#111" strokeWidth={5} fill="none" />
          </g>
        ))}
      </g>
      {dyn > 0 && <Ambient setting="milharal" outdoor night={time === "noite"} f={frame} amount={Math.min(3, dyn) / 3} layer="front" />}
      <defs>
        <radialGradient id="nvig" cx="0.5" cy="0.45" r="0.7">
          <stop offset="0.55" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor="rgba(0,0,10,0.6)" />
        </radialGradient>
      </defs>
      <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#nvig)" />
    </svg>
  );
};

export const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  const s = scene.visual.stick ?? null;
  const dyn = video.edit?.dynamics ?? 0; // movimento extra (Fase 24); ausente = como antes
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  if (s?.narrator)
    return (
      <AbsoluteFill style={{ background: "#141a33" }}>
        <NarratorScene scene={scene} s={s} dyn={dyn} />
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ background: "#9fd3ff" }}>
      <AbsoluteFill style={s?.flashback ? { filter: "sepia(0.8) contrast(1.08) brightness(0.92) saturate(0.8)" } : undefined}>
        <StickWorld scene={scene} s={s ?? { ...DEFAULT_STICK, ...scene.visual.behind }} dyn={dyn} />
      </AbsoluteFill>
      {s?.flashback && <FlashbackOverlay narratorTalking={frame < scene.speechFrames} vertical={vertical} />}
      {s ? !(s.odd?.length && !s.clock && !s.label) && <Hud s={s} dyn={dyn} /> : <Sign scene={scene} dyn={dyn} />}
    </AbsoluteFill>
  );
};
