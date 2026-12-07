const numberPattern=/(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/y;
const identifierPattern=/[A-Za-z][A-Za-z0-9_]*/y;
const decimal=new Intl.NumberFormat('en-PH',{maximumFractionDigits:8});
const pesos=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'});

function evaluate(source,variables,previous){
 const expression=(previous?'@':'')+source.trim().replace(/[×÷−]/g,character=>({'×':'*','÷':'/','−':'-'})[character]);
 if(!expression||expression.length>240)return null;
 let index=0;
 function take(pattern){
  while(/\s/.test(expression[index]||''))index++;
  if(typeof pattern==='string'){
   if(expression[index]!==pattern)return false;
   index++;
   return true;
  }
  pattern.lastIndex=index;
  const token=pattern.exec(expression)?.[0];
  if(token)index+=token.length;
  return token;
 }
 function primary(){
  if(previous&&take('@'))return previous;
  if(take('(')){
   const value=sum();
   if(!take(')'))throw Error();
   return value;
  }
  const currency=take('₱');
  const digits=take(numberPattern);
  if(digits)return {value:Number(digits.replaceAll(',','')),currency};
  const name=currency?null:take(identifierPattern);
  if(!variables.has(name))throw Error();
  return variables.get(name);
 }
 function unary(){
  if(take('+'))return unary();
  if(take('-')){const item=unary();return {...item,value:-item.value};}
  const item=primary();
  return take('%')?{...item,value:item.value/100}:item;
 }
 function combine(left,right,operation){
  return {value:operation(left.value,right.value),currency:left.currency||right.currency};
 }
 function product(){
  let left=unary();
  while(true){
   if(take('*'))left=combine(left,unary(),(a,b)=>a*b);
   else if(take('/'))left=combine(left,unary(),(a,b)=>a/b);
   else return left;
  }
 }
 function sum(){
  let left=product();
  while(true){
   if(take('+'))left=combine(left,product(),(a,b)=>a+b);
   else if(take('-'))left=combine(left,product(),(a,b)=>a-b);
   else return left;
  }
 }
 try{
  const result=sum();
  return index===expression.length&&Number.isFinite(result.value)&&Math.abs(result.value)<=1e15?result:null;
 }catch{return null;}
}

const isContinuation=text=>/^[+*\/×÷−-]/.test(text);

export function noteMathResults(text){
 const variables=new Map(),results=[];
 let start=0;
 for(const line of text.split('\n')){
  const segments=line.replaceAll('\u200b',' ').split('=');
  const first=segments[0].trim(),last=segments.at(-1).trim();
  if(segments.length===2&&/^[A-Za-z][A-Za-z0-9_]*$/.test(first)&&last){
   const value=evaluate(last,variables);
   if(value)variables.set(first,value);
   else variables.delete(first);
  }else if(segments.length>1&&(!last||isContinuation(last)||/^(?:g|kg|mg|ml|l|tsp|tbsp|cloves?|pcs?|people|shares?|units?)$/i.test(last))){
   const expression=first.slice(first.lastIndexOf(':')+1).trim().replace(/^[•]\s*/,'');
   const labeled=expression.match(/^[\p{L}][\p{L} _]*\s+(?=₱?\s*(?:\d|\.\d))(.+)$/u);
   let value=evaluate(expression,variables)??(labeled?evaluate(labeled[1],variables):null);
   let offset=start;
   for(let i=0;i<segments.length-1&&value;i++){
    offset+=segments[i].length+1;
    results.push({offset,text:(value.currency?pesos:decimal).format(value.value===0?0:value.value)});
    const next=segments[i+1].trim();
    value=isContinuation(next)?evaluate(next,variables,value):null;
   }
  }
  start+=line.length+1;
 }
 return results;
}

export function displayNoteMath(text){
 for(const result of noteMathResults(text).reverse()){
  const suffix=text.slice(result.offset);
  text=text.slice(0,result.offset)+' '+result.text+(/^[^\s]/.test(suffix)?' ':'')+suffix;
 }
 return displaySmartTotals(text);
}

// Evaluate checklist rows together so variables can be used by later rows.
export function checklistMathResults(items=[]){
 const rows=items.map(item=>item.divider?'':String(item.text||'')),text=rows.join('\n'),results=noteMathResults(text),byId=new Map();let offset=0,index=0;
 for(let i=0;i<items.length;i++){const end=offset+rows[i].length,list=[];while(index<results.length&&results[index].offset<=end){if(results[index].offset>=offset)list.push({...results[index],offset:results[index].offset-offset});index++;}if(list.length)byId.set(items[i].id,list);offset=end+1;}
 return byId;
}
export function displayMathResults(text,results=[]){for(const result of [...results].reverse()){const suffix=text.slice(result.offset);text=text.slice(0,result.offset)+' '+result.text+(/^[^\s]/.test(suffix)?' ':'')+suffix;}return text;}

/** Generated totals are stored as readable text, with ~amount~ denoting an excluded operand. */
export function collectSmartAmounts(text){
 const values=[];
 for(const line of String(text).split('\n')){
  const cleaned=line.replaceAll('\u200b','').replace(/\[(?:\/?[a-z]+|\/?#[0-9a-f]{6})\]/gi,'').trim();
  if(!cleaned||cleaned.includes('='))continue;
  const match=cleaned.match(/^(?:[-•]\s+)?₱?\s*([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|[+-]?\.\d+)(?=\s|$)/);
  if(match&&Number.isFinite(Number(match[1].replaceAll(',',''))))values.push(match[1]);
 }
 return values;
}
export function parseSmartTotal(text){
 const source=String(text).trim();
 if(source==='= [total]')return {amounts:[],operators:[]};
 if(!source.startsWith('= '))return null;
 const tokens=source.slice(2).trim().split(/\s+/);
 if(!tokens.length||tokens.length%2===0)return null;
 const amounts=[],operators=[];
 for(let i=0;i<tokens.length;i++){
  if(i%2){if(!['+','−','×','÷','-','*','/'].includes(tokens[i]))return null;operators.push(tokens[i]);continue;}
  const token=tokens[i],excluded=token.startsWith('~')&&token.endsWith('~'),raw=excluded?token.slice(1,-1):token;
  if(!(i===0&&raw==='Invalid')&&!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$|^[+-]?\.\d+$/.test(raw))return null;
  amounts.push({raw,excluded});
 }
 return {amounts,operators};
}
export function serializeSmartTotal({amounts,operators}){
 if(!amounts.length)return '= [total]';
 return '= '+amounts.map((item,i)=>(i?operators[i-1]+' ':'')+(item.excluded?'~'+item.raw+'~':item.raw)).join(' ');
}
export function smartTotal(model){
 const expression=model.amounts.flatMap((item,i)=>item.excluded?[]:[{raw:item.raw,op:model.operators[i-1]}]).map((item,i)=>(i?item.op+' ':'')+item.raw).join(' ');
 if(!expression)return '0';
 const result=evaluate(expression,new Map());
 return result?decimal.format(result.value===0?0:result.value):'Invalid';
}
export function displaySmartTotals(text){
 return String(text).split('\n').map(line=>{const model=parseSmartTotal(line);return model?smartTotal(model)+' = '+model.amounts.map((item,i)=>(i?model.operators[i-1]+' ':'')+(item.excluded?'~'+item.raw+'~':item.raw)).join(' '):line;}).join('\n');
}

// Preserve exclusions and the operator attached to each operand while syncing
// the generated expression with its source rows. Prefer unchanged values over edits.
export function reconcileSmartTotal(model, values){
 const old=model.amounts,n=old.length,m=values.length;
 if(n===m&&old.every((v,i)=>v.raw===values[i]))return model;
 if(!m)return {amounts:[],operators:[]};
 const pairs=new Map();
 if(n*m<=1000000){
  const dp=Array.from({length:n+1},()=>new Uint32Array(m+1));
  for(let i=n;i>=0;i--)for(let j=m;j>=0;j--){
   if(i===n)dp[i][j]=m-j;else if(j===m)dp[i][j]=n-i;
   else dp[i][j]=Math.min(dp[i+1][j]+1,dp[i][j+1]+1,dp[i+1][j+1]+(old[i].raw===values[j]?0:1));
  }
  let i=0,j=0;
  while(i<n&&j<m){
   const same=old[i].raw===values[j];
   if(same&&dp[i][j]===dp[i+1][j+1]){pairs.set(j++,i++);}
   else if(dp[i][j]===dp[i+1][j]+1)i++;
   else if(dp[i][j]===dp[i][j+1]+1)j++;
   else {pairs.set(j++,i++);}
  }
 }else{
  const queues=new Map();old.forEach((item,i)=>{if(!queues.has(item.raw))queues.set(item.raw,[]);queues.get(item.raw).push(i);});
  values.forEach((raw,j)=>{const i=queues.get(raw)?.shift();if(i!==undefined)pairs.set(j,i);});
 }
 return {amounts:values.map((raw,j)=>({raw,excluded:old[pairs.get(j)]?.excluded??false})),operators:values.slice(1).map((_,j)=>model.operators[(pairs.get(j+1)??0)-1]||'+')};
}

// A smart total closes its section. Only the previous result is carried forward,
// not the original amounts from earlier sections.
export function smartTotalChain(text, anchors=null){
 text=String(text);
 // In the live editor, atom offsets are authoritative: Android can place
 // noneditable spans beside text without a serialized paragraph boundary.
 const totals=anchors??[...text.matchAll(/^[ \t\u200b]*= [^\n]+$/gm)].map(match=>{
  const raw=match[0].slice(match[0].indexOf('=')).replaceAll('\u200b','').trim();
  return {offset:match.index+match[0].indexOf('='),raw};
 });
 const entries=[];let previous=null,start=0,earlier=[];
 for(const {offset,raw} of totals){
  const model=parseSmartTotal(raw);
  if(!model||offset<start)continue;
  const section=collectSmartAmounts(text.slice(start,offset));
  const values=previous===null?section:[previous,...section];
  // The legacy cumulative expression repeated all earlier source amounts.
  // Keep settings on the new section, but do not carry old exclusions twice.
  const legacy=previous!==null&&earlier.length>1&&model.amounts.length>=earlier.length&&earlier.every((v,i)=>model.amounts[i]?.raw===v);
  const base=legacy?{amounts:[{raw:previous,excluded:false},...model.amounts.slice(earlier.length)],operators:model.operators.slice(earlier.length-1)}:model;
  const old=previous!==null&&base.amounts.length?{...base,amounts:[{...base.amounts[0],raw:'@'},...base.amounts.slice(1)]}:base;
  const reconciled=reconcileSmartTotal(old,previous===null?values:['@',...section]);
  const next=previous===null?reconciled:{...reconciled,amounts:[{...reconciled.amounts[0],raw:previous},...reconciled.amounts.slice(1)]};
  entries.push({offset,model:next});
  previous=smartTotal(next);earlier.push(...section);start=offset+raw.length;
  // Plain-text restoration can strip zero-width placeholders from raw.
  if(!anchors){const end=text.indexOf('\n',offset);start=end<0?text.length:end+1;}
 }
 const section=collectSmartAmounts(text.slice(start));
 return {entries,amounts:previous===null?section:[previous,...section]};
}
