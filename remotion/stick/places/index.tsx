// Lugares — a porta de entrada do desenho: recebe a escolha (Backdrop) e desenha natureza, cidade, cômodo ou fazenda.
import React from "react";
import { GROUND, H, W, type Time } from "../core";
import { FarmOutdoor } from "../settings/farm";
import { placeById, themeIsDark, URBAN, type Backdrop } from "./catalog";
import { Nature, NatureFront, natureSprites, planNature, WeatherFront } from "./nature";
import { RoomView } from "./rooms";
import { useSprites } from "./sprites";
import { planUrban, Urban } from "./urban";

export { WeatherFront };
export type { Backdrop };
/** O lugar é fechado? (parede + piso; não anda com o parallax) */
export const placeIndoor = (b: Backdrop) => !!placeById(b.place)?.room;
export const placeDark = (b: Backdrop) => themeIsDark(b.theme);

/** Tem rua de asfalto? (quem se esconde ao ar livre usa um carro; senão, um caixote) */
export const placeHasCars = (b: Backdrop) => !!URBAN[b.theme]?.road;

/** Partículas do ar: null = nenhuma (lua, fundo do mar…); "rua" = poeira e vento; senão as do cenário simples (folhas). */
const NO_AIR = new Set(["caverna", "vulcao", "lua", "outro_planeta", "fundo_do_mar", "nuvens"]);
const DUSTY = new Set(["deserto", "praia", "ilha", "egito", "neve", "savana"]);
export const placeAir = (b: Backdrop, base: string) => (NO_AIR.has(b.place) || ["chuva", "tempestade", "neve"].includes(b.weather ?? "") ? null : DUSTY.has(b.place) ? "rua" : base);

const kindOf = (b: Backdrop): "room" | "urban" | "nature" => {
  const p = placeById(b.place);
  return p?.room ? "room" : p?.urban?.includes(b.theme) ? "urban" : "nature";
};

export const PlaceBackdrop: React.FC<{ b: Backdrop; time: Time; f: number; scroll: number; needWindow?: boolean; bed?: boolean }> = ({ b, time, f, scroll, needWindow, bed }) => {
  const place = placeById(b.place);
  const kind = kindOf(b);
  const farm = place?.farm === "fazenda" || place?.farm === "milharal" ? place.farm : null;
  const nature = React.useMemo(() => (kind === "nature" ? planNature(b.theme, b.seed, b.view, !!farm) : null), [kind, b.theme, b.seed, b.view, farm]);
  const urban = React.useMemo(() => (kind === "urban" ? planUrban(b.theme) : null), [kind, b.theme]);
  const ok = useSprites(nature ? natureSprites(nature) : urban ? urban.sprites : []);
  const night = time === "noite";
  if (!ok) return null;
  if (kind === "room") return <RoomView place={b.place} theme={b.theme} seed={b.seed} view={b.view} time={time} f={f} weather={b.weather} old={b.old} needWindow={needWindow} bed={bed ? (b.place === "hospital" ? "maca" : "cama") : null} />;
  const wash = time === "entardecer" ? "rgba(255,120,60,0.13)" : time === "amanhecer" ? "rgba(255,170,120,0.12)" : night ? "rgba(8,12,40,0.46)" : null;
  return (
    <g>
      {urban && <Urban old={b.old} plan={urban} seed={b.seed} view={b.view} time={time} f={f} scroll={scroll} weather={b.weather} />}
      {nature && <Nature plan={nature} seed={b.seed} view={b.view} time={time} f={f} scroll={scroll} weather={b.weather} />}
      {farm && (
        <g transform={b.view % 2 ? `translate(${W} 0) scale(-1 1)` : undefined}>
          <FarmOutdoor setting={farm} ground={GROUND} night={night} par={(k) => (b.view % 2 ? ((scroll * k) % W) - W : -((scroll * k) % W))} t={f / 30} />
        </g>
      )}
      {wash && <rect x={-W} y={-1500} width={W * 3} height={H + 2200} fill={wash} />}
    </g>
  );
};

/** O que passa na frente dos personagens: moldura de folhas/pedras nos cantos e o tempo (chuva, neve, neblina). */
export const PlaceFront: React.FC<{ b: Backdrop; f: number; scroll: number; weather?: boolean }> = ({ b, f, scroll, weather = true }) => {
  const kind = kindOf(b);
  const plan = React.useMemo(() => (kind === "nature" && !placeById(b.place)?.farm ? planNature(b.theme, b.seed, b.view) : null), [kind, b.place, b.theme, b.seed, b.view]);
  const ok = useSprites(plan ? plan.front.map((p) => p.id) : []);
  return (
    <g>
      {plan && ok && <NatureFront plan={plan} scroll={scroll} />}
      {weather && kind !== "room" && <WeatherFront weather={b.weather} f={f} seed={b.seed} />}
    </g>
  );
};
