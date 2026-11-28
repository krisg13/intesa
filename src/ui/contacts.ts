// @ts-nocheck
import { saveStore } from '@/data/store';
import { nodes } from '@/model';
import { NATIVE, canPickContacts } from '@/native';
import { say } from '@/ui/dom';
import { createPerson, graphChanged } from '@/ui/edit';
import { select } from '@/ui/select';

export async function importContacts(){
  if (!canPickContacts){ say('This browser can’t read your contacts. The Intesa app on your phone asks whenever you add one; here, add people by name.'); return; }
  if (NATIVE){ NATIVE.pickContacts(); return; }
  try{
    const picked=await navigator.contacts.select(['name','email','tel'],{multiple:true});
    addContacts(picked.map(c=>({ name:((c.name&&c.name[0])||'').trim(), email:(c.email&&c.email[0])||'', phone:(c.tel&&c.tel[0])||'' })));
  }catch(e){ say('Could not read your contacts.'); }
}
export function addContacts(items){
  let last=null, added=0;
  for (const c of items){ const name=(c.name||'').trim(); if (!name) continue;
    const existing=nodes.find(p=>p.name.toLowerCase()===name.toLowerCase()); if (existing){ last=existing; continue; }
    last=createPerson({ name, email:c.email||'', phone:c.phone||'', company:c.company||'', title:c.title||'', sources:['Phone contacts'] }); added++; }
  if (added){ saveStore(); graphChanged(); }
  if (last) select(last);
  say(items.length ? (added ? `${added} added from your contacts.` : 'Everyone you picked is already on the map.') : '');
}
export function init_contacts_1(){
document.getElementById('importBtn').addEventListener('click',importContacts);
}
