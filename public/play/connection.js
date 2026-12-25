// Only an action, a round revision and (for a deal) the proposed bet leave
// the browser. Never retry a move automatically after a lost response.
export async function request(action, revision, bet, mode='classic', guest=false) {
  const body = {action};
  if (action !== 'resume') body.revision = revision;
  if (action === 'deal') body.bet = bet;
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  try {
    const params=new URLSearchParams();
    if(mode!=='classic')params.set('mode',mode);
    if(guest)params.set('guest','1');
    const response = await fetch('/api/table'+(params.size?'?'+params:''), {
      method:'POST', credentials:'same-origin', cache:'no-store',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body), signal:controller.signal
    });
    if (response.status === 401 || response.redirected) throw new Error('sign-in');
    if(response.status===429) throw new Error('slow');
    const data = await response.json();
    if ((!response.ok && response.status !== 409) || !data.game || !data.revision)
      throw new Error('reconnect');
    return {...data, guest:response.headers.get('X-Table-Guest')==='1', owner:response.headers.get('X-Table-Owner')==='1', stale:response.status === 409};
  } finally { clearTimeout(timer); }
}
