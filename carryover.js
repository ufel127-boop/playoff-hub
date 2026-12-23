'use strict';
const $=id=>document.getElementById(id);
const roundIndex=Number(new URLSearchParams(location.search).get('round'));
const round=window.playoffRounds[roundIndex];
if(!round){location.replace('index.html#rounds');throw Error('Unknown round')}
const path=round.firebasePath;
document.querySelector('main').dataset.board=path;
const regular=path==='superbowl/sheet1_regulars';
const FB=window.LGTM_FIREBASE;
const dialog=$('intake'), form=dialog.querySelector('form');
const error=form.querySelector('[role=alert]');
let token='', expires=0, version=0, busy=false, last='';
document.querySelectorAll('.roundLinks a')[roundIndex].setAttribute('aria-current','page');
$('roundTitle').textContent='2027 NFL • '+round.title+' Round';
$('round').textContent=round.date+' • $20 / Square • $400 / Quarter • No Overtime • Cash App / Zelle / Cash';
$('masterGrid').parentElement.hidden=roundIndex!==0;
document.title=round.title+' | Playoff Pool Board';
async function db(child='',method='GET',payload,auth='',headers={}){
 const url=FB.databaseURL+'/'+path+child+'.json'+(auth?'?auth='+encodeURIComponent(auth):'');
 const res=await fetch(url,{method,headers,cache:'no-store',body:JSON.stringify(payload)});
 if(!auth&&method==='GET'&&[401,403].includes(res.status)){
  throw Object.assign(Error('Public access is unavailable for this round.'),{denied:true});
 }
 if(!res.ok) throw Error(res.status===412?'Board changed. Check the square and retry.':
 method==='PATCH'&&res.status===401?'Firebase denied this signup. If the squares are open, ask the commissioner to check the playoff rules.':'Unable to access board. Check connection and permissions.');
 return res;
}
function hide(){
 $('masterResult').textContent='';
 $('roster').replaceChildren();
 $('balance').textContent='';
 $('csv').onclick=null;
 $('details').close();
 document.getElementById('login').textContent='Commissioner Sign In';
 $('sheet').hidden=$('panel').hidden=true;
 $('grid').replaceChildren();
 last='';
}
function signout(){
 token='';expires=0;hide();refresh();
}
function render(meta,squares){
 if(token&&currentMeta?.commissionerPhone!==meta.commissionerPhone)$('commPhoneInput').value=meta.commissionerPhone||'';
 currentMeta=meta;
 document.getElementById('login').textContent=token?'Commissioner Panel':'Commissioner Sign In';
 $('soon').hidden=true;
 $('panel').hidden=!token;
 $('toggle').hidden=!regular;
 $('toggle').textContent=meta.live?'Hide Sheet':'Go Live';
 $('lock').disabled=meta.axesLocked===true;
 $('state').textContent=(token?(meta.live?'Live • ':'Hidden • '):'')+(meta.axesLocked?'Axes locked':'Axes will show zero until locked');
 const key=JSON.stringify([meta,squares,!!token]);
 if(key===last)return;
 const nodes=document.createDocumentFragment();
 function axis(value){
  const el=document.createElement('div');el.className='axis';el.textContent=value;nodes.append(el);
 }
 axis('#');
 for(let j=0;j<10;j++)axis(meta.axesLocked?meta.topAxis[j]:0);
 $('signup').hidden=$('summary').hidden=$('pickHint').hidden=!!token;
 currentSquares=squares;
 if(token)picks.clear();
 const lost=sortedPicks().filter(n=>squares[n].status!=='open');
 lost.forEach(n=>picks.delete(n));
 if(lost.length){
  $('notice').textContent=lost.map(n=>'#'+n+' locked by '+squares[n].name).join(', ')+'. Review before submitting again.';
  reviewNeeded=true;
 }
 let count=0;
 for(let i=1;i<=100;i++){
  if(i%10===1)axis(meta.axesLocked?meta.sideAxis[(i-1)/10]:0);
  const square=squares[i], open=square.status==='open';
  const cell=document.createElement('button'), num=document.createElement('span');
  cell.className='cell'+(open?' open':'');
  num.textContent=i;cell.append(num,open?'OPEN':square.handle||square.name);
  if(open){
   count++;
   cell.dataset.number=i;
   const preview=document.createElement('strong');
   const label=document.createElement('em');
   cell.replaceChildren(num,preview,label);
  }else{
   const tag=document.createElement('em');
   tag.textContent=square.paid?'Paid':square.status==='pending'?'Locked • Due':'Locked';
   cell.append(tag);
  }
  cell.setAttribute('aria-label','Square '+i+', '+(open?'open':'locked, '+(square.handle||square.name)));
  cell.onclick=()=>open&&!token?togglePick(i):details(i,square);
  nodes.append(cell);
 }
 $('count').textContent=count+' / 100 open';
 $('grid').replaceChildren(nodes);paintPicks();$('sheet').hidden=false;last=key;
}
async function refresh(){
 if(busy)return;
 if(token&&Date.now()>=expires)return signout();
 const v=++version;
 try{
  let meta,squares,entries;
  if(token){
   ({meta,squares,entries}=await (await db('','GET',undefined,token)).json()||{});
  }else{
   meta=await (await db('/meta')).json();
   if(v!==version)return;
   if(meta?.live!==true){
    hide();$('soon').hidden=false;$('state').textContent='';
    $('receipt').close();
    return;
   }
   squares=await (await db('/squares')).json();
  }
  if(v!==version)return;
  if(!squares||!meta)throw Error('Board has not been initialized.');
  if(token) roster(squares,entries||{});
  render(meta,squares);
 }catch(e){
  if(v!==version)return;
  hide();$('soon').hidden=!e.denied;$('state').textContent=e.message;
 }
}
function shuffle(){
 const a=Array.from({length:10},(_,i)=>i);
 for(let i=9;i;i--){
  const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
function details(id,square){
 const open=square.status==='open';
 const box=$('details'), input=$('displayName');
 $('squareTitle').textContent='Square #'+id+(open?' • Open':' • Locked');
 $('squareNote').textContent=token
  ? open?'Assign this square to a player.':'Editing keeps the current contact and payment records. To switch players, reopen the square first.'
  : (square.handle||square.name)+' holds this square. Only the commissioner can change it.';
 $('manage').hidden=!token;
 $('release').hidden=$('payment').hidden=open;
 $('payment').textContent=square.paid?'Mark unpaid':'Mark paid';
 $('payment').onclick=()=>{box.close();adminChange(id,square,null,true)};

 input.value=open?'':square.handle||square.name;
 input.setCustomValidity('');
 input.oninput=()=>input.setCustomValidity('');
 $('saveName').textContent=open?'Lock In Square':'Save changes';
 $('manage').onsubmit=event=>{
  event.preventDefault();
  const name=input.value.trim();
  if(!name){input.setCustomValidity('Enter a name or handle.');input.reportValidity();return}
  box.close();
  adminChange(id,square,name);
 };
 $('release').onclick=()=>{box.close();adminChange(id,square)};
 $('closeDetails').onclick=()=>box.close();
 box.showModal();
}
async function adminChange(id,expected,name,changePayment=false){
 if(!token||busy)return;
 busy=true;version++;
 try{
  const response=await db('','GET',undefined,token,{'X-Firebase-ETag':'true'});
  const board=await response.json();
  if(id==='phone'){
   if(board.meta.commissionerPhone!==expected)throw Error('Number changed. Refresh and retry.');
   board.meta.commissionerPhone=name;
  }else if(id==='toggle')board.meta.live=$('toggle').textContent==='Go Live';
  else if(id==='lock'){
   if(board.meta.axesLocked)return;
   Object.assign(board.meta,{axesLocked:true,topAxis:shuffle(),sideAxis:shuffle()});
  }else{
   if(JSON.stringify(board.squares[id])!==JSON.stringify(expected))throw Error('Square changed. Refresh and retry.');
   const entry=board.entries?.[id];
   if(changePayment){
    const current=board.squares[id];
    current.paid=!current.paid;
    current.status=current.paid?'paid':'pending';
   }else if(name){
    const square=board.squares[id];
    square.name=name;
    square.handle='';
    if(square.status==='open')square.status='reserved';
    if(entry)entry.name=name;
   }else{
    if(entry?.phone && String(board.phones?.[entry.phone])===String(id))delete board.phones[entry.phone];
    if(entry)delete board.entries[id];
    board.squares[id]={status:'open',name:'',handle:'',email:'',phone:'',paid:false};
   }
  }
  await db('','PUT',board,token,{'if-match':response.headers.get('etag')});
  if(id==='phone')$('phoneStatus').textContent='Saved for this round. Players can see this number.';
 }catch(e){alert(e.message)}
 finally{busy=false;refresh()}
}
$('savePhone').onclick=()=>{
 const raw=$('commPhoneInput').value.trim(),number=raw.replace(/[^0-9]/g,'');
 if(raw&&!/^1?[0-9]{10}$/.test(number)){ $('phoneStatus').textContent='Enter a valid US number.';return }
 adminChange('phone',currentMeta.commissionerPhone,number);
};
const picks=new Set();
const price=20;
let currentSquares={}, currentMeta, reviewNeeded=false;
const sortedPicks=()=>[...picks].sort((a,b)=>a-b);
const dollars=n=>'$'+(price*n).toLocaleString('en-US');
function paintPicks(){
 const ids=sortedPicks();
 $('selectedBadge').textContent=ids.length;
 $('totalDueText').textContent=dollars(ids.length);
 $('summary').textContent='Selected '+ids.length+' • '+dollars(ids.length)+' →';
 const chips=$('selectedChips');
 chips.replaceChildren();
 if(!ids.length)chips.textContent='Tap open squares on the grid or enter numbers above.';
 for(const id of ids){
  const chip=document.createElement('button');
  chip.type='button';chip.textContent='#'+id+' ×';
  chip.setAttribute('aria-label','Remove square '+id);
  chip.onclick=()=>togglePick(id);
  chips.append(chip);
 }
 for(const cell of $('grid').querySelectorAll('[data-number]')){
  const chosen=picks.has(Number(cell.dataset.number));
  cell.setAttribute('aria-pressed',String(chosen));
  const preview=$('playerName').value.trim();
  cell.querySelector('strong').textContent=chosen?(preview||'✓ '+dollars(1)):'OPEN';
  cell.lastChild.textContent=chosen?'Selected':'';
  cell.lastChild.hidden=!chosen;
  cell.setAttribute('aria-label','Square '+cell.dataset.number+(chosen?', selected, not locked':', open'));
 }
}
$('playerName').addEventListener('input',paintPicks);
function togglePick(id){
 if(busy||token)return;
 reviewNeeded=false;
 if(picks.has(id))picks.delete(id);
 else if(currentSquares[id]?.status==='open')picks.add(id);
 $('notice').textContent='';
 paintPicks();
}
function addNumbers(){
 if(busy||token)return false;
 const rejected=[];
 for(const raw of $('squareInput').value.split(/[\s,;]+/).filter(Boolean)){
  const id=Number(raw.replace(/^#/,''));
  if(!/^#?\d+$/.test(raw)||currentSquares[id]?.status!=='open')rejected.push(raw);
  else picks.add(id);
 }
 $('squareInput').value='';
 $('notice').textContent=rejected.length?'Unavailable or invalid: '+rejected.join(', ')+'. Review your selection.':'';
 paintPicks();
 return !rejected.length;
}
$('applyNumbersBtn').onclick=addNumbers;
$('squareInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addNumbers()}};
$('clearPickBtn').onclick=()=>{
 if(busy)return;
 picks.clear();$('squareInput').value='';$('notice').textContent='';paintPicks();
};

// Spark: one submission per confirmed reservation, even for multiple squares.
async function sendPlayoffSignup(entry){
 const pool = new Map([
  ['wild-card','playoffs_wild_card'],
  ['divisional','playoffs_divisional'],
  ['conference','playoffs_conference']
 ]).get(round.id);
 if(!pool || !FB.signupWebhook) throw Error('Playoff routing unavailable');
 const body=new URLSearchParams({...entry,pool});
 const result=await fetch(FB.signupWebhook,{method:'POST',body,mode:'no-cors',credentials:'omit',keepalive:true});
 if(result.type!=='opaque'&&!result.ok)throw Error('Signup forwarding failed');
}
$('signupForm').onsubmit=async event=>{
 event.preventDefault();
 if(busy||token||$('sheet').hidden)return;
 if(reviewNeeded){
  reviewNeeded=false;
  $('notice').textContent='The board changed. Review your remaining numbers and total, then submit again.';
  return;
 }
 if(!addNumbers())return;
 const name=$('playerName').value.trim(), email=$('playerEmail').value.trim();
 const phone=$('playerPhone').value.replace(/[^0-9]/g,'').replace(/^1(?=\d{10}$)/,'');
 const method=$('paymentMethod').value;
 const ids=sortedPicks();
 if(!name||phone.length!==10){$('notice').textContent='Enter a name and a 10-digit phone number.';return}
 if(!ids.length){$('notice').textContent='Select at least one open square first.';return}
 const changes={};
 const board='2027 NFL Playoffs • '+round.title;
 for(const id of ids){
  const ts={'.sv':'timestamp'};
  changes['squares/'+id]={name,status:'pending',paid:false,ts};
  changes['entries/'+id]={name,email,phone,method,price,board,square:id,ts};
 }
 busy=true;version++;$('lockPicks').disabled=true;
 $('notice').textContent='Locking your squares…';
 try{
  // Never split one submission into per-square writes.
  await db('','PATCH',changes);
  const syncNote=document.createElement('p');
  syncNote.className='syncNote';
  syncNote.setAttribute('role','status');
  $('receipt').querySelector('.syncNote')?.remove();
  $('receiptText').after(syncNote);
  sendPlayoffSignup({name,phone,email,method,square:ids.join(','),board,price,ts:new Date().toISOString()})
   .catch(()=>{syncNote.textContent='Squares locked. Ledger sync could not be confirmed. Please text the commissioner your receipt.'});
  // Paint the acknowledged names before displaying the receipt.
  const confirmed={...currentSquares};
  for(const id of ids)confirmed[id]={name,status:'pending',paid:false};
  picks.clear();
  render(currentMeta,confirmed);
  const receipt=[board,'Player: '+name+' ('+phone+' | '+email+')','Squares: '+ids.map(n=>'#'+n).join(', '),'Total Due: '+dollars(ids.length)+' via '+method,'Payment pending • No overtime'].join('\n');
  $('textHelp').textContent=currentMeta.commissionerPhone?'Open Messages, confirm the recipient and tap Send.':'Choose the commissioner in Messages, then tap Send.';
  $('receiptText').textContent=receipt;
  $('smsCommissionerLink').href='sms:'+(currentMeta.commissionerPhone||FB.commissionerPhone||'').replace(/\D/g,'')+'?&body='+encodeURIComponent(receipt);
  $('signupForm').reset();$('notice').textContent='';
  $('receipt').showModal();
 }catch(e){
  $('notice').textContent=e instanceof TypeError
   ? 'Connection interrupted. Check the board for your name before submitting again.'
   : e.message;
 }finally{
  busy=false;
  $('lockPicks').disabled=false;
  refresh();
 }
};
$('done').onclick=()=>$('receipt').close();
$('receipt').onclose=()=>{$('receiptText').textContent='';$('smsCommissionerLink').removeAttribute('href')};
function showLogin(){
 if(busy)return;
 form.reset();error.textContent='';
 $('heading').textContent='Commissioner Panel';
 $('help').textContent='Sign in with your Firebase account.';
 $('submit').textContent='Sign in';
 dialog.showModal();
}
form.onsubmit=async event=>{
 event.preventDefault();
 if(busy)return;
 busy=true;version++;$('submit').disabled=true;error.textContent='';
 const {email,password}=Object.fromEntries(new FormData(form));
 try{

   const res=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(FB.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
   const data=await res.json();
   if(!res.ok||!data.idToken)throw Error('Sign-in failed. Check email and password.');
   await db('','GET',undefined,data.idToken);
   token=data.idToken;expires=Date.now()+(Number(data.expiresIn||3600)-60)*1000;
  dialog.close();
 }catch(e){error.textContent=e.message}
 finally{busy=false;$('submit').disabled=false;refresh()}
};
dialog.onclose=()=>form.reset();
$('login').onclick=()=>token?$('panel').scrollIntoView():showLogin();
$('cancel').onclick=()=>dialog.close();
$('logout').onclick=signout;
$('lock').onclick=()=>adminChange('lock');
$('toggle').onclick=()=>adminChange('toggle');

function roster(squares,entries){
 const rows=[];
 let paid=0;
 for(let i=1;i<=100;i++){
  const s=squares[i], e=entries[i]||{};
  if(s.status==='open')continue;
  if(s.paid)paid++;
  rows.push([i,s.handle||s.name,e.phone||'',e.email||'',e.method||'',s.paid?'Paid':'Due']);
 }
 $('balance').textContent=rows.length+' locked • '+dollars(paid)+' paid • '+dollars(rows.length-paid)+' due';
 $('roster').replaceChildren(...rows.map(row=>{
  const tr=document.createElement('tr');
  for(const value of row)tr.insertCell().textContent=value;
  return tr;
 }));
 $('csv').onclick=()=>{
  if(!token)return;
  const quote=v=>'"'+String(v).replace(/^(?=\s*[=+@-]|[\t\r\n])/,"'").replaceAll('"','""')+'"';
  const data=[['Square','Player','Mobile','Email','Method','Payment','Price'],...rows.map(r=>[...r,price])];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv'}));
  a.download='playoffs-'+round.id+'-private.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
}
$('copyReceipt').onclick=async()=>{
 try{await navigator.clipboard.writeText($('receiptText').textContent);$('copyReceipt').textContent='Copied'}
 catch{prompt('Copy receipt',$('receiptText').textContent)}
};
$('receipt').addEventListener('close',()=>{$('copyReceipt').textContent='Copy Receipt'});
$('sync').onclick=refresh;
refresh();setInterval(refresh,3000);

// Commissioners only. A failed version check leaves the entire grid untouched.
$('masterGrid').onclick=async()=>{
 if(path!=='playoffs/board'||!token||busy)return;
 if(Date.now()>=expires)return signout();
 const changes=[
  [35,'Money','MEHW'],[57,'Money','MEHW'],
  [46,'MEHW','⭐'],[80,'PAY DAY','⭐']
 ];
 const button=$('masterGrid'), result=$('masterResult');
 busy=true;version++;button.disabled=true;$('logout').disabled=true;
 result.textContent='Checking the four squares…';
 let attempted=false;
 try{
  const response=await db('/squares','GET',undefined,token,{'X-Firebase-ETag':'true'});
  const tag=response.headers.get('etag'), squares=await response.json();
  if(!tag)throw Error('Cannot verify the board version. No changes made.');
  let changed=false;
  for(const [id,expected,next] of changes){
   const cell=squares?.[id];
   if(cell?.status!=='reserved'||cell.handle||cell.paid!==false||
      (cell.name!==expected&&cell.name!==next)){
    throw Error('Square #'+id+' changed. No changes saved. Review the board.');
   }
   if(cell.name!==next){cell.name=next;changed=true}
  }
  if(!changed){result.textContent='All four names already match. Nothing changed.';return}
  attempted=true;
  await db('/squares','PUT',squares,token,{'if-match':tag});
  const saved=await (await db('/squares','GET',undefined,token)).json();
  if(!changes.every(([id,,next])=>saved[id]?.name===next&&!saved[id].handle)){
   throw Error('Could not verify all four names. Check the grid before retrying.');
  }
  result.textContent='Saved and verified • #35 and #57 MEHW · #46 and #80 ⭐';
 }catch(err){
  result.textContent=err instanceof TypeError
   ? (attempted?'Connection lost. Check the grid before retrying.':'Connection lost. Nothing saved.')
   : err.message;
 }finally{
  busy=false;button.disabled=false;$('logout').disabled=false;refresh();
 }
};
