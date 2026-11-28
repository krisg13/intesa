// The account sheet. Sign in with an emailed code; signed in, it shows the address agents connect to.
import { CFG } from '@/config';
import { cloud } from '@/data/cloud';
import { view } from '@/state';
import { esc, field, page, panel, panelBody, q, results, scrimR, syncEmpty } from '@/ui/dom';
import { setFocus } from '@/ui/edit';
import { select, setSug } from '@/ui/select';

export function cloudSheet(){
  if (!CFG) return;
  select(null); setSug(null); results.hidden=true; q.blur(); view.editing=null; view.draft=null; setFocus(true);
  panel.hidden=false; scrimR.classList.add('on'); syncEmpty(); page.scrollTop=0;
  const close=()=>{ setFocus(false); select(null); };
  const mcpUrl=CFG.url.replace(/\/$/,'')+'/functions/v1/mcp';
  if (cloud.on){
    panelBody.innerHTML=`<form class="edit" autocomplete="off"><h2>Your account</h2>
      <p class="note">Signed in as <b>${esc((cloud.user&&cloud.user.email)||'')}</b>. Your map lives in your own database and follows you to any device you sign in on.</p>
      <section><h3>Agents</h3><p class="note">Give Claude Desktop, Claude Code or Grok this address as a custom connector. Each one signs in as you, and anything it adds is marked with its name.</p>
      <p class="note" style="word-break:break-all;user-select:all"><b>${esc(mcpUrl)}</b></p></section>
      <div class="acts top"><button type="button" class="act" id="cloudDone">Done</button><button type="button" class="act" id="cloudOut">Sign out</button></div></form>`;
    panelBody.querySelector('#cloudDone')!.addEventListener('click',close);
    panelBody.querySelector('#cloudOut')!.addEventListener('click',async()=>{ await cloud.signOut(); location.reload(); });
    return;
  }
  let email='';
  const step1=()=>{
    panelBody.innerHTML=`<form class="edit" autocomplete="off"><h2>Sign in</h2>
      <p class="note">Your map is kept in your own database, so it survives a new phone and agents you connect can read and write it. We email you a six-digit code; there is no password.</p>
      <label><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" required value="${esc(email)}"></label>
      <p class="note" id="cloudMsg" hidden></p>
      <div class="acts top"><button type="submit" class="act">Send code</button><button type="button" class="act" id="cloudHave">I have a code</button><button type="button" class="act" id="cloudCancel">Not now</button></div></form>`;
    const f=panelBody.querySelector<HTMLFormElement>('form')!, msg=f.querySelector<HTMLElement>('#cloudMsg')!; f.querySelector('input')!.focus();
    f.querySelector('#cloudCancel')!.addEventListener('click',close);
    f.querySelector('#cloudHave')!.addEventListener('click',()=>{ email=field(f,'email').value.trim(); if (!email){ msg.hidden=false; msg.textContent='Type your email first.'; return; } step2(false); });
    f.addEventListener('submit',async ev=>{ ev.preventDefault(); email=field(f,'email').value.trim(); if (!email) return; msg.hidden=false; msg.textContent='Sending…';
      const { error }=await cloud.sendCode(email); if (error){ msg.textContent=error.message; return; } step2(true); });
  };
  const step2=(sent: boolean)=>{
    panelBody.innerHTML=`<form class="edit" autocomplete="off"><h2>${sent?'Check your mail':'Your code'}</h2>
      <p class="note">${sent?`We sent a code to <b>${esc(email)}</b>. Enter it here.`:`Enter the code for <b>${esc(email)}</b>.`}</p>
      <label><span>Code</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="8" placeholder="123456" required></label>
      <p class="note" id="cloudMsg" hidden></p>
      <div class="acts top"><button type="submit" class="act">Sign in</button><button type="button" class="act" id="cloudBack">Different email</button></div></form>`;
    const f=panelBody.querySelector<HTMLFormElement>('form')!, msg=f.querySelector<HTMLElement>('#cloudMsg')!; f.querySelector('input')!.focus();
    f.querySelector('#cloudBack')!.addEventListener('click',step1);
    f.addEventListener('submit',async ev=>{ ev.preventDefault(); const code=field(f,'code').value.trim(); if (!code) return; msg.hidden=false; msg.textContent='Checking…';
      const { error }=await cloud.verify(email,code); if (error){ msg.textContent=error.message; return; } msg.textContent='Signed in. Loading your map…'; location.reload(); });
  };
  step1();
}
