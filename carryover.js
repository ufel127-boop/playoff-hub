'use strict';
const $=id=>document.getElementById(id);
const path=document.querySelector('main').dataset.board;
const regular=path==='superbowl/sheet1_regulars';
const FB=window.LGTM_FIREBASE;
const form=document.querySelector('form'), dialog=document.querySelector('dialog');
const error=form.querySelector('[role=alert]');
let token='', expires=0, selected=null, version=0, busy=false, last='';
if(!regular){
 fetch('playoff-config.json').then(r=>r.json()).then(c=>{
  const round=c.rounds[Number(new URLSearchParams(location.search).get('round'))]||c.rounds[0];
  $('round').textContent=round.title+' • '+round.date+' • $20 / Square • $400 / Quarter • No Overtime • Cash App / Zelle / Cash';
 }).catch(()=>{$('round').textContent='Round information unavailable'});
}
async function db(child='',method='GET',payload,auth='',headers={}){
 const url=FB.databaseURL+'/'+path+child+'.json'+(auth?'?auth='+encodeURIComponent(auth):'');
 const res=await fetch(url,{method,headers,cache:'no-store',body:JSON.stringify(payload)});
 if(!res.ok) throw Error(res.status===412?'Board changed. Check the square and retry.':
 method==='PATCH'&&res.status===401?'Pick declined. Check availability, sheet status and prior picks with this phone.':'Unable to access board. Check connection and permissions.');
 return res;
}
function hide(){
 document.getElementById('login').textContent='Commissioner Sign In';
 $('sheet').hidden=$('panel').hidden=true;
 $('grid').replaceChildren();
 last='';
}
function signout(){
 token='';expires=0;hide();refresh();
}
function render(meta,squares){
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
 let count=0;
 for(let i=1;i<=100;i++){
  if(i%10===1)axis(meta.axesLocked?meta.sideAxis[(i-1)/10]:0);
  const square=squares[i], open=square.status==='open';
  const cell=document.createElement('button'), num=document.createElement('span');
  cell.className='cell'+(open?' open':'');
  num.textContent=i;cell.append(num,open?'OPEN':square.handle||square.name);
  if(open){count++;cell.onclick=()=>show(i)}
  else if(token){
   const action=document.createElement('b');action.textContent='Open Square';cell.append(action);
   cell.onclick=()=>adminChange(i,square);
  }else cell.disabled=true;
  nodes.append(cell);
 }
 $('count').textContent=count+' / 100 open';
 $('grid').replaceChildren(nodes);$('sheet').hidden=false;last=key;
}
async function refresh(){
 if(busy)return;
 if(token&&Date.now()>=expires)return signout();
 const v=++version;
 try{
  let meta,squares;
  if(token){
   ({meta,squares}=await (await db('','GET',undefined,token)).json()||{});
  }else{
   meta=await (await db('/meta')).json();
   if(v!==version)return;
   if(meta?.live!==true){
    hide();$('soon').hidden=false;$('state').textContent='';
    if(selected)dialog.close();
    return;
   }
   squares=await (await db('/squares')).json();
  }
  if(v!==version)return;
  if(!squares||!meta)throw Error('Board has not been initialized.');
  render(meta,squares);
 }catch(e){
  if(v!==version)return;
  hide();$('soon').hidden=!regular;$('state').textContent=e.message;
 }
}
function shuffle(){
 const a=Array.from({length:10},(_,i)=>i);
 for(let i=9;i;i--){
  const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
async function adminChange(id,expected){
 if(!token||busy)return;
 busy=true;version++;
 try{
  const response=await db('','GET',undefined,token,{'X-Firebase-ETag':'true'});
  const board=await response.json();
  if(id==='toggle')board.meta.live=$('toggle').textContent==='Go Live';
  else if(id==='lock'){
   if(board.meta.axesLocked)return;
   Object.assign(board.meta,{axesLocked:true,topAxis:shuffle(),sideAxis:shuffle()});
  }else{
   if(JSON.stringify(board.squares[id])!==JSON.stringify(expected))throw Error('Square changed. Refresh and retry.');
   const phone=board.entries?.[id]?.phone;
   if(phone){delete board.phones[phone];delete board.entries[id]}
   board.squares[id]={status:'open',name:'',handle:'',email:'',phone:'',paid:false};
  }
  await db('','PUT',board,token,{'if-match':response.headers.get('etag')});
 }catch(e){alert(e.message)}
 finally{busy=false;refresh()}
}
function show(id){
 selected=id;form.reset();error.textContent='';
 $('heading').textContent=id?'Square #'+id:'Commissioner Panel';
 $('help').textContent=id?'Only your name or handle appears on the board.':'Sign in with your Firebase account.';
 $('submit').textContent=id?'Claim square':'Sign in';
 for(const field of form.querySelectorAll('input')){
  field.parentElement.hidden=field.disabled=field.name!=='email'&&(id?field.name==='password':field.name!=='password');
 }
 dialog.showModal();
}
form.onsubmit=async event=>{
 event.preventDefault();
 if(busy)return;
 busy=true;version++;$('submit').disabled=true;error.textContent='';
 const {email,password,player,phone}=Object.fromEntries(new FormData(form));
 try{
  if(!selected){
   const res=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(FB.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
   const data=await res.json();
   if(!res.ok||!data.idToken)throw Error('Sign-in failed. Check email and password.');
   await db('','GET',undefined,data.idToken);
   token=data.idToken;expires=Date.now()+(Number(data.expiresIn||3600)-60)*1000;
  }else{
   const digits=phone.replace(/[^0-9]/g,'').replace(/^1(?=\d{10}$)/,'');
   const name=player.trim();
   if(!name||digits.length!==10)throw Error('Enter a name and a 10-digit phone number.');
   await db('','PATCH',{
    ['squares/'+selected]:{status:'pending',name,paid:false,ts:{'.sv':'timestamp'}},
    ['entries/'+selected]:{name,email,phone:digits},
    ['phones/'+digits]:String(selected)
   });
  }
  dialog.close();
 }catch(e){error.textContent=e.message}
 finally{busy=false;$('submit').disabled=false;refresh()}
};
dialog.onclose=()=>form.reset();
$('login').onclick=()=>token?$('panel').scrollIntoView():show(null);
$('cancel').onclick=()=>dialog.close();
$('logout').onclick=signout;
$('lock').onclick=()=>adminChange('lock');
$('toggle').onclick=()=>adminChange('toggle');
refresh();setInterval(refresh,5000);
