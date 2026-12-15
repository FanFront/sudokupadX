import LZString from 'lz-string';
import JSON5 from 'json5';

function normalizeCompact(text) {
  let out='',quote='',escaped=false;
  const stack=[];
  for(let i=0;i<text.length;i++) {
    const ch=text[i];
    if(quote){
      out+=ch;
      if(escaped)escaped=false;
      else if(ch==='\\')escaped=true;
      else if(ch===quote)quote='';
      continue;
    }
    if(ch==="'"||ch==='"'){quote=ch;out+=ch;continue;}
    if(ch==='['||ch==='{')stack.push(ch);
    if(ch===']'||ch==='}')stack.pop();
    if(ch===','&&stack.at(-1)==='['&&/[\[,]/.test(out.trimEnd().at(-1)||''))out+='null';
    if('tfn'.includes(ch)&&/[:,\[]/.test(out.trimEnd().at(-1)||'') &&
       /[,}\]]/.test((text.slice(i+1).trimStart()[0]||''))){
      out+=({t:'true',f:'false',n:'null'})[ch];continue;
    }
    out+=ch;
  }
  return out;
}
function quoteColors(text) {
  let out='',quote='',escaped=false;
  for(let i=0;i<text.length;i++) {
    const ch=text[i];
    if(quote){
      out+=ch;if(escaped)escaped=false;
      else if(ch==='\\')escaped=true;
      else if(ch===quote)quote='';
      continue;
    }
    if(ch==="'"||ch==='"'){quote=ch;out+=ch;continue;}
    if(ch===':'){
      const match=text.slice(i+1).match(/^(\s*)(#[0-9a-fA-F]+|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?=[,}\]\s]|$)/);
      if(match&&(match[2][0]==='#'||/[a-fA-F]/.test(match[2]))){
        out+=':'+match[1]+"'"+match[2]+"'";
        i+=match[0].length;continue;
      }
    }
    out+=ch;
  }
  return out;
}

export function readScl(text) {
  let value=text.trim().replace(/^\uFEFF/,'');
  if(value.startsWith('"')) {
    try {value=JSON.parse(value);}catch {}
  }
  if(typeof value==='string'&&value.startsWith('{')) {
    try {
      const envelope=JSON.parse(value);
      if(typeof envelope.puzzle==='string')value=envelope.puzzle;
      else if(typeof envelope.data==='string')value=envelope.data;
    }catch {}
  }
  if(typeof value!=='string'||value.length>8*1024*1024||
     !/^scl[A-Za-z0-9+/=]+$/.test(value))
    throw Error('Endpoint did not provide a bounded valid SCL package');
  const decoded=LZString.decompressFromBase64(value.slice(3));
  if(!decoded||decoded.length>32*1024*1024)throw Error('SCL decompression failed');
  const data=JSON5.parse(quoteColors(normalizeCompact(decoded)));
  if(!Array.isArray(data.cells)&&!Array.isArray(data.ce))throw Error('Source puzzle has no cells');
  return {value,data};
}
