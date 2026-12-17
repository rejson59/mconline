import { useState } from 'react';
import type { Game } from '../game/engine';
import { I, displayName, netheriteUpgradeFor, isTrimTemplate, isTrimmableArmor, TRIM_MATERIALS } from '../game/items';
import { smithingPreview } from '../game/stonecutter';
import { iconForStack } from '../game/itemIcons';

/**
 * 4.52.7: Stół kowalski obsługuje dwie ścieżki (1.20):
 *  - Ulepszanie do Netherytu (sztabka Netherytu),
 *  - Trim zbroi: Szablon + pancerz + Materiał (miedź/żelazo/złoto/
 *    szmaragd/diament/netheryt) → pancerz z `trim` (kolorowy wzór na ikonie).
 */
export function SmithingScreen({ game, icons, onChange }: { game: Game; icons: Record<number, string>; onChange: () => void }) {
  const [, setTick] = useState(0);
  const [baseSlot, setBaseSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && (netheriteUpgradeFor(s.id) != null || isTrimmableArmor(s.id))) return i;
    }
    return null;
  });
  const [templateSlot, setTemplateSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && isTrimTemplate(s.id)) return i;
    }
    return null;
  });
  const [ingotSlot, setIngotSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && (s.id === I.NETHERITE_INGOT || TRIM_MATERIALS[s.id])) return i;
    }
    return null;
  });

  const refresh = () => {
    setTick((t) => t + 1);
    onChange();
  };

  const base = baseSlot !== null ? game.inventory.slots[baseSlot] : null;
  const template = templateSlot !== null ? game.inventory.slots[templateSlot] : null;
  const ingot = ingotSlot !== null ? game.inventory.slots[ingotSlot] : null;

  // Ścieżka trimu ma pierwszeństwo, gdy jest szablon i materiał trimu.
  const trimMode = !!template && !!ingot && !!base && isTrimmableArmor(base.id) && !!TRIM_MATERIALS[ingot.id];
  const preview = trimMode
    ? { ...base!, trim: { t: template!.id, m: ingot!.id } }
    : !template ? smithingPreview(base, ingot) : null;

  const consumeSlot = (slot: number | null) => {
    if (slot === null) return;
    const s = game.inventory.slots[slot];
    if (!s) return;
    s.count--;
    if (s.count <= 0) {
      game.inventory.slots[slot] = null;
      if (slot === templateSlot) setTemplateSlot(null);
      if (slot === ingotSlot) setIngotSlot(null);
    }
  };

  const craftUpgrade = () => {
    if (baseSlot === null || ingotSlot === null || !base || !ingot || !preview) return;
    if (trimMode && templateSlot === null) return;
    game.inventory.slots[baseSlot] = { ...preview };
    if (trimMode) consumeSlot(templateSlot);
    consumeSlot(ingotSlot);
    setBaseSlot(null);
    game.playSmithingSound();
    refresh();
  };

  const slotButton = (
    label: string,
    stack: { id: number; count: number; trim?: { t: number; m: number } } | null,
    onClick: () => void,
    active: boolean,
    clickable: boolean,
  ) => (
    <div className="flex flex-col items-center gap-1">
      <div className="text-[10px] font-bold text-white">{label}</div>
      <button
        type="button"
        onClick={onClick}
        className="flex h-12 w-12 items-center justify-center"
        style={{
          background: active ? '#7fb87f' : clickable ? '#9e9e9e' : '#a4a4a4',
          border: active ? '2px solid #1e6b1e' : '2px solid #373737',
          cursor: clickable ? 'pointer' : 'not-allowed',
        }}
        title={stack ? displayName(stack.id) : label}
      >
        {stack && icons[stack.id] && <img src={iconForStack(icons, stack)} alt={displayName(stack.id)} className="h-9 w-9" style={{ imageRendering: 'pixelated' }} />}
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 select-none"
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          game.closeInventory();
        }
      }}
    >
      <div
        className="w-full max-w-[540px] rounded-sm p-4 text-[#202020] shadow-2xl"
        style={{ background: '#c6c6c6', border: '4px solid #373737', boxShadow: 'inset 3px 3px 0 #fff, inset -3px -3px 0 #555' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-bold mc-text">Stół kowalski — Ulepszanie i trimy</div>
          <button
            type="button"
            className="px-2 py-0.5 text-sm font-bold text-white"
            style={{ background: '#7c7c7c', border: '2px solid #222' }}
            onClick={() => game.closeInventory()}
          >
            ✕
          </button>
        </div>

        <div className="mb-4 flex items-center justify-center gap-3 rounded-sm bg-[#8b8b8b] p-3">
          {slotButton(
            'Szablon trimu',
            template,
            () => {
              const i = game.inventory.slots.findIndex((s) => s && isTrimTemplate(s.id));
              if (i >= 0) setTemplateSlot(i === templateSlot ? null : i);
            },
            templateSlot !== null,
            !!template || game.inventory.slots.some((s) => s && isTrimTemplate(s.id)),
          )}
          <div className="text-xl font-bold text-white">+</div>
          {slotButton(
            base && isTrimmableArmor(base.id) && !netheriteUpgradeFor(base.id) ? displayName(base.id) : 'Pancerz / sprzęt',
            base,
            () => {
              const i = game.inventory.slots.findIndex((s) => s && (netheriteUpgradeFor(s.id) != null || isTrimmableArmor(s.id)));
              if (i >= 0) setBaseSlot(i === baseSlot ? null : i);
            },
            baseSlot !== null,
            true,
          )}
          <div className="text-xl font-bold text-white">+</div>
          {slotButton(
            ingot && ingot.id !== I.NETHERITE_INGOT ? (TRIM_MATERIALS[ingot.id]?.name ?? displayName(ingot.id)) : 'Materiał',
            ingot,
            () => {
              const i = game.inventory.slots.findIndex((s) => s && (s.id === I.NETHERITE_INGOT || TRIM_MATERIALS[s.id]));
              if (i >= 0) setIngotSlot(i === ingotSlot ? null : i);
            },
            ingotSlot !== null,
            true,
          )}
          <div className="text-xl font-bold text-white">→</div>
          <div className="flex flex-col items-center gap-1">
            <div className="text-[10px] font-bold text-white">Wynik</div>
            <button
              type="button"
              disabled={!preview}
              onClick={craftUpgrade}
              className="flex h-12 w-12 items-center justify-center"
              style={{
                background: preview ? '#7fb87f' : '#6e6e6e',
                border: preview ? '2px solid #1e6b1e' : '2px solid #373737',
                cursor: preview ? 'pointer' : 'not-allowed',
              }}
              title={preview ? `Kliknij, aby wykonać: ${displayName(preview.id)}` : 'Wybierz szablon, pancerz i materiał'}
            >
              {preview && icons[preview.id] && <img src={iconForStack(icons, preview)} alt={displayName(preview.id)} className="h-9 w-9" style={{ imageRendering: 'pixelated' }} />}
            </button>
          </div>
        </div>

        <div className="mb-1 text-xs font-semibold text-[#404040]">
          {trimMode
            ? 'Kliknij szablon, pancerz i materiał trimu (zaklęcia zostaną zachowane):'
            : 'Kliknij diamentowy przedmiot lub Sztabkę Netherytu w ekwipunku (zaklęcia zostaną zachowane):'}
        </div>
        <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1.5">
          {game.inventory.slots.map((s, i) => {
            const isUpgradeable = !!s && (netheriteUpgradeFor(s.id) != null || isTrimmableArmor(s.id));
            const isIngot = !!s && (s.id === I.NETHERITE_INGOT || !!TRIM_MATERIALS[s.id]);
            const isTemplate = !!s && isTrimTemplate(s.id);
            const active = baseSlot === i || ingotSlot === i || templateSlot === i;
            const clickable = isUpgradeable || isIngot || isTemplate;
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (isTemplate) setTemplateSlot(templateSlot === i ? null : i);
                  else if (isUpgradeable) setBaseSlot(baseSlot === i ? null : i);
                  else if (isIngot) setIngotSlot(ingotSlot === i ? null : i);
                }}
                title={s ? displayName(s.id) : ''}
                className="relative flex h-9 w-9 items-center justify-center"
                style={{
                  background: active ? '#7fb87f' : clickable ? '#9e9e9e' : '#7b7b7b',
                  border: active ? '2px solid #1e6b1e' : '2px solid #373737',
                  opacity: clickable ? 1 : 0.5,
                }}
              >
                {s && icons[s.id] && <img src={iconForStack(icons, s)} alt={displayName(s.id)} className="h-7 w-7" style={{ imageRendering: 'pixelated' }} />}
                {s && s.count > 1 && <span className="absolute right-0.5 bottom-0 text-[9px] font-bold text-white drop-shadow">{s.count}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
