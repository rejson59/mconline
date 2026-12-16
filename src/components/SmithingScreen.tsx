import { useState } from 'react';
import type { Game } from '../game/engine';
import { I, displayName, netheriteUpgradeFor } from '../game/items';
import { smithingPreview } from '../game/stonecutter';

export function SmithingScreen({ game, icons, onChange }: { game: Game; icons: Record<number, string>; onChange: () => void }) {
  const [, setTick] = useState(0);
  const [baseSlot, setBaseSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && netheriteUpgradeFor(s.id) != null) return i;
    }
    return null;
  });
  const [ingotSlot, setIngotSlot] = useState<number | null>(() => {
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const s = game.inventory.slots[i];
      if (s && s.id === I.NETHERITE_INGOT) return i;
    }
    return null;
  });

  const refresh = () => {
    setTick((t) => t + 1);
    onChange();
  };

  const base = baseSlot !== null ? game.inventory.slots[baseSlot] : null;
  const ingot = ingotSlot !== null ? game.inventory.slots[ingotSlot] : null;
  const preview = smithingPreview(base, ingot);

  const craftUpgrade = () => {
    if (baseSlot === null || ingotSlot === null || !base || !ingot || !preview) return;
    game.inventory.slots[baseSlot] = { ...preview };
    ingot.count--;
    if (ingot.count <= 0) {
      game.inventory.slots[ingotSlot] = null;
      setIngotSlot(null);
    }
    setBaseSlot(null);
    game.playSmithingSound();
    refresh();
  };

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
        className="w-full max-w-[460px] rounded-sm p-4 text-[#202020] shadow-2xl"
        style={{ background: '#c6c6c6', border: '4px solid #373737', boxShadow: 'inset 3px 3px 0 #fff, inset -3px -3px 0 #555' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-bold mc-text">Stół kowalski — Ulepsz do Netherytu</div>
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
          <div className="flex flex-col items-center gap-1">
            <div className="text-[10px] font-bold text-white">Diamentowy sprzęt</div>
            <div className="flex h-12 w-12 items-center justify-center bg-[#a4a4a4]" style={{ border: '2px solid #373737' }}>
              {base && icons[base.id] && <img src={icons[base.id]} alt={displayName(base.id)} className="h-9 w-9" style={{ imageRendering: 'pixelated' }} />}
            </div>
          </div>
          <div className="text-xl font-bold text-white">+</div>
          <div className="flex flex-col items-center gap-1">
            <div className="text-[10px] font-bold text-white">Sztabka Netherytu</div>
            <div className="flex h-12 w-12 items-center justify-center bg-[#a4a4a4]" style={{ border: '2px solid #373737' }}>
              {ingot && icons[ingot.id] && <img src={icons[ingot.id]} alt={displayName(ingot.id)} className="h-9 w-9" style={{ imageRendering: 'pixelated' }} />}
            </div>
          </div>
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
              title={preview ? `Kliknij, aby ulepszyć do: ${displayName(preview.id)}` : 'Wybierz diamentowy przedmiot i Sztabkę Netherytu'}
            >
              {preview && icons[preview.id] && <img src={icons[preview.id]} alt={displayName(preview.id)} className="h-9 w-9" style={{ imageRendering: 'pixelated' }} />}
            </button>
          </div>
        </div>

        <div className="mb-1 text-xs font-semibold text-[#404040]">
          Kliknij diamentowy przedmiot lub Sztabkę Netherytu w ekwipunku (zaklęcia zostaną zachowane):
        </div>
        <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1.5">
          {game.inventory.slots.map((s, i) => {
            const isUpgradeable = !!s && netheriteUpgradeFor(s.id) != null;
            const isIngot = !!s && s.id === I.NETHERITE_INGOT;
            const active = baseSlot === i || ingotSlot === i;
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (isUpgradeable) setBaseSlot(i);
                  else if (isIngot) setIngotSlot(i);
                }}
                title={s ? displayName(s.id) : ''}
                className="relative flex h-9 w-9 items-center justify-center"
                style={{
                  background: active ? '#7fb87f' : isUpgradeable || isIngot ? '#9e9e9e' : '#7b7b7b',
                  border: active ? '2px solid #1e6b1e' : '2px solid #373737',
                  opacity: isUpgradeable || isIngot ? 1 : 0.5,
                }}
              >
                {s && icons[s.id] && <img src={icons[s.id]} alt={displayName(s.id)} className="h-7 w-7" style={{ imageRendering: 'pixelated' }} />}
                {s && s.count > 1 && <span className="absolute right-0.5 bottom-0 text-[9px] font-bold text-white drop-shadow">{s.count}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
