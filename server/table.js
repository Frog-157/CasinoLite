import { modes, challenge, progress } from './modes.js';
import { START, MIN, can, createGame, play, publicGame } from './blackjack.js';

const moves = new Set(['hit', 'stand', 'split', 'double', 'deal', 'reset', 'refill']);
const headers = {
  'Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff',
  'Cross-Origin-Resource-Policy':'same-origin',
};
const reply = (data, status=200) => Response.json(data, {status, headers});
const fail = (error, status) => reply({error}, status);

function validRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  if (body.action === 'resume') return keys.length === 1;
  if (!moves.has(body.action) || typeof body.revision !== 'string' || body.revision.length !== 36) return false;
  if (body.action === 'deal') return keys.length === 3 && Number.isSafeInteger(body.bet);
  return keys.length === 2;
}

function opening(mode,previous) {
  const g=createGame(mode);
  // A new visit or a reset must never put chips in play.
  g.bet=0;
  if(previous){
    g.club=progress(previous);
    g.completed=previous.completed||0;
  }
  return g;
}

async function read(db, player) {
  const row = await db.prepare(
    'SELECT revision, state FROM blackjack_tables WHERE player = ?'
  ).bind(player).first();
  if (!row) return null;
  return {revision: row.revision, game: JSON.parse(row.state)};
}

function render({game,revision}, events=[], status=200) {
  return reply({revision, game:publicGame(game), events}, status);
}

async function dispatch(db, player, body, mode) {
  let current = await read(db,player);
  if (body.action === 'resume') {
    if (!current) {
      const game = opening(mode);
      const revision = crypto.randomUUID();
      const {meta} = await db.prepare(
        'INSERT INTO blackjack_tables (player, revision, state) VALUES (?, ?, ?) ON CONFLICT(player) DO NOTHING'
      ).bind(player, revision, JSON.stringify(game)).run();
      current = meta.changes === 1 ? {game,revision} : await read(db,player);
    }
    return render(current);
  }

  if (!current) return fail('resume_required',409);
  if (body.revision !== current.revision) return render(current,[],409);
  let game = current.game;
  const now=Date.now();
  const recent=(game.recent||[]).filter(t=>now-t<5000);
  if(recent.length>=24)return limited();
  let events = [];
  const {action} = body;
  if (action === 'reset') {
    game = opening(mode,game);
  } else if (action === 'refill') {
    if (challenge(game) || game.phase !== 'settled' || game.cash >= MIN) return fail('illegal_move',422);
    game.cash += START;
    game.bet = 25;
  } else {
    if (action === 'deal') game.bet = body.bet;
    if (!can(game,action)) return fail('illegal_move',422);
    events = play(game,action);
  }

  game.recent=[...recent,now];
  // Two simultaneous moves might both be legal. Never send a speculative
  // animation or score unless this exact branch won the conditional write.
  const revision = crypto.randomUUID();
  const {meta} = await db.prepare(
    'UPDATE blackjack_tables SET state = ?, revision = ? WHERE player = ? AND revision = ?'
  ).bind(JSON.stringify(game), revision, player, current.revision).run();
  if (meta.changes !== 1) return render(await read(db,player),[],409);
  return render({game,revision}, events);
}

function limited() {
  return Response.json({error:'slow_down'}, {status:429,headers:{...headers,'Retry-After':'5'}});
}

// Bound request bursts (including invalid moves and guest creation) before D1.
// This inexpensive per-worker cap complements the persisted per-table cap.
const windows=new Map();
export function allowRequest(key,now=Date.now()) {
  let entry=windows.get(key);
  if(!entry||now-entry.start>=10000){
    if(windows.size>=4096)windows.delete(windows.keys().next().value);
    windows.set(key,entry={start:now,count:0});
  }
  return ++entry.count<=80;
}

// The route supplies the identity. A mode selects only a known table for that player.
export async function tableRequest(request, db, player) {
  if (!player) return fail('sign_in_required',401);
  if (!db) return fail('table_unavailable',503);
  if (request.method !== 'POST') return fail('post_required',405);
  const source = request.headers.get('sec-fetch-site');
  if (source && source !== 'same-origin' && source !== 'none') return fail('same_origin_only',403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return fail('json_required',415);
  if (Number(request.headers.get('content-length')) > 256) return fail('invalid_request',400);
  let body;
  try {
    const text = await request.text();
    if (text.length > 256) return fail('invalid_request',400);
    body = JSON.parse(text);
  } catch { return fail('invalid_request',400); }
  if (!validRequest(body)) return fail('invalid_request',400);
  try {
    const mode=new URL(request.url).searchParams.get('mode')||'classic';
    if(!Object.hasOwn(modes,mode))return fail('invalid_table',400);
    const key=mode==='classic'?player:JSON.stringify([mode,player]);
    return await dispatch(db,key,body,mode);
  } catch {
    // An error must not expose any query arguments, serialized cards or worker stack.
    return fail('table_unavailable',503);
  }
}
