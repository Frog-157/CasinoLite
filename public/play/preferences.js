// Local preferences, plus a read-only summary of rounds from the old
// browser-only edition. No legacy save is ever posted to the dealer.
const soundKey = 'casinoLite.sound';
const legacyKey = 'casinoLite.blackjack.v1';
const archiveKey = 'casinoLite.pastResults';
const labels = new Set(['Win','Bust','Loss','Push','Blackjack']);

export function saveSound(on) {
  try { localStorage.setItem(soundKey, on ? 'on' : 'off'); } catch {}
}

function summary(game) {
  if (!Array.isArray(game?.history) || !Number.isFinite(game.cash)) return null;
  const history = [];
  for (const r of game.history.slice(0,60)) {
    if (!Array.isArray(r?.results) || ![1,2].includes(r.results.length)) continue;
    if (![r.round,r.dealer,r.stake,r.net].every(Number.isFinite)) continue;
    if (!r.results.every(h=>labels.has(h?.label) && Number.isFinite(h.total))) continue;
    history.push({round:r.round, dealer:r.dealer, stake:r.stake, net:r.net,
      results:r.results.map(({label,total})=>({label,total}))});
  }
  return {cash:game.cash, history};
}

export function preferences() {
  let sound = true, archive = null, migrated = false;
  try {
    sound = localStorage.getItem(soundKey) !== 'off';
    const old = localStorage.getItem(legacyKey);
    if (old !== null) {
      let legacy;
      try { legacy = JSON.parse(old); } catch {}
      if (typeof legacy?.sound === 'boolean') sound = legacy.sound;
      archive = summary(legacy?.game);
      localStorage.removeItem(legacyKey);
      if (archive) {
        localStorage.setItem(archiveKey,JSON.stringify(archive));
        migrated = true;
      }
      saveSound(sound);
    } else {
      archive = summary(JSON.parse(localStorage.getItem(archiveKey)));
    }
  } catch {}
  return {sound, archive, migrated};
}
