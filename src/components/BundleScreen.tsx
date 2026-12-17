import { useState } from 'react';
import type { Game } from '../game/engine';
import { I, displayName, stackLimit } from '../game/items';
import { BUNDLE_SLOTS, BUNDLE_UNITS, bundleInsert, bundleUnits, mergeable, type Stack } from '../game/inventory';
import { iconForStack } from '../game/itemIcons';

/**
 * 4.52.8: Torba (1.20.5) –8 slotów do64 jednostek, otwierana PPM z torbą
 * w ręce. Przenoszenie jednym kliknięciem (bez kursora): klik slotu torby
 * = wyciągnij do ekwipunku, klik slotu ekwipunku = włóż do torby.
 */
export default function BundleScreen({ game, icons, onChange }: { game: Game; icons: Record<number, string>; onChange: () => void }) {
  const [, setTick] = useState(0);
  const refresh = () => {
    setTick((t) => t + 1);
    onChange();
  };

  const bStack: Stack | null | undefined = game.bundleSlot >= 0 ? game.inventory.slots[game.bundleSlot] : null;
  if (!bStack || bStack.id !== I.BUNDLE) return null;
  if (!bStack.bundle) bStack.bundle = new Array(BUNDLE_SLOTS).fill(null);
  const bundle = bStack.bundle;
  const units = bundleUnits(bundle);

  const extract = (bi: number) => {
    const s = bundle[bi];
    if (!s) return;
    for (let i = 0; i < game.inventory.slots.length; i++) {
      const t = game.inventory.slots[i];
      if (t && t.id === s.id && mergeable(t, s) && t.count < stackLimit(t.id)) {
        const take = Math.min(stackLimit(t.id) - t.count, s.count);
        t.count += take;
        s.count -= take;
        if (s.count <= 0) { bundle[bi] = null; refresh(); return; }
      }
    }
    for (let i = 0; i < game.inventory.slots.length; i++) {
      if (!game.inventory.slots[i]) {
        game.inventory.slots[i] = s;
        bundle[bi] = null;
        refresh();
        return;
      }
    }
    refresh();
  };

  const insert = (ii: number) => {
    const st = game.inventory.slots[ii];
    if (!st) return;
    const left = bundleInsert(bundle, st);
    if (!left) game.inventory.slots[ii] = null;
    else if (left !== st) game.inventory.slots[ii] = left;
    refresh();
  };

  const slotBox = (stack: Stack | null, onClick: () => void, active = false) => (
    <button
      type="button"
      onClick={onClick}
      className="relative flex h-9 w-9 items-center justify-center"
      style={{
        background: active ? '#7fb87f' : '#7b7b7b',
        border: active ? '2px solid #1e6b1e' : '2px solid #373737',
        cursor: stack ? 'pointer' : 'not-allowed',
      }}
      title={stack ? `${stack.count}× ${displayName(stack.id)}` : ''}
    >
      {stack && icons[stack.id] && <img src={iconForStack(icons, stack)} alt={displayName(stack.id)} className="h-7 w-7" style={{ imageRendering: 'pixelated' }} />}
      {stack && stack.count > 1 && <span className="absolute right-0.5 bottom-0 text-[9px] font-bold text-white drop-shadow">{stack.count}</span>}
    </button>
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
        className="w-full max-w-[460px] rounded-sm p-4 text-[#202020] shadow-2xl"
        style={{ background: '#c6c6c6', border: '4px solid #373737', boxShadow: 'inset 3px 3px 0 #fff, inset -3px -3px 0 #555' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-bold mc-text">
            Torba <span className="text-xs font-normal text-[#404040]">{units}/{BUNDLE_UNITS} szt.</span>
          </div>
          <button
            type="button"
            className="px-2 py-0.5 text-sm font-bold text-white"
            style={{ background: '#7c7c7c', border: '2px solid #222' }}
            onClick={() => game.closeInventory()}
          >
            ✕
          </button>
        </div>

        <div className="mb-3 grid grid-cols-4 gap-1 rounded-sm bg-[#8b8b8b] p-2" style={{ width: 'fit-content' }}>
          {bundle.map((s, i) => slotBox(s, () => extract(i)))}
        </div>

        <div className="mb-1 text-xs font-semibold text-[#404040]">
          Klik slotu torby = wyciągnij do ekwipunku. Klik przedmiotu poniżej = włóż do torby (max {BUNDLE_UNITS} szt.).
        </div>
        <div className="grid grid-cols-9 gap-1 bg-[#8b8b8b] p-1.5">
          {game.inventory.slots.map((s, i) => slotBox(s, () => insert(i)))}
        </div>
      </div>
    </div>
  );
}
