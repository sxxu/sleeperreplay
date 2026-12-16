const BASE = 'https://api.sleeper.app/v1';
const memo = new Map();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function get(path, { ttl = 60_000 } = {}) {
  const hit = memo.get(path);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(BASE + path, { signal: AbortSignal.timeout(25000) });
        if (!res.ok) throw Object.assign(new Error('Sleeper returned HTTP ' + res.status), { status: res.status });
        return await res.json();
      } catch (error) {
        if (attempt === 2 || (error.status && error.status < 500 && error.status !== 429)) throw error;
        await wait(400 * 2 ** attempt);
      }
    }
  })();
  memo.set(path, { at: Date.now(), promise });
  try { return await promise; }
  catch (error) { memo.delete(path); throw error; }
}

export async function mapLimit(items, limit, fn) {
  const result = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) {
      const i = next++;
      result[i] = await fn(items[i], i);
    }
  }));
  return result;
}

export async function findLeagues(username, season) {
  const normalized = username.trim().replace(/^@/, '');
  if (!normalized || !/^[a-zA-Z0-9_.-]{1,64}$/.test(normalized)) throw new Error('Enter a valid Sleeper username.');
  const user = await get('/user/' + encodeURIComponent(normalized));
  if (!user?.user_id) throw new Error('Sleeper username not found. Check the spelling and try again.');
  const leagues = await get('/user/' + user.user_id + '/leagues/nfl/' + season);
  return {user, leagues: Array.isArray(leagues) ? leagues : []};
}

export function regularSeasonEnd(league, state) {
  const settings = league.settings || {};
  if (['pre_draft', 'drafting'].includes(league.status)) return 0;
  const cap = Math.max(0, Math.min(18, Number(settings.playoff_week_start || 19) - 1));
  const scored = Number(settings.last_scored_leg);
  if (Number.isFinite(scored) && scored >= 0) return Math.min(cap, scored);
  if (String(league.season) < String(state?.season)) return cap;
  if (String(league.season) > String(state?.season)) return 0;
  return Math.min(cap, Math.max(0, Number(state?.week || 1) - 1));
}

export async function loadLeague(id, onProgress = () => {}) {
  if (!/^\d+$/.test(id)) throw new Error('Invalid league ID.');
  const root = '/league/' + id;
  const [league, state, rosters, users, drafts] = await Promise.all([
    get(root), get('/state/nfl'), get(root + '/rosters'), get(root + '/users'), get(root + '/drafts')
  ]);
  if (!league?.league_id) throw new Error('League not found.');
  const end = regularSeasonEnd(league, state);
  const start = Math.max(1, Number(league.settings?.start_week || 1));
  const weeks = Array.from({length: Math.max(0, end - start + 1)}, (_, i) => start + i);
  const txWeeks = Array.from({length: end + 1}, (_, i) => i);
  const activeDrafts = (drafts || []).filter(d => d.status === 'complete');
  const tasks = [
    ...weeks.map(week => ({kind: 'matchups', week, path: root + '/matchups/' + week})),
    ...txWeeks.map(week => ({kind: 'transactions', week, path: root + '/transactions/' + week})),
    ...activeDrafts.map(draft => ({kind: 'picks', draft, path: '/draft/' + draft.draft_id + '/picks'}))
  ];
  let done = 0;
  onProgress({done, total: tasks.length, label: 'Loading weekly results and transactions'});
  const dataPromise = mapLimit(tasks, 6, async task => {
    const data = await get(task.path);
    if (!Array.isArray(data)) throw new Error('Unexpected Sleeper response: ' + task.kind);
    onProgress({done: ++done, total: tasks.length, label: 'Loading weekly results and transactions'});
    return {...task, data};
  });
  // Optional catalog; the draft metadata still resolves many names if it is unavailable.
  const playersPromise = get('/players/nfl', {ttl: 86400000}).catch(() => null);
  const [results, players] = await Promise.all([dataPromise, playersPromise]);
  return {
    league, state, rosters: rosters || [], users: users || [], end, start,
    weeks: results.filter(x => x.kind === 'matchups').map(x => ({week: x.week, rows: x.data})),
    transactions: results.filter(x => x.kind === 'transactions').flatMap(x => x.data.map(t => ({...t, sourceWeek: x.week}))),
    drafts: results.filter(x => x.kind === 'picks').map(x => ({...x.draft, picks: x.data})),
    players: players || {}, catalogAvailable: !!players
  };
}
