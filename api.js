window.gateRequest=async function(action,body={}) {
 const url=window.GATE_API_URL;
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url||'')) throw Error('Organizer: connect the Google Sheets backend first.');
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,...body}),redirect:'follow',credentials:'omit'});
 if(!r.ok)throw Error('Server unavailable. Please try again.');
 const d=await r.json();if(!d.ok){const e=Error(d.error||'Request failed');e.code=d.code;throw e;}return d;
};