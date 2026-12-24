// Biblioteca de cenários: escolhe as peças boas dos pacotes CC0 (baixados e abertos numa pasta), recorta a sobra
// transparente, reduz, converte para WebP em public/scenery/ e escreve o índice remotion/stick/places/sprites.json.
// Uso: npx tsx scripts/build-scenery.ts --from <pasta com glitch/, kenney/ e zuujis/>   (fontes: docs/PESQUISA-CENARIOS.md)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

/** grupo → expressões do nome do arquivo (sem extensão). Cada grupo é um "monte" de onde o cenário sorteia peças. */
const GLITCH: Record<string, RegExp> = {
  pine: /^tree_coniferous_[1-4]_0$/,
  bigpine: /^tree_coniferous_fg_[1-4]_0$/,
  oak: /^(tree_deciduous[1-3]|tree_canopy_1|tree_canopy_single_1)_0$/,
  acacia: /^(tree_acacia_[1-4]|tree_plane_01a_g1)_0$/,
  bare: /^(tree_bare_bunch_1|tree_bare_tall_1|tree_bare_thin_1|tree_dark_1|heights_tree_bare_2|tree_coniferous_bare_1)_0$/,
  snowpine: /^heights_coniferous_[1-4]_0$/,
  snowbit: /^(snow_bush_01[abc]|rock_snowy_1[abc]|snow_rubble_01[abcd])_al1_0$/,
  snowfar: /^(cone_top_snow_01[ab]|snow_pinecluster_01a)_al1_0$/,
  bush: /^(groddle_bush[14]_0|bush_[23]_0|mountain_flora_01[aefh]_al1_0)$/,
  flower: /^(flower_bush_[123567]|groddle_flower_1)_0$/,
  grass: /^(mountain_flora_01[cd]_al1_0|groddle_plant_3_0|pampas_[12]_0)$/,
  rock: /^(rock_rubble_01[abdefg]_al1_0|rubble_01b_g1_0)$/,
  mossrock: /^(stone_moss_group_[1-4])_0$/,
  log: /^(tree_dead_[12]|tree_stack_base_4|log_pile[12])_0$/,
  mountain: /^(mountain_blue_1|mountain_blue_trees_1|mountain_trees_darker_1)_0$/,
  rockmount: /^cone_top_rock_01[ab]_al1_0$/,
  cliff: /^cliffside_1[abcd]_al1_0$/,
  pinehill: /^pinehills_[12]_0$/,
  treeline: /^heights_bush_4_0$/,
  pinecluster: /^pinecluster_[12]_0$/,
  mesa: /^craggyMountain_mid_0[124]_0$/,
  mesafar: /^craggyMountain_background_(01|02|08|10)_0$/,
  cavewall: /^(cave_bckg_wall_[2-5]|back_wall_[1-5])_0$/,
  stalactite: /^cave_stalactite_[1-6]_0$/,
  cavetop: /^cave_top_1[abcd]_z1_0$/,
  crystal: /^cave_crystal_[12347]_0$/,
  caverock: /^(cave_large_rock_[12]|cave_icicle_[12])_0$/,
  stalagmite: /^stalagmite_[123]_0$/,
  swamp: /^(bg2_tree[12]|treemoss_01d_al1)_0$/,
  reed: /^cattail_[123]_0$/,
  magictree: /^(tree_(5|6|7|8|10|11|12|13|14)|zutto_tree_[23])_0$/,
  magichill: /^hill_(4|5|8|9|10|13|14|16|18|20)_0$/,
  palehill: /^(blue_hill_[123]|bck_hill_(2|4|9|10|13|14|16|17))_0$/,
  magicrock: /^(bck_rocks_[123]|mushroom_amanita_1)_0$/,
  creepy: /^(bling_creepy_tree[123]|bling_creepy_plant1)_0$/,
  ruin: /^(obelisk_0[1-4]|stoneStatue|bling_stonemonument_[123])_0$/,
  oddhouse: /^(house_(blue_background|orange_front|red_mid)_0[12]|house_yellow_front_01)_0$/,
  boat: /^boat_0$/,
};
const KENNEY: Record<string, RegExp> = {
  cactus: /^cactus[123]$/,
  palm: /^treePalm$/,
  mayan: /^pyramidMayan$/,
  pyramid: /^pyramid$/,
  castle: /^(castleSmall|castleSmallAlt|tower|towerAlt)$/,
  autumn: /^tree(Orange|LongOrange|PineOrange|Small_orange[123])$/,
};
const MAX: Record<string, [number, number]> = { bigpine: [640, 1100], cavewall: [420, 900] };

type Entry = [w: number, h: number];
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

async function main() {
  const from = process.argv[process.argv.indexOf("--from") + 1];
  if (!process.argv.includes("--from") || !fs.existsSync(from)) throw new Error("Diga a pasta dos pacotes: --from <pasta>");
  const root = path.resolve(__dirname, "..");
  const out = path.join(root, "public", "scenery");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const index: Record<string, Record<string, Entry>> = {};
  const jobs: { group: string; file: string; id: string }[] = [];
  const pick = (dir: string, groups: Record<string, RegExp>, prefix: string) => {
    const seen = new Set<string>();
    for (const f of walk(path.join(from, dir)).filter((x) => x.endsWith(".png")).sort().reverse()) {
      const name = path.basename(f, ".png");
      const group = Object.keys(groups).find((g) => groups[g].test(name));
      if (!group || seen.has(name)) continue;
      seen.add(name);
      jobs.push({ group, file: f, id: prefix + name.replace(/_0$/, "").replace(/_(al1|g1|z1)$/, "").toLowerCase() });
    }
    for (const g of Object.keys(groups)) if (!jobs.some((j) => j.group === g)) console.log(`sem peça no grupo ${g} (${dir})`);
  };
  pick("glitch", GLITCH, "g-");
  pick("kenney", KENNEY, "k-");
  let bytes = 0;
  await Promise.all(
    jobs.map(async (j) => {
      const [mw, mh] = MAX[j.group] ?? [820, 640];
      const { data, info } = await sharp(j.file).trim({ threshold: 6 }).resize(mw, mh, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 92, effort: 6 }).toBuffer({ resolveWithObject: true });
      fs.writeFileSync(path.join(out, `${j.id}.webp`), data);
      bytes += data.length;
      (index[j.group] ??= {})[j.id] = [info.width, info.height];
    }),
  );
  // panoramas em camadas (1920x1080, emendam de lado): 2 = longe … 5 = perto
  for (const f of walk(path.join(from, "zuujis")).filter((x) => /[\\/](meadow-day|forest-dusk|desert-noon|snow-mountains|city-night|alien-planet)[\\/][2-5]\.png$/.test(x))) {
    const scene = path.basename(path.dirname(f)).split("-")[0];
    const id = `z-${scene}-${path.basename(f, ".png")}`;
    const { data, info } = await sharp(f).webp({ quality: 86, alphaQuality: 92, effort: 6 }).toBuffer({ resolveWithObject: true });
    fs.writeFileSync(path.join(out, `${id}.webp`), data);
    bytes += data.length;
    (index[`pan_${scene}`] ??= {})[id] = [info.width, info.height];
  }
  const sorted = Object.fromEntries(Object.keys(index).sort().map((g) => [g, Object.fromEntries(Object.entries(index[g]).sort(([a], [b]) => a.localeCompare(b)))]));
  fs.writeFileSync(path.join(root, "remotion", "stick", "places", "sprites.json"), JSON.stringify(sorted).replace(/\},"/g, '},\n"') + "\n", "utf8");
  console.log(`${Object.values(index).reduce((a, g) => a + Object.keys(g).length, 0)} peças em ${Object.keys(index).length} grupos, ${(bytes / 1e6).toFixed(1)} MB`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
