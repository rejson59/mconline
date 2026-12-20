/**
 * Authentic Minecraft Java Edition death messages (Polish localization).
 */
export type DeathCause =
  | { kind: 'fall' }
  | { kind: 'lava' }
  | { kind: 'fire' }
  | { kind: 'drown' }
  | { kind: 'cactus' }
  | { kind: 'starve' }
  | { kind: 'wither' }
  | { kind: 'void' }
  | { kind: 'kill' }
  | { kind: 'explosion'; source?: string }
  | { kind: 'arrow'; source?: string }
  | { kind: 'mob'; name: string }
  | { kind: 'pvp'; attacker: string }
  | { kind: 'lightning' }
  | { kind: 'generic' };

const MOB_LABELS: Record<string, string> = {
  zombie: 'Zombie',
  skeleton: 'Szkielet',
  bogged: 'Bagniak',
  creeper: 'Creeper',
  spider: 'Pająk',
  enderman: 'Enderman',
  slime: 'Szlam',
  ghast: 'Ghast',
  golem: 'Żelazny Golem',
  wolf: 'Wilk',
  blaze: 'Blaze',
  wither_skeleton: 'Witherowy szkielet',
  pillager: 'Najeźdźca',
  ravager: 'Ravager',
  piglin: 'Piglin',
  hoglin: 'Hoglin',
  zombified_piglin: 'Zombifikowany piglin',
  dragon: 'Smok Kresu',
  ender_dragon: 'Smok Kresu',
  warden: 'Warden',
  camel: 'Wielbłąd',
};

export function mobDisplayName(type: string): string {
  return MOB_LABELS[type] ?? type;
}

export function formatDeathMessage(playerName: string, cause: DeathCause | null | undefined): string {
  const who = (playerName || 'Gracz').trim() || 'Gracz';
  if (!cause) return `${who} zginął.`;
  switch (cause.kind) {
    case 'fall':
      return `${who} spadł z dużej wysokości.`;
    case 'lava':
      return `${who} próbował pływać w lawie.`;
    case 'fire':
      return `${who} spłonął żywcem.`;
    case 'drown':
      return `${who} utonął.`;
    case 'cactus':
      return `${who} został ukłuty na śmierć przez kaktus.`;
    case 'starve':
      return `${who} umarł z głodu.`;
    case 'wither':
      return `${who} zgnił.`;
    case 'void':
      return `${who} wypadł poza świat.`;
    case 'kill':
      return `${who} zakończył swoją podróż (/kill).`;
    case 'lightning':
      return `${who} został trafiony przez piorun.`;
    case 'explosion':
      return cause.source
        ? `${who} został wysadzony przez: ${cause.source}.`
        : `${who} wyleciał w powietrze.`;
    case 'arrow':
      return cause.source
        ? `${who} został zastrzelony przez: ${cause.source}.`
        : `${who} został trafiony strzałą.`;
    case 'mob':
      return `${who} został pokonany przez: ${cause.name}.`;
    case 'pvp':
      return `${who} został pokonany przez gracza ${cause.attacker}.`;
    default:
      return `${who} zginął.`;
  }
}
