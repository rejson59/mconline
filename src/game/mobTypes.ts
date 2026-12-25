/** 4.52.15: kanoniczna lista typów mobów – jedno źródło prawdy dla typu MobType
 *  klienta i walidatora SQL (scripts/test-shared-mobs-sql.mjs importuje ją
 *  wprost, zamiast parsować tekst unii – uwaga z recenzji agent→agent). */
export const MOB_TYPES = [
  'pig', 'zombie', 'sheep', 'cow', 'chicken', 'creeper', 'spider', 'skeleton',
  'wolf', 'villager', 'golem', 'enderman', 'slime', 'ghast', 'horse', 'cat',
  'squid', 'dolphin', 'blaze', 'wither_skeleton', 'pillager', 'ravager',
  'wandering_trader', 'piglin', 'hoglin', 'zombified_piglin', 'glow_squid',
  'axolotl', 'goat', 'warden', 'camel', 'bogged',
] as const;
export type MobType = typeof MOB_TYPES[number];
